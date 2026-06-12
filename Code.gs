
// ============================================
// CONFIGURATION
// ============================================
const CONFIG = {
  SHEET: {
    BILL: 'Bill',
    SPLIT: 'SplitDetail',
    DATA: 'Data',
    BANK: 'Bank',
    LOG: 'SystemLog',
    CONFIG: 'SystemConfig'
  },
  COLS: {
    BILL: { ID: 1, DESCRIPTION: 2, TOTAL: 3, PAID_BY_MEMBER_ID: 4, SPLIT_TYPE: 5, DATE: 6, STATUS: 7, REMINDER_SENT: 8 },
    SPLIT: { BILL_ID: 1, MEMBER_ID: 2, AMOUNT: 3, QR_URL: 4, TRANSFER_CONTENT: 5, PAID_STATUS: 6, PAID_DATE: 7, REMINDER_COUNT: 8 },
    DATA: { MEMBER_ID: 1, FULLNAME: 2, EMAIL: 3, BANK_CODE: 4, BANK_NUMBER: 5, BANK_OWNER: 6 },
    BANK: { BANK_CODE: 1, BANK_NAME: 2, VIETQR_ID: 3 }
  },
  VALUES: {
    SPLIT_TYPE_EQUAL: 1,
    SPLIT_TYPE_CUSTOM: 2,
    BILL_STATUS_OPEN: 'OPEN',
    BILL_STATUS_DONE: 'DONE',
    PAID_STATUS_PAID: 'PAID',
    PAID_STATUS_UNPAID: 'UNPAID'
  },
  DEFAULT_CONFIG: {
    CLUB_NAME: 'HBAC',
    REMINDER_DAYS_THRESHOLD: 2,
    INCLUDE_PAYER_IN_SPLIT: true,
    ADMIN_EMAIL: 'admin@example.com',
    ADMIN_PASSWORD: '1234',
    AUTO_REMINDER_TIME: 9,
    ADMIN_REPORT_TIME: 20,
    // Số lần nhắc nợ tự động tối đa cho mỗi khoản. 0 = không giới hạn (gửi mãi tới khi trả).
    // Nhắc thủ công (REMIND_UNPAID) bỏ qua giới hạn này nhưng vẫn tăng REMINDER_COUNT.
    MAX_REMINDERS: 3,
    // URL công khai của frontend (Vercel) — dùng làm link trong email gửi cho thành viên.
    // Có thể đổi trong Sheet config nếu sau này deploy sang domain khác.
    PUBLIC_APP_URL: 'https://hbac-finance.vercel.app/'
  }
};

// ============================================
// CORE: DO GET (WEB APP)
// ============================================
function doGet(e) {
  return HtmlService.createTemplateFromFile('index')
    .evaluate()
    .setTitle('HBAC Finance Hub')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no');
}

// ============================================
// MENU & TRIGGERS
// ============================================
function onOpen() {
  const ui = SpreadsheetApp.getUi();
  ui.createMenu('HBAC Finance')
    .addItem('1. Gen lại QR cho bill đang chọn', 'menuGenerateQR')
    .addItem('2. Gửi mail cho bill đang chọn', 'menuSendEmails')
    .addItem('3. Gửi nhắc nợ quá hạn ngay', 'menuSendReminders')
    .addSeparator()
    .addSubMenu(ui.createMenu('⚙️ Cài đặt & Trigger')
      .addItem('Bật nhắc nợ tự động (Hàng ngày)', 'setupDailyReminderTrigger')
      .addItem('Tắt nhắc nợ tự động', 'removeDailyReminderTrigger')
      .addItem('Khởi tạo Sheet Config/Log', 'initSystemSheets'))
    .addToUi();
}

function initSystemSheets() {
  initializeConfigSheet();
  initializeLogSheet();
  SpreadsheetApp.getUi().alert('Đã khởi tạo/kiểm tra các sheet hệ thống.');
}

// ============================================
// API: FRONTEND DATA FETCHING
// ============================================

function getData() {
  try {
    return {
      members: getAllMembers(),
      settings: getSettings()
    };
  } catch (e) {
    logEvent('ERROR', 'getData', e.toString());
    throw e;
  }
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
      
      const description = billRow[1];
      const billDate = new Date(billRow[5]);
      const daysDiff = Math.floor((now - billDate) / (1000 * 60 * 60 * 24));
      
      const item = {
        billId, description, amount, qrUrl, transferContent,
        date: formatDate(billDate),
        daysOverdue: daysDiff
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
    billData.slice(1).forEach(r => billsMap.set(String(r[0]), { desc: r[1], date: new Date(r[5]) }));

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
  requireAdmin_(password); // before try: a wrong password must reach the client as an error, not an empty log list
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

function getUnpaidDebtSummary() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const splitSheet = ss.getSheetByName(CONFIG.SHEET.SPLIT);
    if (!splitSheet) return [];
    
    const splitData = splitSheet.getDataRange().getValues();
    const members = getAllMembers();
    const debtMap = new Map(); // memberId -> totalAmount
    
    for (let i = 1; i < splitData.length; i++) {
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

// ============================================
// API: ACTIONS
// ============================================

function createBillFromFormImproved(data) {
  try {
    requireAdmin_(data.adminPassword);

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const billSheet = ss.getSheetByName(CONFIG.SHEET.BILL);
    const splitSheet = ss.getSheetByName(CONFIG.SHEET.SPLIT);

    if (!billSheet || !splitSheet) throw new Error('Thiếu sheet "Bill" hoặc "SplitDetail". Vui lòng kiểm tra cấu hình bảng tính.');

    const memberMap = getMemberMap_();
    const bankMap = getBankMap_();
    const payer = memberMap.get(String(data.paidByMemberId));
    if (!payer) throw new Error("Payer not found");

    let splits;
    if (data.splitType === CONFIG.VALUES.SPLIT_TYPE_EQUAL) {
      // Equal split: distribute the rounding remainder so the parts sum EXACTLY to the total
      const n = data.selectedMembers.length;
      const totalInt = Math.round(Number(data.totalAmount));
      const base = Math.floor(totalInt / n);
      const remainder = totalInt - base * n;
      splits = data.selectedMembers.map((mId, idx) => ({
        memberId: mId,
        amount: base + (idx < remainder ? 1 : 0)
      }));
    } else {
      splits = data.selectedMembers.map(mId => ({
        memberId: mId,
        amount: Number(data.customAmounts[mId]) || 0
      }));
    }

    // Lock so two concurrent submissions can't read the same last row and create duplicate bill IDs
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    let newBillId;
    try {
      // Initialize headers if empty
      if (billSheet.getLastRow() === 0) billSheet.appendRow(['ID', 'Description', 'Total', 'PaidBy', 'SplitType', 'Date', 'Status', 'Reminded']);
      if (splitSheet.getLastRow() === 0) splitSheet.appendRow(['BillID', 'MemberID', 'Amount', 'QR', 'Content', 'Status', 'PaidDate', 'ReminderCount']);

      const lastBillId = billSheet.getLastRow() > 1
        ? Number(billSheet.getRange(billSheet.getLastRow(), 1).getValue())
        : 0;
      newBillId = lastBillId + 1; // Simple auto-increment

      billSheet.appendRow([
        newBillId, data.description, data.totalAmount, data.paidByMemberId,
        data.splitType, new Date(data.date), CONFIG.VALUES.BILL_STATUS_OPEN, false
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

    // Sync status immediately if everyone is paid (unlikely but possible if only payer selected)
    syncBillStatusIfDone_(newBillId);

    if(data.sendEmail) sendEmailsForBill_(newBillId);

    // Log with Admin context
    logEvent('INFO', 'CREATE_BILL', `Bill #${newBillId} created: ${data.description}`, 'Admin (Web)');
    return { success: true, billId: newBillId };
  } catch (e) {
    logEvent('ERROR', 'CREATE_BILL', e.toString(), 'Admin (Web)');
    throw e;
  }
}

function triggerBillAction(billId, action, password) {
  try {
     requireAdmin_(password);

     const id = Number(billId);
     if (isNaN(id)) throw new Error("Invalid Bill ID");
     const clubName = getConfigValue('CLUB_NAME', 'HBAC');
     const webAppUrl = getConfigValue('PUBLIC_APP_URL', CONFIG.DEFAULT_CONFIG.PUBLIC_APP_URL);

     if (action === 'RESEND_ALL') {
       sendEmailsForBill_(id);
       return { success: true, message: `Đã gửi lại email cho Bill #${id}` };
     } else if (action === 'REMIND_UNPAID') {
       // Send only to unpaid members, reusing the shared reminder template.
       // Manual reminders ignore MAX_REMINDERS (admin acted deliberately) but still
       // bump REMINDER_COUNT so the audit trail stays consistent with auto-reminders.
       const debts = getDebtsForBill_(id);
       let count = 0;
       const sentMemberIds = [];
       debts.forEach(d => {
         if (d.paidStatus !== CONFIG.VALUES.PAID_STATUS_PAID && d.email) {
           sendReminderEmail_(d, id, clubName, webAppUrl);
           sentMemberIds.push(d.memberId);
           count++;
         }
       });
       bumpReminderCounts_(id, sentMemberIds);
       logEvent('INFO', 'MANUAL_REMIND', `Bill #${id} - Sent ${count} emails`, 'Admin (Web)');
       return { success: true, message: `Đã gửi nhắc nợ tới ${count} người.` };
     }
     return { success: false, message: 'Unknown Action' };
  } catch (e) {
    logEvent('ERROR', 'TRIGGER_ACTION', e.toString(), 'Admin (Web)');
    throw e;
  }
}

function confirmPayment(billId, memberId) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(CONFIG.SHEET.SPLIT);
    const data = sheet.getDataRange().getValues();
    
    // Get member info for logging
    const member = getMemberById(memberId);
    const userLog = member ? `${member.fullName} (Portal)` : `Member ${memberId}`;

    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0]) === String(billId) && String(data[i][1]) === String(memberId)) {
        sheet.getRange(i + 1, CONFIG.COLS.SPLIT.PAID_STATUS, 1, 2).setValues([[CONFIG.VALUES.PAID_STATUS_PAID, new Date()]]); // Status + PaidDate
        
        // Log explicitly using the Member's Name
        logEvent('INFO', 'CONFIRM_PAYMENT', `Bill #${billId} confirmed by user`, userLog);
        
        syncBillStatusIfDone_(billId);
        return { success: true };
      }
    }
    throw new Error('Record not found');
  } catch(e) { 
    logEvent('ERROR', 'CONFIRM_PAYMENT_FAIL', e.toString(), 'Unknown');
    throw e; 
  }
}

function updateSettings(newSettings, password) {
  requireAdmin_(password);

  const sheet = initializeConfigSheet();
  const data = sheet.getDataRange().getValues();
  const map = new Map();
  for(let i=1; i<data.length; i++) map.set(data[i][0], i+1);

  Object.keys(newSettings).forEach(key => {
    // Empty password field in the UI means "keep current" — never blank it out
    if (key === 'ADMIN_PASSWORD' && String(newSettings[key] == null ? '' : newSettings[key]) === '') return;
    if(map.has(key)) {
      sheet.getRange(map.get(key), 2).setValue(newSettings[key]);
      sheet.getRange(map.get(key), 4).setValue(new Date()); // refresh LastUpdate
    } else {
      sheet.appendRow([key, newSettings[key], 'Updated via App', new Date()]);
    }
  });
  logEvent('INFO', 'CONFIG_CHANGE', 'Settings updated', 'Admin (Web)');
}

function testEmail(password) {
  requireAdmin_(password);
  const email = Session.getEffectiveUser().getEmail();
  MailApp.sendEmail({
    to: email,
    subject: "Test",
    body: "System email working."
  });
}

// Web-facing wrapper: verifies the admin password, then toggles the daily reminder trigger.
// The plain setup/remove functions stay public for the in-sheet menu (editors only).
function toggleReminderTrigger(enable, password) {
  requireAdmin_(password);
  if (enable) setupDailyReminderTrigger();
  else removeDailyReminderTrigger();
  return { success: true };
}

// ============================================
// HELPERS & INTERNAL
// ============================================

function getAllMembers() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG.SHEET.DATA);
  if (!sheet || sheet.getLastRow() < 2) return []; // empty or header-only -> avoid getRange(...,0,...) crash
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, 6).getValues()
    .filter(r => r[0])
    .map(r => ({
      memberId: String(r[0]), fullName: String(r[1]), email: String(r[2]),
      bankCode: String(r[3]), bankNumber: String(r[4]), bankOwner: String(r[5])
    }));
}

function getMemberById(id) {
  return getAllMembers().find(m => m.memberId === String(id));
}

function getSettings() {
  const sheet = initializeConfigSheet();
  const data = sheet.getDataRange().getValues().slice(1);
  // SECURITY: never ship the admin password to the browser — verification happens server-side
  const configs = data
    .map(r => ({ key: r[0], value: r[1] }))
    .filter(c => c.key !== 'ADMIN_PASSWORD');
  
  const triggers = ScriptApp.getProjectTriggers();
  const hasReminder = triggers.some(t => t.getHandlerFunction() === 'sendRemindersForOverdueBills');
  
  return { configs, triggers: { autoReminder: hasReminder, adminReport: false } };
}

function initializeConfigSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(CONFIG.SHEET.CONFIG);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.SHEET.CONFIG);
    sheet.appendRow(['Key', 'Value', 'Description', 'LastUpdate']);
  }

  // Ensure all default keys exist
  const data = sheet.getDataRange().getValues();
  const existingKeys = new Set(data.slice(1).map(r => r[0]));

  Object.entries(CONFIG.DEFAULT_CONFIG).forEach(([k, v]) => {
    if (!existingKeys.has(k)) {
      sheet.appendRow([k, v, 'Default', new Date()]);
    }
  });

  return sheet;
}

function initializeLogSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(CONFIG.SHEET.LOG);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.SHEET.LOG);
    sheet.appendRow(['Timestamp', 'Level', 'Action', 'Details', 'User']);
  }
  return sheet;
}

// Modified logEvent to accept userOverride
function logEvent(level, action, details, userOverride) {
  try {
    const sheet = initializeLogSheet();
    // Prioritize userOverride (e.g. from Portal login), fallback to Session (e.g. Admin/Dev), then Anonymous
    let user = userOverride;
    if (!user) {
        try {
            user = Session.getEffectiveUser().getEmail();
        } catch(e) {}
    }
    if (!user) user = 'Anonymous';

    sheet.appendRow([new Date(), level, action, details, user]);
  } catch(e) { console.error("Logging failed", e); }
}

function getConfigValue(key, def) {
  // Read the config sheet directly — getSettings() also queries project triggers, which is slow
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG.SHEET.CONFIG);
  if (!sheet) return def;
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === key) {
      return (data[i][1] === '' || data[i][1] === null) ? def : data[i][1];
    }
  }
  return def;
}

function verifyAdminPassword(pass) {
  const stored = String(getConfigValue('ADMIN_PASSWORD', CONFIG.DEFAULT_CONFIG.ADMIN_PASSWORD));
  return String(pass) === stored;
}

function requireAdmin_(pass) {
  if (!verifyAdminPassword(pass)) throw new Error('Sai mật khẩu admin.');
}

function getMemberMap_() {
  const map = new Map();
  getAllMembers().forEach(m => map.set(m.memberId, m));
  return map;
}

function getBankMap_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const bankSheet = ss.getSheetByName(CONFIG.SHEET.BANK);
  const map = new Map();
  if (bankSheet && bankSheet.getLastRow() >= 2) {
    bankSheet.getRange(2, 1, bankSheet.getLastRow() - 1, 3).getValues()
      .forEach(b => map.set(String(b[0]), b[2]));
  }
  return map;
}

function generateQRCodeUrl(member, amount, content, bankMap) {
  // Callers generating many QRs pass a preloaded bankMap to avoid re-reading the Bank sheet per split
  const banks = bankMap || getBankMap_();
  const bankId = banks.get(String(member.bankCode)) || '970423'; // Default TPBank

  return `https://img.vietqr.io/image/${bankId}-${member.bankNumber}-compact2.png?amount=${amount}&addInfo=${encodeURIComponent(content)}&accountName=${encodeURIComponent(member.bankOwner)}`;
}

function formatDate(date) {
  if (!date) return '';
  const d = (date instanceof Date) ? date : new Date(date);
  if (isNaN(d.getTime())) return '';
  return Utilities.formatDate(d, Session.getScriptTimeZone(), 'dd/MM/yyyy');
}

function removeVietnamese(str) {
  return str.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D");
}

// ============================================
// MENU HANDLERS (EXPOSED)
// ============================================

function menuGenerateQR() {
  const billId = getActiveBillId();
  if(!billId) return;
  
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const splitSheet = ss.getSheetByName(CONFIG.SHEET.SPLIT);
  const billSheet = ss.getSheetByName(CONFIG.SHEET.BILL);
  const splits = splitSheet.getDataRange().getValues();
  
  const billRow = billSheet.getDataRange().getValues().find(r => String(r[0]) === String(billId));
  if(!billRow) { SpreadsheetApp.getUi().alert('Bill not found'); return; }
  
  const memberMap = getMemberMap_();
  const bankMap = getBankMap_();
  const payer = memberMap.get(String(billRow[3]));
  if(!payer) { SpreadsheetApp.getUi().alert('Payer info invalid'); return; }

  for(let i=1; i<splits.length; i++) {
    if(String(splits[i][0]) === String(billId)) {
      const mId = splits[i][1];
      const amt = splits[i][2];
      const member = memberMap.get(String(mId));
      if(member) {
        const content = `HBAC ${billId} ${removeVietnamese(member.fullName)}`.substring(0, 50);
        const qr = generateQRCodeUrl(payer, amt, content, bankMap);
        splitSheet.getRange(i+1, CONFIG.COLS.SPLIT.QR_URL, 1, 2).setValues([[qr, content]]);
      }
    }
  }
  SpreadsheetApp.getUi().alert('Generated QRs for Bill #' + billId);
  logEvent('INFO', 'GEN_QR', `Manual QR Gen for Bill #${billId}`, Session.getActiveUser().getEmail());
}

function menuSendEmails() {
  const billId = getActiveBillId();
  if(!billId) return;
  sendEmailsForBill_(billId);
  SpreadsheetApp.getUi().alert('Emails sent for Bill #' + billId);
  logEvent('INFO', 'SEND_EMAIL', `Manual Email Send for Bill #${billId}`, Session.getActiveUser().getEmail());
}

function menuSendReminders() {
  const count = sendRemindersForOverdueBills();
  SpreadsheetApp.getUi().alert(`Đã gửi ${count} email nhắc nợ quá hạn.`);
  logEvent('INFO', 'MANUAL_REMIND_ALL', `Manual Overdue Trigger - sent ${count}`, Session.getActiveUser().getEmail());
}

function getActiveBillId() {
  const sheet = SpreadsheetApp.getActiveSheet();
  if(sheet.getName() !== CONFIG.SHEET.BILL) {
    SpreadsheetApp.getUi().alert('Please select a cell in the Bill sheet.');
    return null;
  }
  const row = sheet.getActiveCell().getRow();
  if(row < 2) return null;
  return sheet.getRange(row, 1).getValue();
}

// ============================================
// CORE LOGIC (EMAILS, SYNC)
// ============================================

function sendEmailsForBill_(billId) {
  const debts = getDebtsForBill_(billId);
  const clubName = getConfigValue('CLUB_NAME', 'HBAC');
  const webAppUrl = getConfigValue('PUBLIC_APP_URL', CONFIG.DEFAULT_CONFIG.PUBLIC_APP_URL);

  debts.forEach(d => {
    if(d.paidStatus !== CONFIG.VALUES.PAID_STATUS_PAID && d.email) {
       try {
         MailApp.sendEmail({
          to: d.email,
          name: clubName + " Finance",
          subject: `[${clubName}] Thông báo chi phí mới #${billId}`,
          htmlBody: `
            <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #333; line-height: 1.6; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden;">
              <div style="background-color: #0ea5e9; padding: 20px; text-align: center;">
                <h2 style="color: white; margin: 0; font-size: 20px;">KHOẢN CHI MỚI</h2>
              </div>
              <div style="padding: 30px;">
                <p style="margin-top: 0;">Chào <strong>${d.name}</strong>,</p>
                <p><strong>${clubName}</strong> vừa ghi nhận một khoản chi mới có sự tham gia của bạn. Dưới đây là thông tin chi tiết:</p>
                
                <table style="width: 100%; border-collapse: collapse; margin: 25px 0; background-color: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0;">
                  <tr>
                    <td style="padding: 15px; border-bottom: 1px solid #e2e8f0; color: #64748b; font-size: 14px;">Mã khoản chi</td>
                    <td style="padding: 15px; border-bottom: 1px solid #e2e8f0; font-weight: bold; text-align: right;">#${billId}</td>
                  </tr>
                  <tr>
                    <td style="padding: 15px; border-bottom: 1px solid #e2e8f0; color: #64748b; font-size: 14px;">Nội dung</td>
                    <td style="padding: 15px; border-bottom: 1px solid #e2e8f0; font-weight: bold; text-align: right;">${d.description}</td>
                  </tr>
                  <tr>
                    <td style="padding: 15px; color: #64748b; font-size: 14px;">Số tiền</td>
                    <td style="padding: 15px; font-weight: bold; color: #0284c7; font-size: 18px; text-align: right;">${d.amount.toLocaleString()} đ</td>
                  </tr>
                </table>

              <div style="text-align: center; margin-bottom: 25px;">
                   <p style="font-size: 13px; color: #6b7280; margin-bottom: 10px;">Quét mã VietQR để thanh toán:</p>
                   <img src="${d.qrUrl}" alt="VietQR Payment" style="width: 200px; height: auto; border: 1px solid #e5e7eb; border-radius: 8px; padding: 5px;" />
                  

                <div style="text-align: center;">
                  <a href="${webAppUrl}" style="background-color: #0284c7; color: white; padding: 12px 25px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">Xác nhận thanh toán</a>
                </div>
              </div>
              <div style="background-color: #f9fafb; padding: 15px; text-align: center; font-size: 12px; color: #9ca3af; border-top: 1px solid #e5e7eb;">
                <p style="margin: 0;">Email này được gửi tự động.</p>
                <p style="margin: 5px 0 0 0;">Vui lòng xác nhận thanh toán trên web.</p>
              </div>
            </div>
          `
        });
       } catch (e) {
         logEvent('ERROR', 'SEND_EMAIL', `Failed for ${d.email}: ${e.message}`, 'System');
       }
    }
  });
  logEvent('INFO', 'SEND_EMAIL', `Emails for Bill ${billId} processed`, 'System');
}


// Increment REMINDER_COUNT for the given (billId, memberId) pairs — used by the
// manual REMIND_UNPAID path so its count stays consistent with the auto-reminder.
function bumpReminderCounts_(billId, memberIds) {
  if (!memberIds || !memberIds.length) return;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const splitSheet = ss.getSheetByName(CONFIG.SHEET.SPLIT);
  if (!splitSheet) return;
  const data = splitSheet.getDataRange().getValues();
  const want = new Set(memberIds.map(String));
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(billId) && want.has(String(data[i][1]))) {
      const prev = Number(data[i][7]) || 0;
      splitSheet.getRange(i + 1, CONFIG.COLS.SPLIT.REMINDER_COUNT).setValue(prev + 1);
    }
  }
}

function sendRemindersForOverdueBills() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const splitSheet = ss.getSheetByName(CONFIG.SHEET.SPLIT);
  const billSheet = ss.getSheetByName(CONFIG.SHEET.BILL);
  if (!splitSheet || !billSheet) {
    logEvent('INFO', 'REMINDER_RUN', 'Skipped: missing Bill/SplitDetail sheet.', 'System');
    return 0;
  }

  const splitData = splitSheet.getDataRange().getValues();
  const billData = billSheet.getDataRange().getValues();
  const clubName = getConfigValue('CLUB_NAME', 'HBAC');
  const webAppUrl = getConfigValue('PUBLIC_APP_URL', CONFIG.DEFAULT_CONFIG.PUBLIC_APP_URL);
  const threshold = Number(getConfigValue('REMINDER_DAYS_THRESHOLD', CONFIG.DEFAULT_CONFIG.REMINDER_DAYS_THRESHOLD));
  const maxR = Number(getConfigValue('MAX_REMINDERS', CONFIG.DEFAULT_CONFIG.MAX_REMINDERS));
  const now = new Date();
  const members = getAllMembers();

  const billsMap = new Map();
  billData.slice(1).forEach(r => billsMap.set(String(r[0]), { desc: r[1], date: new Date(r[5]) }));

  let count = 0;
  for (let i = 1; i < splitData.length; i++) {
    if (splitData[i][5] === CONFIG.VALUES.PAID_STATUS_PAID) continue;

    const billInfo = billsMap.get(String(splitData[i][0]));
    if (!billInfo || isNaN(billInfo.date.getTime())) continue;

    const daysDiff = Math.floor((now - billInfo.date) / (1000 * 60 * 60 * 24));
    if (daysDiff <= threshold) continue;

    // Respect the configured reminder cap (0 = unlimited). Read the count BEFORE sending.
    const prevCount = Number(splitData[i][7]) || 0;
    if (maxR > 0 && prevCount >= maxR) continue;

    const member = members.find(m => m.memberId === String(splitData[i][1]));
    if (!member || !member.email) continue;

    try {
      sendReminderEmail_({
        name: member.fullName,
        email: member.email,
        description: billInfo.desc,
        amount: Number(splitData[i][2]),
        qrUrl: splitData[i][3]
      }, splitData[i][0], clubName, webAppUrl);

      splitSheet.getRange(i + 1, CONFIG.COLS.SPLIT.REMINDER_COUNT).setValue(prevCount + 1);
      count++;
    } catch (e) {
      logEvent('ERROR', 'REMINDER_RUN', `Failed for ${member.email}: ${e.message}`, 'System');
    }
  }

  logEvent('INFO', 'REMINDER_RUN', `Auto-reminder executed. Sent ${count} reminder(s) for overdue bills.`, 'System');
  return count;
}

// Shared reminder-email template (used by both the manual "REMIND_UNPAID" action and the auto-reminder)
function sendReminderEmail_(d, billId, clubName, webAppUrl) {
  MailApp.sendEmail({
    to: d.email,
    name: clubName + " Finance",
    subject: `[NHẮC NHỞ] Thông báo quá hạn #${billId} - ${clubName}`,
    htmlBody: `
      <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #333; line-height: 1.6; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden;">
        <div style="background-color: #ef4444; padding: 20px; text-align: center;">
          <h2 style="color: white; margin: 0; font-size: 20px;">THÔNG BÁO NHẮC NỢ</h2>
        </div>
        <div style="padding: 30px;">
          <p style="margin-top: 0;">Chào <strong>${d.name}</strong>,</p>
          <p>Đây là thông báo nhắc nhở về khoản chi phí chưa được thanh toán tại <strong>${clubName}</strong>. Vui lòng kiểm tra và thanh toán sớm để tránh ảnh hưởng đến quỹ chung.</p>
          <table style="width: 100%; border-collapse: collapse; margin: 25px 0; background-color: #fff1f2; border-radius: 8px; border: 1px solid #fecdd3;">
            <tr>
              <td style="padding: 15px; border-bottom: 1px solid #fecdd3; color: #881337; font-size: 14px;">Mã khoản chi</td>
              <td style="padding: 15px; border-bottom: 1px solid #fecdd3; font-weight: bold; text-align: right;">#${billId}</td>
            </tr>
            <tr>
              <td style="padding: 15px; border-bottom: 1px solid #fecdd3; color: #881337; font-size: 14px;">Nội dung</td>
              <td style="padding: 15px; border-bottom: 1px solid #fecdd3; font-weight: bold; text-align: right;">${d.description}</td>
            </tr>
            <tr>
              <td style="padding: 15px; color: #881337; font-size: 14px;">Số tiền cần thanh toán</td>
              <td style="padding: 15px; font-weight: bold; color: #e11d48; font-size: 18px; text-align: right;">${Number(d.amount).toLocaleString()} đ</td>
            </tr>
          </table>
          <div style="text-align: center; margin-bottom: 25px;">
            <p style="font-size: 13px; color: #6b7280; margin-bottom: 10px;">Quét mã VietQR để thanh toán nhanh:</p>
            <img src="${d.qrUrl}" alt="VietQR Payment" style="width: 200px; height: auto; border: 1px solid #e5e7eb; border-radius: 8px; padding: 5px;" />
          </div>
          <div style="text-align: center;">
            <a href="${webAppUrl}" style="background-color: #ef4444; color: white; padding: 12px 25px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">Truy cập web để xác nhận</a>
          </div>
        </div>
        <div style="background-color: #f9fafb; padding: 15px; text-align: center; font-size: 12px; color: #9ca3af; border-top: 1px solid #e5e7eb;">
          <p style="margin: 0;">Email này được gửi tự động.</p>
          <p style="margin: 5px 0 0 0;">Vui lòng xác nhận thanh toán trên web nếu chưa xác nhận.</p>
        </div>
      </div>
    `
  });
}

function syncBillStatusIfDone_(billId) {
   // Check if all splits for this bill are PAID
   const ss = SpreadsheetApp.getActiveSpreadsheet();
   const splitSheet = ss.getSheetByName(CONFIG.SHEET.SPLIT);
   const billSheet = ss.getSheetByName(CONFIG.SHEET.BILL);
   
   const splits = splitSheet.getDataRange().getValues();
   let allPaid = true;
   let hasSplits = false;
   
   for(let i=1; i<splits.length; i++) {
     if(String(splits[i][0]) === String(billId)) {
       hasSplits = true;
       if(splits[i][5] !== CONFIG.VALUES.PAID_STATUS_PAID) {
         allPaid = false;
         break;
       }
     }
   }
   
   if(hasSplits && allPaid) {
     const bills = billSheet.getDataRange().getValues();
     for(let j=1; j<bills.length; j++) {
       if(String(bills[j][0]) === String(billId)) {
         billSheet.getRange(j+1, CONFIG.COLS.BILL.STATUS).setValue(CONFIG.VALUES.BILL_STATUS_DONE);
         break;
       }
     }
   }
}

function getDebtsForBill_(billId) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const splitSheet = ss.getSheetByName(CONFIG.SHEET.SPLIT);
  const billSheet = ss.getSheetByName(CONFIG.SHEET.BILL);
  if (!splitSheet || !billSheet) return [];

  const sData = splitSheet.getDataRange().getValues();
  const bData = billSheet.getDataRange().getValues();

  const bill = bData.find(r => String(r[0]) === String(billId));
  if(!bill) return [];

  const results = [];
  const memberMap = getMemberMap_();

  for(let i=1; i<sData.length; i++) {
    if(String(sData[i][0]) === String(billId)) {
      const m = memberMap.get(String(sData[i][1]));
      if(m) {
        results.push({
          memberId: String(sData[i][1]),
          name: m.fullName, email: m.email,
          amount: sData[i][2], qrUrl: sData[i][3],
          transferContent: sData[i][4], paidStatus: sData[i][5],
          description: bill[1]
        });
      }
    }
  }
  return results;
}

// ============================================
// TRIGGERS
// ============================================

function setupDailyReminderTrigger() {
  removeDailyReminderTrigger();
  ScriptApp.newTrigger('sendRemindersForOverdueBills')
    .timeBased().everyDays(1).atHour(Number(getConfigValue('AUTO_REMINDER_TIME', 9))).create();
}

function removeDailyReminderTrigger() {
  const triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(t => {
    if(t.getHandlerFunction() === 'sendRemindersForOverdueBills') ScriptApp.deleteTrigger(t);
  });
}

// ============================================
// API ENTRY POINT FOR EXTERNAL HOSTING
// ============================================
function doPost(e) {
  try {
    var postData = JSON.parse(e.postData.contents);
    var action = postData.action;
    var args = postData.args || [];
    var result;
    
    switch (action) {
      case 'getData':
        result = getData();
        break;
      case 'getMemberDebts':
        result = getMemberDebts(args[0]);
        break;
      case 'verifyAdminPassword':
        result = verifyAdminPassword(args[0]);
        break;
      case 'createBillFromFormImproved':
        result = createBillFromFormImproved(args[0]);
        break;
      case 'getDashboardData':
        result = getDashboardData();
        break;
      case 'confirmPayment':
        result = confirmPayment(args[0], args[1]);
        break;
      case 'updateSettings':
        result = updateSettings(args[0], args[1]);
        break;
      case 'getLogs':
        result = getLogs(args[0], args[1]);
        break;
      case 'testEmail':
        result = testEmail(args[0]);
        break;
      case 'toggleReminderTrigger':
        result = toggleReminderTrigger(args[0], args[1]);
        break;
      case 'getUnpaidDebtSummary':
        result = getUnpaidDebtSummary();
        break;
      case 'triggerBillAction':
        result = triggerBillAction(args[0], args[1], args[2]);
        break;
      default:
        throw new Error('Hành động không hợp lệ: ' + action);
    }
    
    return ContentService.createTextOutput(JSON.stringify({ success: true, data: result }))
      .setMimeType(ContentService.MimeType.JSON);
      
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ success: false, error: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

