/**
 * Bills — creation, splitting, manual admin actions, settings writes.
 *
 * createBillFromFormImproved holds the script lock across the read-modify-write so two concurrent creates cannot interleave member ids or bill rows.
 */

// ============================================
// API: ACTIONS
// ============================================

function createBillFromFormImproved(data) {
  try {
    // Any authenticated user may create. Admin-created bills go live (OPEN) immediately;
    // member-created bills are held as PENDING_APPROVAL until an admin approves.
    const session = requireSession_(data.token);
    const isAdmin = session.role === CONFIG.VALUES.ROLE_ADMIN;
    const billStatus = isAdmin ? CONFIG.VALUES.BILL_STATUS_OPEN : CONFIG.VALUES.BILL_STATUS_PENDING;
    const createdBy = session.memberId;

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const billSheet = ss.getSheetByName(CONFIG.SHEET.BILL);
    const splitSheet = ss.getSheetByName(CONFIG.SHEET.SPLIT);

    if (!billSheet || !splitSheet) throw new Error('Thiếu sheet "Bill" hoặc "SplitDetail". Vui lòng kiểm tra cấu hình bảng tính.');

    const memberMap = getMemberMap_();
    const bankMap = getBankMap_();
    const payer = memberMap.get(String(data.paidByMemberId));
    if (!payer) throw new Error("Payer not found");

    // --- Server-side validation. The split list decides WHO gets billed and emailed, so it
    //     must never be trusted from the client verbatim (audit H1/M4): reject unknown ids
    //     (would email a non-participant), duplicates (double-bill), bad amounts/date/type. ---
    const splitType = Number(data.splitType);
    if (splitType !== CONFIG.VALUES.SPLIT_TYPE_EQUAL && splitType !== CONFIG.VALUES.SPLIT_TYPE_CUSTOM)
      throw new Error('Loại chia tiền không hợp lệ.');
    if (!Array.isArray(data.selectedMembers) || data.selectedMembers.length === 0)
      throw new Error('Chưa chọn thành viên chia tiền.');
    const memberIds = data.selectedMembers.map(String);
    if (new Set(memberIds).size !== memberIds.length)
      throw new Error('Danh sách thành viên bị trùng.');
    const unknownIds = memberIds.filter(id => !memberMap.get(id));
    if (unknownIds.length) throw new Error('Thành viên không hợp lệ: ' + unknownIds.join(', '));
    // Every id resolves here (unknownIds check above guarantees memberMap.get(id) is non-null).
    const inactiveIds = memberIds.filter(id => memberMap.get(id).active === false);
    if (inactiveIds.length) throw new Error('Thành viên đã ngừng hoạt động, không thể thêm vào bill: ' + inactiveIds.join(', '));
    if (payer.active === false) throw new Error('Người trả (payer) đã ngừng hoạt động, không thể tạo bill.');
    // A working VietQR needs the payer's bank account; without it EVERY split's QR is broken.
    // Block early (nothing written yet) with a clear, actionable message instead of shipping a dead QR.
    if (!String(payer.bankCode || '').trim() || !String(payer.bankNumber || '').trim())
      throw new Error(`Người ứng tiền "${payer.fullName}" chưa có thông tin ngân hàng (ngân hàng + số tài khoản) nên không tạo được mã QR. Vui lòng cập nhật trong Cài đặt rồi tạo lại bill.`);

    const description = String(data.description == null ? '' : data.description).trim().slice(0, 200);
    if (!description) throw new Error('Thiếu nội dung khoản chi.');
    // data.date is a "YYYY-MM-DD" day from the picker. new Date("YYYY-MM-DD") parses as UTC
    // midnight → renders as 07:00 in GMT+7, so every bill showed "7h". Stamp the chosen day
    // with the CURRENT wall-clock time (script timezone) so the row records the real moment.
    const _now = new Date();
    const _dm = String(data.date == null ? '' : data.date).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const billDate = _dm
      ? new Date(Number(_dm[1]), Number(_dm[2]) - 1, Number(_dm[3]), _now.getHours(), _now.getMinutes(), _now.getSeconds())
      : new Date(data.date);
    if (isNaN(billDate.getTime())) throw new Error('Ngày khoản chi không hợp lệ.');

    let splits;
    if (splitType === CONFIG.VALUES.SPLIT_TYPE_EQUAL) {
      const totalInt = Math.round(Number(data.totalAmount));
      if (!isFinite(totalInt) || totalInt <= 0) throw new Error('Tổng tiền không hợp lệ.');
      // Equal split: distribute the rounding remainder so the parts sum EXACTLY to the total
      const n = memberIds.length;
      const base = Math.floor(totalInt / n);
      const remainder = totalInt - base * n;
      splits = memberIds.map((mId, idx) => ({
        memberId: mId,
        amount: base + (idx < remainder ? 1 : 0)
      }));
    } else {
      // Custom: a blank/missing amount means 0 (the client only sends typed fields, and the
      // total-vs-sum mismatch is a deliberate warn-and-allow on the client). Reject negatives.
      splits = memberIds.map(mId => {
        const amount = Number(data.customAmounts ? data.customAmounts[mId] : undefined) || 0;
        if (amount < 0) throw new Error('Số tiền tùy chỉnh không hợp lệ cho thành viên ' + mId);
        return { memberId: mId, amount: amount };
      });
    }

    // Lock so two concurrent submissions can't read the same last row and create duplicate bill IDs
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    let newBillId;
    try {
      // Initialize headers if empty
      if (billSheet.getLastRow() === 0) billSheet.appendRow(SHEET_HEADERS.Bill);
      if (splitSheet.getLastRow() === 0) splitSheet.appendRow(SHEET_HEADERS.SplitDetail);

      const lastBillId = billSheet.getLastRow() > 1
        ? Number(billSheet.getRange(billSheet.getLastRow(), 1).getValue())
        : 0;
      newBillId = lastBillId + 1; // Simple auto-increment

      // Total: dùng số client gửi nếu hợp lệ, ngược lại tính từ tổng các phần (không bao giờ để
      // chuỗi công thức lọt vào cột Total). description trung hòa formula injection.
      const _totalNum = Number(data.totalAmount);
      const storedTotal = isFinite(_totalNum) ? Math.round(_totalNum)
        : splits.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
      billSheet.appendRow([
        newBillId, sanitizeCell_(description), storedTotal, data.paidByMemberId,
        splitType, billDate, billStatus, false, createdBy
      ]);

      const splitRows = [];
      splits.forEach(s => {
        const member = memberMap.get(String(s.memberId));
        if (!member) return;

        // If payer is included, mark as PAID immediately
        const isPayer = String(s.memberId) === String(data.paidByMemberId);
        const status = isPayer ? CONFIG.VALUES.PAID_STATUS_PAID : CONFIG.VALUES.PAID_STATUS_UNPAID;
        const paidDate = isPayer ? new Date() : '';

        // Content for Transfer: "HBAC [BillID] [MemberName]"
        const content = `HBAC ${newBillId} ${removeVietnamese(member.fullName)}`.substring(0, 50); // limit length
        const qr = generateQRCodeUrl(payer, s.amount, content, bankMap);

        splitRows.push([newBillId, s.memberId, s.amount, qr, content, status, paidDate, 0]);
      });

      // One batched write instead of appendRow per member
      if (splitRows.length > 0) {
        splitSheet.getRange(splitSheet.getLastRow() + 1, 1, splitRows.length, splitRows[0].length).setValues(splitRows);
      }
    } finally {
      lock.releaseLock();
    }

    if (billStatus === CONFIG.VALUES.BILL_STATUS_OPEN) {
      // Admin bill goes live: sync if everyone already paid, then notify.
      syncBillStatusIfDone_(newBillId);
      if (data.sendEmail) sendEmailsForBill_(newBillId);
      logEvent('INFO', 'CREATE_BILL', `Bill #${newBillId} created: ${data.description}`, createdBy);
    } else {
      // Member bill held for approval — no email/share until an admin approves.
      logEvent('INFO', 'CREATE_BILL_PENDING', `Bill #${newBillId} chờ duyệt: ${data.description}`, createdBy);
    }
    return { success: true, billId: newBillId, status: billStatus };
  } catch (e) {
    logEvent('ERROR', 'CREATE_BILL', e.toString(), 'Web');
    throw e;
  }
}

function triggerBillAction(billId, action, password) {
  try {
     requireAdminToken_(password);

     const id = Number(billId);
     if (isNaN(id)) throw new Error("Invalid Bill ID");
     const clubName = getConfigValue('CLUB_NAME', 'HBAC');
     const webAppUrl = getConfigValue('PUBLIC_APP_URL', CONFIG.DEFAULT_CONFIG.PUBLIC_APP_URL);

     // Manual mail actions apply only to a live (OPEN) bill — never dun members of a
     // pending-approval / rejected / done bill, matching the auto-reminder's OPEN-only rule (audit M1).
     const bill = getBillRow_(id);
     if (!bill) throw new Error('Không tìm thấy bill #' + id);
     if (bill.values[CONFIG.COLS.BILL.STATUS - 1] !== CONFIG.VALUES.BILL_STATUS_OPEN)
       throw new Error('Chỉ gửi mail cho bill đang mở (OPEN).');

     if (action === 'RESEND_ALL') {
       sendEmailsForBill_(id);
       return { success: true, message: `Đã gửi lại email cho Bill #${id}` };
     } else if (action === 'REMIND_UNPAID') {
       // Send only to members who haven't paid and aren't pending-approval, reusing the
       // shared reminder template. Manual reminders do NOT bump REMINDER_COUNT so a
       // deliberate admin nudge never burns the auto-reminder cap (audit lives in the log).
       // Each send is wrapped so one bad address / quota error can't abort the whole run.
       const debts = getDebtsForBill_(id);
       let quota = remainingMailQuota_();
       let count = 0;
       debts.forEach(d => {
         if (!(isActionableUnpaid_(d.paidStatus) && d.email)) return;
         if (quota <= 0) return; // out of daily mail quota — skip the rest silently here
         try {
           sendReminderEmail_(d, id, clubName, webAppUrl);
           quota--;
           count++;
         } catch (e) {
           logEvent('ERROR', 'MANUAL_REMIND', `Failed for ${d.email}: ${e.message}`, 'Admin (Web)');
         }
       });
       if (count > 0) {
         // Mark the bill reminded (REMINDER_SENT) — same "Reminded" column the auto-reminder updates.
         SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET.BILL)
           .getRange(bill.rowIndex, CONFIG.COLS.BILL.REMINDER_SENT).setValue(new Date());
       }
       logEvent('INFO', 'MANUAL_REMIND', `Bill #${id} - Sent ${count} emails`, 'Admin (Web)');
       return { success: true, message: `Đã gửi nhắc nợ tới ${count} người.` };
     }
     return { success: false, message: 'Unknown Action' };
  } catch (e) {
    logEvent('ERROR', 'TRIGGER_ACTION', e.toString(), 'Admin (Web)');
    throw e;
  }
}

// Low-level: set a split's status (+ paid date) for (billId, memberId). Returns the
// PREVIOUS status so callers can enforce transitions. Caller holds the lock.
// If allowedFrom is given, the cell is written ONLY when the previous status is in that
// set — so an illegal transition is rejected BEFORE any write (never commit-then-throw;
// audit H4). The previous status is returned either way; the caller compares it and
// surfaces its own message.
function setSplitStatus_(billId, memberId, status, paidDate, allowedFrom) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG.SHEET.SPLIT);
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(billId) && String(data[i][1]) === String(memberId)) {
      const prev = data[i][CONFIG.COLS.SPLIT.PAID_STATUS - 1];
      if (!allowedFrom || allowedFrom.indexOf(prev) !== -1) {
        sheet.getRange(i + 1, CONFIG.COLS.SPLIT.PAID_STATUS, 1, 2).setValues([[status, paidDate || '']]);
      }
      return prev;
    }
  }
  throw new Error('Record not found');
}

// Set of bill IDs that are active (OPEN/DONE) — used to exclude pending/rejected bills.
function getActiveBillIds_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const billSheet = ss.getSheetByName(CONFIG.SHEET.BILL);
  const set = new Set();
  if (!billSheet || billSheet.getLastRow() < 2) return set;
  const data = billSheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    const status = data[i][CONFIG.COLS.BILL.STATUS - 1];
    if (status !== CONFIG.VALUES.BILL_STATUS_PENDING && status !== CONFIG.VALUES.BILL_STATUS_REJECTED) set.add(String(data[i][0]));
  }
  return set;
}

// Read a bill row (1-based row index + values) by id, or null.
function getBillRow_(billId) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const billSheet = ss.getSheetByName(CONFIG.SHEET.BILL);
  if (!billSheet) return null;
  const data = billSheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(billId)) return { rowIndex: i + 1, values: data[i] };
  }
  return null;
}

function setBillStatus_(billId, status) {
  const row = getBillRow_(billId);
  if (!row) throw new Error('Không tìm thấy bill #' + billId);
  SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET.BILL)
    .getRange(row.rowIndex, CONFIG.COLS.BILL.STATUS).setValue(status);
  return row;
}

function updateSettings(newSettings, password) {
  requireAdminToken_(password);

  const sheet = initializeConfigSheet();
  const data = sheet.getDataRange().getValues();
  const map = new Map();
  for(let i=1; i<data.length; i++) map.set(data[i][0], i+1);

  Object.keys(newSettings).forEach(key => {
    if(map.has(key)) {
      sheet.getRange(map.get(key), 2).setValue(newSettings[key]);
      sheet.getRange(map.get(key), 4).setValue(new Date()); // refresh LastUpdate
    } else {
      sheet.appendRow([key, newSettings[key], 'Updated via App', new Date()]);
    }
  });
  invalidateCache_('config');
  logEvent('INFO', 'CONFIG_CHANGE', 'Settings updated', 'Admin (Web)');
}

// Persist a single SystemConfig key/value (creates the row if missing) + refresh cache.
function setConfigValue_(key, value) {
  const sheet = initializeConfigSheet();
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === key) {
      sheet.getRange(i + 1, 2).setValue(value);
      sheet.getRange(i + 1, 4).setValue(new Date());
      invalidateCache_('config');
      return;
    }
  }
  sheet.appendRow([key, value, 'Updated via App', new Date()]);
  invalidateCache_('config');
}


// Web-facing wrapper: verifies the admin password, then toggles the daily reminder trigger.
// The plain setup/remove functions stay public for the in-sheet menu (editors only).
function toggleReminderTrigger(enable, password) {
  requireAdminToken_(password);
  if (enable) setupDailyReminderTrigger();
  else removeDailyReminderTrigger();
  // Mirror the state into SystemConfig so getSettings() never needs getProjectTriggers().
  setConfigValue_('AUTO_REMINDER_ENABLED', enable ? 'true' : 'false');
  return { success: true };
}

// Web-facing wrapper: toggles the daily 8pm pending-approval digest trigger.
function toggleApprovalReport(enable, password) {
  requireAdminToken_(password);
  if (enable) setupDailyReportTrigger();
  else removeDailyReportTrigger();
  setConfigValue_('ADMIN_REPORT_ENABLED', enable ? 'true' : 'false');
  return { success: true };
}

