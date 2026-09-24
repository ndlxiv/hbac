/**
 * Approvals — admin approves bills, bill owners approve payments.
 *
 * A member-created bill stays PENDING_APPROVAL until an admin approves it. A payment stays PENDING until the bill OWNER (or an admin) confirms the money arrived.
 */

// --- Bill approval (admin) -------------------------------------------------
// List bills awaiting approval, with payer/creator names and member breakdown.
function getPendingBills(token) {
  requireAdminToken_(token);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const billSheet = ss.getSheetByName(CONFIG.SHEET.BILL);
  const splitSheet = ss.getSheetByName(CONFIG.SHEET.SPLIT);
  if (!billSheet || billSheet.getLastRow() < 2) return [];
  const memberMap = getMemberMap_();
  const nameOf = (id) => getMemberName_(memberMap, id);
  const splitData = splitSheet ? splitSheet.getDataRange().getValues() : [];
  const billData = billSheet.getDataRange().getValues();
  // Index splits by billId ONCE (was an O(bills×splits) nested scan).
  const splitsByBill = {};
  for (let j = 1; j < splitData.length; j++) {
    const k = String(splitData[j][0]);
    (splitsByBill[k] || (splitsByBill[k] = [])).push(splitData[j]);
  }
  const out = [];
  for (let i = 1; i < billData.length; i++) {
    if (billData[i][CONFIG.COLS.BILL.STATUS - 1] !== CONFIG.VALUES.BILL_STATUS_PENDING) continue;
    const billId = String(billData[i][0]);
    const members = (splitsByBill[billId] || []).map(r => ({ name: nameOf(r[1]), amount: Number(r[2]) }));
    out.push({
      billId: billId,
      description: billData[i][1],
      total: Number(billData[i][2]),
      payerName: nameOf(billData[i][3]),
      date: formatDate(new Date(billData[i][5])),
      createdByName: nameOf(billData[i][CONFIG.COLS.BILL.CREATED_BY - 1]),
      members: members
    });
  }
  return out.sort((a, b) => Number(b.billId) - Number(a.billId));
}

function approveBill(token, billId) {
  requireAdminToken_(token);
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const row = getBillRow_(billId);
    if (!row) throw new Error('Không tìm thấy bill #' + billId);
    if (row.values[CONFIG.COLS.BILL.STATUS - 1] !== CONFIG.VALUES.BILL_STATUS_PENDING) throw new Error('Bill không ở trạng thái chờ duyệt.');
    setBillStatus_(billId, CONFIG.VALUES.BILL_STATUS_OPEN);
    logEvent('INFO', 'APPROVE_BILL', `Bill #${billId} approved`, 'Admin (Web)');
  } finally {
    lock.releaseLock();
  }
  // Activate: share + notify (outside the lock; email can be slow).
  syncBillStatusIfDone_(billId);
  sendEmailsForBill_(billId);
  return { success: true };
}

function rejectBill(token, billId, reason) {
  const session = requireAdminToken_(token);
  reason = String(reason == null ? '' : reason).trim();

  let creatorId, description, total;
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const row = getBillRow_(billId);
    if (!row) throw new Error('Không tìm thấy bill #' + billId);
    if (row.values[CONFIG.COLS.BILL.STATUS - 1] !== CONFIG.VALUES.BILL_STATUS_PENDING) throw new Error('Bill không ở trạng thái chờ duyệt.');

    description = row.values[CONFIG.COLS.BILL.DESCRIPTION - 1];
    total = row.values[CONFIG.COLS.BILL.TOTAL - 1];
    creatorId = String(row.values[CONFIG.COLS.BILL.CREATED_BY - 1]);

    // Snapshot participants BEFORE deleting the split rows (for the history record).
    const memberMap = getMemberMap_();
    const debts = getDebtsForBill_(billId);
    const membersSummary = debts.map(d => `${d.name}:${Number(d.amount).toLocaleString()}`).join('; ');
    // Identify the admin who actually clicked (audit), not a generic 'Admin (Web)'.
    const actor = `${getMemberName_(memberMap, session.memberId)} (#${session.memberId})`;
    logRejection_({
      billId: billId,
      description: description,
      total: total,
      createdByName: getMemberName_(memberMap, creatorId),
      members: membersSummary,
      reason: reason,
      rejectedBy: actor
    });

    setBillStatus_(billId, CONFIG.VALUES.BILL_STATUS_REJECTED); // keep the Bill row as a marker
    deleteSplitsForBill_(billId);                               // remove splits so nothing nags later
    logEvent('INFO', 'REJECT_BILL', `Bill #${billId} rejected. Reason: ${reason}`, actor);
  } finally {
    lock.releaseLock();
  }

  // Notify the bill creator outside the lock (email can be slow). Missing email = log only.
  try {
    const creator = getMemberById(creatorId);
    if (creator && creator.email) {
      sendRejectionEmail_(creator, billId, description, total, reason, getConfigValue('CLUB_NAME', 'HBAC'));
    } else {
      logEvent('INFO', 'REJECT_BILL', `Bill #${billId}: người tạo không có email — bỏ qua thông báo.`, 'System');
    }
  } catch (e) {
    logEvent('ERROR', 'REJECT_BILL', `Email báo từ chối Bill #${billId} thất bại: ${e.message}`, 'System');
  }
  return { success: true };
}

// --- Payment approval (bill owner + admin) ---------------------------------
// PENDING splits for bills the caller owns (PaidBy == caller).
function getPendingPaymentsForOwner(token) {
  const s = requireSession_(token);
  return listPendingPayments_(s.memberId, false);
}

// All PENDING splits across every bill (admin override).
function getAllPendingPayments(token) {
  requireAdminToken_(token);
  return listPendingPayments_(null, true);
}

// Lightweight counts for the nav notification dot. Every caller gets the count of
// payments awaiting THEIR approval (as a bill owner); admins also get pending-bill and
// all-pending-payment counts. Returns numbers only — never the full lists.
function getPendingCounts(token) {
  const s = requireSession_(token);
  const ownerPending = listPendingPayments_(s.memberId, false).length;
  let pendingBills = 0, adminPending = 0;
  if (s.role === CONFIG.VALUES.ROLE_ADMIN) {
    const billSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET.BILL);
    if (billSheet && billSheet.getLastRow() >= 2) {
      billSheet.getDataRange().getValues().slice(1).forEach(r => {
        if (r[CONFIG.COLS.BILL.STATUS - 1] === CONFIG.VALUES.BILL_STATUS_PENDING) pendingBills++;
      });
    }
    adminPending = listPendingPayments_(null, true).length;
  }
  return { ownerPending: ownerPending, pendingBills: pendingBills, adminPending: adminPending };
}

// ownerId=null + all=true => every pending; otherwise only bills where PaidBy == ownerId.
function listPendingPayments_(ownerId, all) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const billSheet = ss.getSheetByName(CONFIG.SHEET.BILL);
  const splitSheet = ss.getSheetByName(CONFIG.SHEET.SPLIT);
  if (!billSheet || !splitSheet) return [];
  const memberMap = getMemberMap_();
  const nameOf = (id) => getMemberName_(memberMap, id);
  const billData = billSheet.getDataRange().getValues();
  const billInfo = new Map(); // id -> {desc, payerId, status}
  for (let i = 1; i < billData.length; i++) {
    billInfo.set(String(billData[i][0]), { desc: billData[i][1], payerId: String(billData[i][3]), status: billData[i][CONFIG.COLS.BILL.STATUS - 1] });
  }
  const splitData = splitSheet.getDataRange().getValues();
  const out = [];
  for (let i = 1; i < splitData.length; i++) {
    if (splitData[i][CONFIG.COLS.SPLIT.PAID_STATUS - 1] !== CONFIG.VALUES.PAID_STATUS_PENDING) continue;
    const billId = String(splitData[i][0]);
    const info = billInfo.get(billId);
    if (!info || info.status !== CONFIG.VALUES.BILL_STATUS_OPEN) continue; // only live bills (excl. pending-approval/rejected/done)
    if (!all && info.payerId !== String(ownerId)) continue;
    out.push({
      billId: billId,
      description: info.desc,
      memberId: String(splitData[i][1]),
      memberName: nameOf(splitData[i][1]),
      amount: Number(splitData[i][2]),
      payerName: nameOf(info.payerId)
    });
  }
  return out.sort((a, b) => Number(b.billId) - Number(a.billId));
}

// Bill owner (PaidBy) or admin approves/rejects a member's pending transfer.
function reviewPayment(token, billId, memberId, approve) {
  const s = requireSession_(token);
  const doApprove = (approve === true || approve === 'true'); // never trust a truthy string
  const bill = getBillRow_(billId);
  if (!bill) throw new Error('Không tìm thấy bill #' + billId);
  const payerId = String(bill.values[3]);
  const isAdmin = s.role === CONFIG.VALUES.ROLE_ADMIN;
  if (!isAdmin && s.memberId !== payerId) throw new Error('AUTH_FORBIDDEN: chỉ chủ bill hoặc admin được duyệt.');
  // Payments are reviewable only on a live (OPEN) bill. This blocks auto-completing a
  // PENDING_APPROVAL bill to DONE via syncBillStatusIfDone_, which would bypass admin approval (audit H4/PS-13).
  if (bill.values[CONFIG.COLS.BILL.STATUS - 1] !== CONFIG.VALUES.BILL_STATUS_OPEN)
    throw new Error('Bill không ở trạng thái hoạt động.');

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    // Only a PENDING split can be reviewed; the write happens only when prev is PENDING (no commit-then-throw).
    const prev = setSplitStatus_(billId, memberId,
      doApprove ? CONFIG.VALUES.PAID_STATUS_PAID : CONFIG.VALUES.PAID_STATUS_UNPAID,
      doApprove ? new Date() : '',
      [CONFIG.VALUES.PAID_STATUS_PENDING]);
    if (prev !== CONFIG.VALUES.PAID_STATUS_PENDING) throw new Error('Khoản này không ở trạng thái chờ duyệt.');
    logEvent('INFO', doApprove ? 'PAYMENT_APPROVED' : 'PAYMENT_REJECTED', `Bill #${billId} / member ${memberId}`, 'Owner/Admin (Web)');
  } finally {
    lock.releaseLock();
  }
  if (doApprove) syncBillStatusIfDone_(billId);
  return { success: true };
}

// Bills created by the caller, with their approval status (for the "Bill bạn tạo" section).
function getMyCreatedBills(token) {
  const s = requireSession_(token);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const billSheet = ss.getSheetByName(CONFIG.SHEET.BILL);
  if (!billSheet || billSheet.getLastRow() < 2) return [];
  const data = billSheet.getDataRange().getValues();
  const out = [];
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][CONFIG.COLS.BILL.CREATED_BY - 1]) !== String(s.memberId)) continue;
    out.push({
      billId: String(data[i][0]),
      description: data[i][1],
      total: Number(data[i][2]),
      date: formatDate(new Date(data[i][5])),
      status: data[i][CONFIG.COLS.BILL.STATUS - 1]
    });
  }
  return out.sort((a, b) => Number(b.billId) - Number(a.billId));
}

