/**
 * Read endpoints — app bootstrap payload, debts, dashboard, logs, reports.
 *
 * These are the queries the UI calls on load. Each one is guarded at the router by the auth level declared in shared/contract/src/actions.ts.
 */

// ============================================
// API: FRONTEND DATA FETCHING
// ============================================

// Initial app payload, bundled into login responses so the client needs ONE round-trip after
// sign-in (login) instead of two (login + getData). Resilient: returns null if data read fails
// so a transient data issue can't block authentication — the client falls back to getData().
function bootstrapAppData_() {
  try { return getData(); } catch (e) { return null; }
}

function getData() {
  try {
    return {
      members: getAllMembers(),
      settings: getSettings(),
      banks: getAllBanks()
    };
  } catch (e) {
    logEvent('ERROR', 'getData', e.toString());
    throw e;
  }
}

// Bank list for the editable bank dropdown (code + display name). Empty if Bank sheet unset.
function getAllBanks() {
  if (_cache.banks) return _cache.banks;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG.SHEET.BANK);
  if (!sheet || sheet.getLastRow() < 2) { _cache.banks = []; return _cache.banks; }
  _cache.banks = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues()
    .filter(r => r[0])
    .map(r => ({ code: String(r[0]), name: String(r[1]) }));
  return _cache.banks;
}

// Member updates THEIR OWN bank info (account holder / bank / number). memberId from token.
function updateMyBank(token, bank) {
  const s = requireSession_(token);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG.SHEET.DATA);
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(s.memberId)) {
      sheet.getRange(i + 1, CONFIG.COLS.DATA.BANK_CODE, 1, 3).setValues([[
        sanitizeCell_(String(bank.bankCode || '')), sanitizeCell_(String(bank.bankNumber || '')), sanitizeCell_(String(bank.bankOwner || ''))
      ]]);
      invalidateCache_('members'); // so getProfileFor_ below re-reads the new bank info
      logEvent('INFO', 'UPDATE_BANK', s.memberId, getProfileFor_(s.memberId).fullName);
      return getProfileFor_(s.memberId); // updated profile so client refreshes
    }
  }
  throw new Error('Không tìm thấy thành viên.');
}

function getMemberDebts(memberId) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const splitSheet = ss.getSheetByName(CONFIG.SHEET.SPLIT);
    const billSheet = ss.getSheetByName(CONFIG.SHEET.BILL);
    
    // Check if sheets exist, if not return empty structure
    if (!splitSheet || !billSheet) return { totalDebt: 0, debts: [], paidHistory: [] };

    const splitData = splitSheet.getDataRange().getValues();
    const billData = billSheet.getDataRange().getValues();
    
    const unpaidDebts = [];
    const paidHistory = [];
    let totalDebt = 0;
    const now = new Date();
    
    for (let i = 1; i < splitData.length; i++) {
      if (String(splitData[i][1]) !== String(memberId)) continue;
      
      const billId = splitData[i][0];
      const amount = Number(splitData[i][2]);
      const paidStatus = splitData[i][5];
      const paidDate = splitData[i][6];
      const qrUrl = splitData[i][3];
      const transferContent = splitData[i][4];
      
      const billRow = billData.find(b => b[0] == billId);
      if (!billRow) continue;
      // Skip bills not yet active (awaiting admin approval) or rejected — they aren't real debts yet.
      const billStatus = billRow[CONFIG.COLS.BILL.STATUS - 1];
      if (billStatus === CONFIG.VALUES.BILL_STATUS_PENDING || billStatus === CONFIG.VALUES.BILL_STATUS_REJECTED) continue;

      const description = billRow[1];
      const billDate = new Date(billRow[5]);
      const daysDiff = Math.floor((now - billDate) / (1000 * 60 * 60 * 24));

      const item = {
        billId, description, amount, qrUrl, transferContent,
        date: formatDate(billDate),
        daysOverdue: daysDiff,
        pending: paidStatus === CONFIG.VALUES.PAID_STATUS_PENDING // awaiting bill-owner approval
      };

      if (paidStatus !== CONFIG.VALUES.PAID_STATUS_PAID) {
        totalDebt += amount;
        unpaidDebts.push(item);
      } else {
        item.paidDate = formatDate(new Date(paidDate));
        paidHistory.push(item);
      }
    }
    
    // Sort: Newest first
    paidHistory.sort((a,b) => b.billId - a.billId);
    unpaidDebts.sort((a,b) => b.billId - a.billId);
    
    return { totalDebt, debts: unpaidDebts, paidHistory: paidHistory.slice(0, 20) };
  } catch (e) {
    logEvent('ERROR', 'getMemberDebts', e.toString());
    throw e;
  }
}

function getDashboardData() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const splitSheet = ss.getSheetByName(CONFIG.SHEET.SPLIT);
    const billSheet = ss.getSheetByName(CONFIG.SHEET.BILL);
    
    if (!splitSheet || !billSheet) return { stats: { totalDebt: 0, overdueCount: 0, paidAmount: 0 }, overdueDebts: [], byMember: [] };

    const splitData = splitSheet.getDataRange().getValues();
    const billData = billSheet.getDataRange().getValues();
    
    let totalDebt = 0;
    let overdueCount = 0;
    let paidAmount = 0;
    const memberDebts = {};
    const overdueBills = [];
    const now = new Date();
    const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    // Read the threshold ONCE (was previously called inside the loop -> reads config sheet + triggers per row)
    const overdueThreshold = Number(getConfigValue('REMINDER_DAYS_THRESHOLD', CONFIG.DEFAULT_CONFIG.REMINDER_DAYS_THRESHOLD));
    
    const billsMap = new Map();
    billData.slice(1).forEach(r => billsMap.set(String(r[0]), { desc: r[1], date: new Date(r[5]), status: r[CONFIG.COLS.BILL.STATUS - 1] }));

    const members = getAllMembers();
    const memberMap = new Map();
    members.forEach(m => memberMap.set(String(m.memberId), m.fullName));

    for (let i = 1; i < splitData.length; i++) {
      const billId = String(splitData[i][0]);
      const memberId = String(splitData[i][1]);
      const amount = Number(splitData[i][2]);
      const paidStatus = splitData[i][5];
      const paidDate = splitData[i][6];
      
      const billInfo = billsMap.get(billId);
      if (!billInfo) continue; // Skip if bill deleted or header
      // Skip bills awaiting approval / rejected — not active debts.
      if (billInfo.status === CONFIG.VALUES.BILL_STATUS_PENDING || billInfo.status === CONFIG.VALUES.BILL_STATUS_REJECTED) continue;

      const daysDiff = Math.floor((now - billInfo.date) / (1000 * 60 * 60 * 24));
      
      if (paidStatus !== CONFIG.VALUES.PAID_STATUS_PAID) {
        totalDebt += amount;
        if (!memberDebts[memberId]) memberDebts[memberId] = 0;
        memberDebts[memberId] += amount;
        
        if (daysDiff > overdueThreshold) {
          overdueCount++;
          overdueBills.push({
            billId, memberName: memberMap.get(memberId) || memberId,
            amount, description: billInfo.desc, daysOverdue: daysDiff
          });
        }
      } else if (paidDate && new Date(paidDate) >= firstDayOfMonth) {
        paidAmount += amount;
      }
    }
    
    const byMember = Object.keys(memberDebts).map(id => ({
      memberId: id,
      memberName: memberMap.get(id) || id,
      totalDebt: memberDebts[id]
    })).sort((a, b) => b.totalDebt - a.totalDebt);
    
    return {
      stats: { totalDebt, overdueCount, paidAmount },
      overdueDebts: overdueBills.slice(0, 20),
      byMember
    };
  } catch (e) {
    logEvent('ERROR', 'getDashboardData', e.toString());
    throw e;
  }
}

function getLogs(filters, password) {
  requireAdminToken_(password); // before try: a wrong credential must reach the client as an error, not an empty log list
  try {
    const sheet = initializeLogSheet();
    const limit = filters?.limit || 50;
    // Optimize: Get only last N rows instead of reading everything
    const lastRow = sheet.getLastRow();
    if (lastRow <= 1) return { logs: [], statistics: { totalLogs: 0 } };
    
    const startRow = Math.max(2, lastRow - limit + 1);
    const data = sheet.getRange(startRow, 1, lastRow - startRow + 1, 5).getValues().reverse();
    
    const logs = data.map(r => {
      // FIX: Explicitly convert Date to String to prevent serialization issues in google.script.run
      let timeStr = "";
      if (r[0] instanceof Date) {
        timeStr = Utilities.formatDate(r[0], Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm:ss");
      } else {
        timeStr = String(r[0]);
      }

      return {
        timestamp: timeStr, 
        level: r[1], 
        action: r[2], 
        details: r[3], 
        user: r[4]
      };
    });
    return { logs, statistics: { totalLogs: lastRow - 1 } };
  } catch (e) { 
    // Return empty but valid structure to prevent frontend crash
    return { logs: [{timestamp: new Date().toISOString(), level: 'ERROR', action: 'GET_LOGS', details: e.toString(), user: 'System'}], statistics: { totalLogs: 0 } }; 
  }
}

function getUnpaidDebtSummary(credential) {
  requireAdminToken_(credential); // guards per-member debt totals (was previously unguarded)
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const splitSheet = ss.getSheetByName(CONFIG.SHEET.SPLIT);
    if (!splitSheet) return [];
    
    const splitData = splitSheet.getDataRange().getValues();
    const members = getAllMembers();
    const activeBillIds = getActiveBillIds_(); // only OPEN/DONE bills count
    const debtMap = new Map(); // memberId -> totalAmount

    for (let i = 1; i < splitData.length; i++) {
      if (!activeBillIds.has(String(splitData[i][0]))) continue;
      const memberId = String(splitData[i][1]);
      const amount = Number(splitData[i][2]);
      const paidStatus = splitData[i][5];

      if (paidStatus !== CONFIG.VALUES.PAID_STATUS_PAID) {
         const current = debtMap.get(memberId) || 0;
         debtMap.set(memberId, current + amount);
      }
    }
    
    const result = [];
    debtMap.forEach((amt, id) => {
      const member = members.find(m => m.memberId === id);
      if (member) {
        result.push({ memberId: id, fullName: member.fullName, totalDebt: amt });
      }
    });
    
    return result.sort((a, b) => b.totalDebt - a.totalDebt);
  } catch (e) {
    logEvent('ERROR', 'getUnpaidDebtSummary', e.toString());
    throw e;
  }
}

