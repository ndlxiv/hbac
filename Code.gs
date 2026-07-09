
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
    CONFIG: 'SystemConfig',
    REJECTION: 'RejectionHistory'
  },
  COLS: {
    BILL: { ID: 1, DESCRIPTION: 2, TOTAL: 3, PAID_BY_MEMBER_ID: 4, SPLIT_TYPE: 5, DATE: 6, STATUS: 7, REMINDER_SENT: 8, CREATED_BY: 9 },
    SPLIT: { BILL_ID: 1, MEMBER_ID: 2, AMOUNT: 3, QR_URL: 4, TRANSFER_CONTENT: 5, PAID_STATUS: 6, PAID_DATE: 7, REMINDER_COUNT: 8 },
    DATA: { MEMBER_ID: 1, FULLNAME: 2, EMAIL: 3, BANK_CODE: 4, BANK_NUMBER: 5, BANK_OWNER: 6, ROLE: 7, PASSWORD_HASH: 8, STATUS: 9 },
    BANK: { BANK_CODE: 1, BANK_NAME: 2, VIETQR_ID: 3 }
  },
  VALUES: {
    SPLIT_TYPE_EQUAL: 1,
    SPLIT_TYPE_CUSTOM: 2,
    BILL_STATUS_OPEN: 'OPEN',
    BILL_STATUS_DONE: 'DONE',
    BILL_STATUS_PENDING: 'PENDING_APPROVAL', // member-created bill awaiting admin approval
    BILL_STATUS_REJECTED: 'REJECTED',        // admin rejected a member-created bill
    PAID_STATUS_PAID: 'PAID',
    PAID_STATUS_UNPAID: 'UNPAID',
    PAID_STATUS_PENDING: 'PENDING',          // member confirmed transfer, awaiting bill-owner approval
    ROLE_ADMIN: 'admin',
    ROLE_MEMBER: 'member',
    STATUS_ACTIVE: 'active',
    STATUS_INACTIVE: 'inactive'
  },
  DEFAULT_CONFIG: {
    CLUB_NAME: 'HBAC',
    REMINDER_DAYS_THRESHOLD: 2,
    INCLUDE_PAYER_IN_SPLIT: true,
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

// Auth tuning constants — kept in code (NOT SystemConfig) so they never appear in
// the client-visible config list returned by getSettings().
const AUTH = {
  PBKDF_ITERATIONS: 4000,            // salted SHA-256 stretching (see hashPassword_). Utilities.computeDigest
                                     // chậm trên Apps Script (50k vòng ~ hàng chục giây), nên đây là điểm
                                     // cân bằng tốc độ. Số vòng được nhúng vào hash: hash cũ (1000 vòng) vẫn
                                     // verify được, và maybeRehashPassword_ tự nâng cấp khi đăng nhập thành công.
                                     // Có thể tăng dần trong ngân sách ~1-2s/lần đăng nhập.
  TOKEN_TTL_MS: 8 * 60 * 60 * 1000,  // session token lifetime: 8h (rút từ 12h; đã có thu hồi qua tokenVersion)
  OTP_TTL_SEC: 600,                  // email code valid for 10 minutes
  OTP_RESEND_COOLDOWN_SEC: 60,       // min seconds between code requests per email
  OTP_MAX_ATTEMPTS: 5,               // wrong-code tries before the code is burned
  MIN_PASSWORD_LEN: 8,               // đặt/đổi mật khẩu tối thiểu 8 ký tự (nâng từ 6)
  LOGIN_MAX_FAILS: 5,                // số lần đăng nhập sai/email trước khi khóa tạm
  LOGIN_LOCKOUT_SEC: 900,            // khóa đăng nhập 15 phút sau khi vượt ngưỡng
  // Global OTP issuance cap (chống email-bomb / cạn quota MailApp) — xem requestPasswordCode.
  OTP_GLOBAL_MAX_PER_HOUR: 60
};

// Canonical headers per data sheet — single source of truth for setupEverything()
// and the lazy header init in createBillFromFormImproved.
const SHEET_HEADERS = {
  Bill: ['ID', 'Description', 'Total', 'PaidBy', 'SplitType', 'Date', 'Status', 'Reminded', 'CreatedBy'],
  SplitDetail: ['BillID', 'MemberID', 'Amount', 'QR', 'Content', 'Status', 'PaidDate', 'ReminderCount'],
  Data: ['MemberID', 'FullName', 'Email', 'BankCode', 'BankNumber', 'BankOwner', 'Role', 'PasswordHash', 'Status'],
  Bank: ['BankCode', 'BankName', 'VietQRID'],
  SystemConfig: ['Key', 'Value', 'Description', 'LastUpdate'],
  SystemLog: ['Timestamp', 'Level', 'Action', 'Details', 'User'],
  RejectionHistory: ['Timestamp', 'BillID', 'Description', 'Total', 'CreatedBy', 'Members', 'Reason', 'RejectedBy']
};

// Fallback bank list (NAPAS/VietQR BIN + short name) used only when the live VietQR
// API can't be reached during setup. The full list is fetched from api.vietqr.io.
const DEFAULT_BANKS = [
  { bin: '970415', name: 'VietinBank' }, { bin: '970436', name: 'Vietcombank' },
  { bin: '970418', name: 'BIDV' }, { bin: '970405', name: 'Agribank' },
  { bin: '970448', name: 'OCB' }, { bin: '970422', name: 'MB Bank' },
  { bin: '970407', name: 'Techcombank' }, { bin: '970416', name: 'ACB' },
  { bin: '970432', name: 'VPBank' }, { bin: '970423', name: 'TPBank' },
  { bin: '970403', name: 'Sacombank' }, { bin: '970437', name: 'HDBank' },
  { bin: '970454', name: 'Viet Capital Bank' }, { bin: '970429', name: 'SCB' },
  { bin: '970441', name: 'VIB' }, { bin: '970443', name: 'SHB' },
  { bin: '970431', name: 'Eximbank' }, { bin: '970426', name: 'MSB' },
  { bin: '970409', name: 'BacA Bank' }, { bin: '970412', name: 'PVcomBank' },
  { bin: '970419', name: 'NCB' }, { bin: '970424', name: 'Shinhan Bank' },
  { bin: '970425', name: 'ABBANK' }, { bin: '970427', name: 'VietABank' },
  { bin: '970428', name: 'Nam A Bank' }, { bin: '970430', name: 'PGBank' },
  { bin: '970433', name: 'VietBank' }, { bin: '970438', name: 'Bao Viet Bank' },
  { bin: '970440', name: 'SeABank' }, { bin: '970449', name: 'LPBank' },
  { bin: '970452', name: 'KienLongBank' }, { bin: '970400', name: 'SaigonBank' }
];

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
    .addItem('🔧 Khởi tạo / Kiểm tra hệ thống', 'menuSetupEverything')
    .addToUi();
}

// One button to create/verify the whole database. Idempotent: only creates what's
// missing, never overwrites existing data or custom headers. Bật/tắt nhắc nợ tự động
// nay nằm trong tab Cài đặt của web app.
function setupEverything() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const created = [];
  const existed = [];

  // 1) Create any missing sheet with canonical headers (header-only; no data rows).
  Object.keys(SHEET_HEADERS).forEach(name => {
    let sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
      sheet.appendRow(SHEET_HEADERS[name]);
      created.push(name);
    } else {
      existed.push(name);
    }
  });

  // 2) Seed config defaults + ensure log sheet, then run column migrations.
  initializeConfigSheet();
  removeLegacyAdminPassword_(); // dọn mật khẩu admin plaintext cũ (nếu còn) khỏi SystemConfig
  initializeLogSheet();
  ensureDataSchema_();
  ensureBillSchema_();

  // 3) Seed the Bank sheet with the full VietQR-supported bank list (only if empty).
  const bankSeed = seedBanksIfEmpty_();

  // 3b) One-time sync of the reminder flag from the real trigger state (so getSettings()
  //     can read a config flag instead of the slow ScriptApp.getProjectTriggers()).
  if (!_cache.config || _cache.config['AUTO_REMINDER_ENABLED'] === undefined) {
    const exists = ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'sendRemindersForOverdueBills');
    setConfigValue_('AUTO_REMINDER_ENABLED', exists ? 'true' : 'false');
  }
  if (!_cache.config || _cache.config['ADMIN_REPORT_ENABLED'] === undefined) {
    const reportExists = ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'sendPendingApprovalDigest');
    setConfigValue_('ADMIN_REPORT_ENABLED', reportExists ? 'true' : 'false');
  }

  // 4) Completeness check ("kiểm tra đủ").
  const warnings = [];
  const bank = ss.getSheetByName(CONFIG.SHEET.BANK);
  if (!bank || bank.getLastRow() < 2) warnings.push('• Sheet "Bank" chưa có dữ liệu → QR sẽ không tạo được.');
  const data = ss.getSheetByName(CONFIG.SHEET.DATA);
  if (!data || data.getLastRow() < 2) warnings.push('• Sheet "Data" chưa có thành viên nào.');
  else {
    const roles = data.getRange(2, CONFIG.COLS.DATA.ROLE, data.getLastRow() - 1, 1).getValues();
    if (!roles.some(r => String(r[0]).trim().toLowerCase() === CONFIG.VALUES.ROLE_ADMIN)) {
      warnings.push('• Chưa có ai Role=admin → đặt "admin" cho 1 thành viên rồi dùng "Quên mật khẩu" để vào.');
    }
  }
  return { created, existed, warnings, bankSeed };
}

// Seed the Bank sheet with all VietQR-supported banks (BANK_CODE=BIN, NAME, VIETQR_ID=BIN).
// Only runs when the sheet is empty so it never clobbers a customized list. Tries the
// official VietQR API first, then falls back to a built-in list if the network call fails.
function seedBanksIfEmpty_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG.SHEET.BANK);
  if (!sheet) return { seeded: 0, source: 'no-sheet' };
  if (sheet.getLastRow() >= 2) return { seeded: 0, source: 'already-has-data' };

  let banks = fetchVietQRBanks_();
  let source = 'vietqr-api';
  if (!banks || !banks.length) { banks = DEFAULT_BANKS.slice(); source = 'fallback'; }
  if (!banks.length) return { seeded: 0, source: 'empty' };

  const rows = banks.map(b => [b.bin, b.name, b.bin]); // BANK_CODE, BANK_NAME, VIETQR_ID
  sheet.getRange(2, 1, rows.length, 3).setValues(rows);
  logEvent('INFO', 'SEED_BANKS', `${rows.length} banks (${source})`, 'System');
  return { seeded: rows.length, source: source };
}

// Fetch the live bank list from VietQR (public, no auth). Returns [{bin,name}] or null.
function fetchVietQRBanks_() {
  try {
    const resp = UrlFetchApp.fetch('https://api.vietqr.io/v2/banks', { muteHttpExceptions: true });
    if (resp.getResponseCode() !== 200) return null;
    const json = JSON.parse(resp.getContentText());
    if (!json || !Array.isArray(json.data)) return null;
    return json.data
      .filter(b => b && b.bin)
      .map(b => ({ bin: String(b.bin), name: String(b.shortName || b.name || b.code || b.bin) }));
  } catch (e) {
    logEvent('ERROR', 'SEED_BANKS', 'VietQR fetch failed: ' + e.message, 'System');
    return null;
  }
}

function menuSetupEverything() {
  const r = setupEverything();
  const lines = [
    'Khởi tạo / kiểm tra hoàn tất.',
    '',
    'Sheet đã tạo mới: ' + (r.created.length ? r.created.join(', ') : '(không có)'),
    'Sheet đã có sẵn: ' + (r.existed.length ? r.existed.join(', ') : '(không có)'),
    'Đã kiểm tra cột Role/PasswordHash (Data) & CreatedBy (Bill), seed SystemConfig + SystemLog.',
    r.bankSeed && r.bankSeed.seeded
      ? `Đã nạp ${r.bankSeed.seeded} ngân hàng vào sheet Bank (${r.bankSeed.source === 'vietqr-api' ? 'từ VietQR' : 'danh sách dự phòng'}).`
      : 'Sheet Bank đã có dữ liệu — giữ nguyên.'
  ];
  if (r.warnings.length) lines.push('', '⚠️ Cần lưu ý:', r.warnings.join('\n'));
  SpreadsheetApp.getUi().alert(lines.join('\n'));
}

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
       let quota = MailApp.getRemainingDailyQuota();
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

// ============================================
// HELPERS & INTERNAL
// ============================================

// Per-execution cache. Each doPost / trigger / menu run is a FRESH script execution,
// so this object resets every request — memoizing whole-sheet reads here is safe and
// removes the dominant redundant-read latency. Writers MUST invalidateCache_ after a
// write so the same request never reads stale data (see updateMyBank / setMemberRole /
// updateSettings).
var _cache = {};
function invalidateCache_(key) { if (key) { delete _cache[key]; } else { _cache = {}; } }

function getAllMembers() {
  if (_cache.members) return _cache.members;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG.SHEET.DATA);
  if (!sheet || sheet.getLastRow() < 2) { _cache.members = []; return _cache.members; }
  const lastRow = sheet.getLastRow();
  // Read cols 1..7 (incl Role) and, SEPARATELY, the Status column — NEVER read col 8 (PASSWORD_HASH).
  const base = sheet.getRange(2, 1, lastRow - 1, Math.min(7, sheet.getLastColumn())).getValues();
  const hasStatus = sheet.getLastColumn() >= CONFIG.COLS.DATA.STATUS;
  const statusCol = hasStatus ? sheet.getRange(2, CONFIG.COLS.DATA.STATUS, lastRow - 1, 1).getValues() : null;
  _cache.members = base
    .map((r, i) => ({ r: r, status: statusCol ? statusCol[i][0] : '' }))
    .filter(x => x.r[0])
    .map(x => ({
      memberId: String(x.r[0]), fullName: String(x.r[1]), email: String(x.r[2]),
      bankCode: String(x.r[3]), bankNumber: String(x.r[4]), bankOwner: String(x.r[5]),
      role: normalizeRole_(x.r[6]),
      active: isActiveStatus_(x.status)
    }));
  return _cache.members;
}

function getMemberById(id) {
  return getAllMembers().find(m => m.memberId === String(id));
}

// Monotonic, never-reused member id. The persisted SystemConfig counter (NEXT_MEMBER_ID) is what
// guarantees ids advance and are never reused across calls. The in-lock `existing` set is only a
// safety net: it skips an id if a stale/seeded counter would otherwise collide with a live row.
// Caller MUST hold the script lock so the read-bump-write of the counter stays atomic.
function nextMemberId_() {
  const existing = new Set(getAllMembers().map(m => String(m.memberId)));
  let next = Number(getConfigValue('NEXT_MEMBER_ID', 0));
  if (!next || next < 1) {
    let max = 0;
    existing.forEach(id => { const n = Number(id); if (!isNaN(n) && n > max) max = n; });
    next = max + 1;
  }
  while (existing.has(String(next))) next++;            // never hand out an id already in use
  setConfigValue_('NEXT_MEMBER_ID', String(next + 1));
  return String(next);
}

function isValidEmail_(s) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || '').trim()); }

// Throws if email is malformed or already used by another member (case-insensitive).
// Pass exceptMemberId to allow a member to keep their own email on update.
function assertEmailUsable_(email, exceptMemberId) {
  if (!isValidEmail_(email)) throw new Error('Email không hợp lệ.');
  const norm = normalizeEmail_(email);
  const except = String(exceptMemberId == null ? '' : exceptMemberId);
  if (getAllMembers().some(m => String(m.memberId) !== except && normalizeEmail_(m.email) === norm))
    throw new Error('Email đã được dùng bởi thành viên khác.');
}

function getSettings() {
  const sheet = initializeConfigSheet();
  const data = sheet.getDataRange().getValues().slice(1);
  // SECURITY: ALLOWLIST — chỉ trả các khóa vận hành client-safe (DEFAULT_CONFIG). Secret/bộ đếm
  // (ADMIN_PASSWORD, NEXT_MEMBER_ID, ...) và MỌI khóa mới đều riêng tư mặc định, không rò rỉ.
  const SAFE_KEYS = Object.keys(CONFIG.DEFAULT_CONFIG);
  const configs = data
    .map(r => ({ key: r[0], value: r[1] }))
    .filter(c => SAFE_KEYS.indexOf(c.key) !== -1);

  // Reminder state is read from a SystemConfig flag (kept in sync by toggleReminderTrigger),
  // NOT ScriptApp.getProjectTriggers() — that call was slow and ran on every page load.
  const hasReminder = String(getConfigValue('AUTO_REMINDER_ENABLED', 'false')) === 'true';
  const hasReport = String(getConfigValue('ADMIN_REPORT_ENABLED', 'false')) === 'true';

  return { configs, triggers: { autoReminder: hasReminder, adminReport: hasReport } };
}

// One-time cleanup: xóa hẳn dòng ADMIN_PASSWORD (mật khẩu admin plaintext cũ) khỏi SystemConfig nếu
// còn. Auth admin hiện dùng token + role; không code path nào còn đọc khóa này. Idempotent.
function removeLegacyAdminPassword_() {
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET.CONFIG);
    if (!sheet || sheet.getLastRow() < 2) return;
    const keys = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
    for (let i = keys.length - 1; i >= 0; i--) {                 // xóa từ dưới lên để giữ index đúng
      if (String(keys[i][0]) === 'ADMIN_PASSWORD') sheet.deleteRow(i + 2);
    }
    invalidateCache_('config');
  } catch (e) { console.error('removeLegacyAdminPassword_ failed', e); }
}

function initializeConfigSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(CONFIG.SHEET.CONFIG);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.SHEET.CONFIG);
    sheet.appendRow(SHEET_HEADERS.SystemConfig);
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
    sheet.appendRow(SHEET_HEADERS.SystemLog);
  }
  return sheet;
}

// Neutralize spreadsheet formula injection: Sheets treats a cell whose text starts with
// = + - @ (or a leading tab/CR/LF) as a live formula. Prefix such user-supplied strings with a
// single apostrophe so they are stored/read as literal text. Non-strings pass through unchanged.
function sanitizeCell_(v) {
  if (typeof v !== 'string') return v;
  return /^[=+\-@\t\r\n]/.test(v) ? "'" + v : v;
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

    sheet.appendRow([new Date(), level, action, sanitizeCell_(details), sanitizeCell_(user)]);
  } catch(e) { console.error("Logging failed", e); }
}

// Append a rejected-bill record to the RejectionHistory sheet (created lazily). This is
// the durable history — the bill's split rows are deleted right after rejection.
function logRejection_(r) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(CONFIG.SHEET.REJECTION);
    if (!sheet) {
      sheet = ss.insertSheet(CONFIG.SHEET.REJECTION);
      sheet.appendRow(SHEET_HEADERS.RejectionHistory);
    }
    sheet.appendRow([new Date(), r.billId, sanitizeCell_(r.description), r.total,
      sanitizeCell_(r.createdByName), sanitizeCell_(r.members), sanitizeCell_(r.reason), sanitizeCell_(r.rejectedBy)]);
  } catch (e) { console.error('logRejection_ failed', e); }
}

function getConfigValue(key, def) {
  // Load the whole SystemConfig sheet ONCE per execution into a map, then read in-memory.
  if (!_cache.config) {
    const map = {};
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(CONFIG.SHEET.CONFIG);
    if (sheet) {
      const data = sheet.getDataRange().getValues();
      for (let i = 1; i < data.length; i++) map[data[i][0]] = data[i][1];
    }
    _cache.config = map;
  }
  const v = _cache.config[key];
  return (v === '' || v === null || v === undefined) ? def : v;
}

// ============================================
// AUTH: ROLES, SESSIONS, PASSWORDS, OTP LOGIN
// ============================================

// Idempotent migration: ensure the Data sheet has Role (col 7) and PasswordHash (col 8).
// Blank PasswordHash == "no password set yet" -> drives the first-time OTP flow.
function ensureDataSchema_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG.SHEET.DATA);
  if (!sheet) throw new Error('Không tìm thấy sheet "Data".');

  if (sheet.getMaxColumns() < CONFIG.COLS.DATA.STATUS) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), CONFIG.COLS.DATA.STATUS - sheet.getMaxColumns());
  }
  if (!sheet.getRange(1, CONFIG.COLS.DATA.ROLE).getValue()) sheet.getRange(1, CONFIG.COLS.DATA.ROLE).setValue('Role');
  if (!sheet.getRange(1, CONFIG.COLS.DATA.PASSWORD_HASH).getValue()) sheet.getRange(1, CONFIG.COLS.DATA.PASSWORD_HASH).setValue('PasswordHash');
  if (!sheet.getRange(1, CONFIG.COLS.DATA.STATUS).getValue()) sheet.getRange(1, CONFIG.COLS.DATA.STATUS).setValue('Status');

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return;
  // Default blank roles to 'member' AND blank Status to 'active', batched.
  const range = sheet.getRange(2, CONFIG.COLS.DATA.ROLE, lastRow - 1, CONFIG.COLS.DATA.STATUS - CONFIG.COLS.DATA.ROLE + 1);
  const vals = range.getValues(); // columns Role..Status
  let changed = false;
  for (let i = 0; i < vals.length; i++) {
    if (String(vals[i][0]).trim() === '') { vals[i][0] = CONFIG.VALUES.ROLE_MEMBER; changed = true; }            // Role
    const sIdx = CONFIG.COLS.DATA.STATUS - CONFIG.COLS.DATA.ROLE;
    if (String(vals[i][sIdx]).trim() === '') { vals[i][sIdx] = CONFIG.VALUES.STATUS_ACTIVE; changed = true; }      // Status
  }
  if (changed) range.setValues(vals);

  // Seed the never-reuse member-id counter if absent (= max numeric id + 1).
  if (String(getConfigValue('NEXT_MEMBER_ID', '')).trim() === '') {
    let max = 0;
    getAllMembers().forEach(m => { const n = Number(m.memberId); if (!isNaN(n) && n > max) max = n; });
    setConfigValue_('NEXT_MEMBER_ID', String(max + 1));
  }
}

// Idempotent migration: ensure the Bill sheet has CreatedBy (col 9) for member-created bills.
function ensureBillSchema_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG.SHEET.BILL);
  if (!sheet) return; // Bill sheet is created lazily on first bill
  if (sheet.getMaxColumns() < CONFIG.COLS.BILL.CREATED_BY) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), CONFIG.COLS.BILL.CREATED_BY - sheet.getMaxColumns());
  }
  if (sheet.getLastRow() >= 1 && !sheet.getRange(1, CONFIG.COLS.BILL.CREATED_BY).getValue()) {
    sheet.getRange(1, CONFIG.COLS.BILL.CREATED_BY).setValue('CreatedBy');
  }
}

function normalizeRole_(raw) {
  return String(raw).trim().toLowerCase() === CONFIG.VALUES.ROLE_ADMIN
    ? CONFIG.VALUES.ROLE_ADMIN : CONFIG.VALUES.ROLE_MEMBER;
}

// A member is active unless their Status cell explicitly says 'inactive' (blank/anything else = active).
function isActiveStatus_(raw) { return String(raw == null ? '' : raw).trim().toLowerCase() !== CONFIG.VALUES.STATUS_INACTIVE; }

function normalizeEmail_(email) {
  return String(email == null ? '' : email).trim().toLowerCase();
}

// --- Password hashing (Apps Script primitives only) -------------------------
// No bcrypt/scrypt in Apps Script. We use salted, iterated SHA-256.
// Stored format: "salt:iterations:base64hash" — the iteration count is embedded so the
// cost can be retuned later without breaking existing hashes, and so legacy 2-part
// hashes (the old 50k-iteration format) can be detected and routed to a reset.
// TRADEOFF: iterated SHA-256 is NOT a purpose-built KDF; acceptable here because hashes
// never leave the server (getAllMembers excludes col 8), the per-user salt defeats
// rainbow tables, and the email OTP is the reset path.
function digestLoop_(salt, plain, iterations) {
  const saltBytes = Utilities.newBlob(salt).getBytes();
  let h = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + String(plain));
  for (let i = 0; i < iterations; i++) {
    h = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h.concat(saltBytes));
  }
  return Utilities.base64Encode(h);
}

function hashPassword_(plain) {
  const salt = Utilities.getUuid();
  return salt + ':' + AUTH.PBKDF_ITERATIONS + ':' + digestLoop_(salt, plain, AUTH.PBKDF_ITERATIONS);
}

// Constant-time comparison for secret material (password hashes, HMAC signatures): compares the
// full length regardless of the first mismatch, avoiding the early-exit timing leak of === / !==.
function constantTimeEquals_(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= (a.charCodeAt(i) ^ b.charCodeAt(i));
  return diff === 0;
}

// True if a stored hash is missing or in the legacy (pre-retune) format → needs reset.
function hashNeedsReset_(stored) {
  return !stored || String(stored).split(':').length !== 3;
}

function verifyPassword_(plain, stored) {
  if (hashNeedsReset_(stored)) return false; // no password set, or legacy format → force reset
  const parts = String(stored).split(':');
  const salt = parts[0];
  const iterations = Number(parts[1]) || AUTH.PBKDF_ITERATIONS;
  const expected = parts[2];
  return constantTimeEquals_(digestLoop_(salt, plain, iterations), expected);
}

// After a successful login, transparently upgrade a password hashed with fewer iterations
// than the current cost to the current parameters. Best-effort: never let a rehash failure
// block the login. Safe because the stored iteration count is what verifyPassword_ reads,
// so old (1000-iter) hashes keep verifying until they are upgraded here.
function maybeRehashPassword_(member, plain) {
  try {
    if (!member || !member.rowIndex) return;
    const parts = String(member.passwordHash || '').split(':');
    if (parts.length !== 3) return;                      // legacy format handled upstream
    if ((Number(parts[1]) || 0) >= AUTH.PBKDF_ITERATIONS) return; // already at/above current cost
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET.DATA);
    if (sheet) sheet.getRange(member.rowIndex, CONFIG.COLS.DATA.PASSWORD_HASH).setValue(hashPassword_(plain));
  } catch (e) { /* best-effort upgrade */ }
}

// --- Direct (uncached) read of a member's auth row, incl. the password hash -----
// Only auth functions may call this; never expose the hash to the client.
function getMemberAuthByEmail_(email) {
  const norm = normalizeEmail_(email);
  if (!norm) return null;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG.SHEET.DATA);
  if (!sheet || sheet.getLastRow() < 2) return null;
  const width = Math.min(CONFIG.COLS.DATA.STATUS, sheet.getLastColumn());
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, width).getValues();
  for (let i = 0; i < rows.length; i++) {
    if (normalizeEmail_(rows[i][2]) === norm && rows[i][0]) {
      return {
        rowIndex: i + 2,
        memberId: String(rows[i][0]),
        fullName: String(rows[i][1]),
        email: String(rows[i][2]),
        role: normalizeRole_(rows[i][6]),
        active: width >= CONFIG.COLS.DATA.STATUS ? isActiveStatus_(rows[i][CONFIG.COLS.DATA.STATUS - 1]) : true,
        passwordHash: width >= CONFIG.COLS.DATA.PASSWORD_HASH ? String(rows[i][7] || '') : ''
      };
    }
  }
  return null;
}

// --- Stateless HMAC session tokens -----------------------------------------
function getAuthSecret_() {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty('AUTH_SECRET');
  if (secret) return secret;
  // Lần tạo secret đầu tiên: khóa + double-check để hai request đồng thời không sinh 2 secret khác
  // nhau (một nhóm token sẽ hỏng nếu last-writer-wins).
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    secret = props.getProperty('AUTH_SECRET');
    if (!secret) {
      secret = Utilities.getUuid() + Utilities.getUuid();
      props.setProperty('AUTH_SECRET', secret);
    }
  } finally {
    lock.releaseLock();
  }
  return secret;
}

function b64url_(bytesOrStr) {
  const b64 = (typeof bytesOrStr === 'string')
    ? Utilities.base64Encode(bytesOrStr)
    : Utilities.base64Encode(bytesOrStr);
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// Per-member token version (revocation counter). Stored in ScriptProperties (not the sheet, so
// no schema change). Bumping it invalidates every outstanding token for that member immediately.
function getTokenVersion_(memberId) {
  const v = PropertiesService.getScriptProperties().getProperty('tv_' + memberId);
  return v ? Number(v) : 0;
}
function bumpTokenVersion_(memberId) {
  const props = PropertiesService.getScriptProperties();
  const cur = Number(props.getProperty('tv_' + memberId) || 0);
  props.setProperty('tv_' + memberId, String(cur + 1));
}

function signToken_(memberId, role) {
  const expiry = Date.now() + AUTH.TOKEN_TTL_MS;
  const tv = getTokenVersion_(memberId);
  const payload = memberId + '|' + role + '|' + expiry + '|' + tv;
  const payloadB64 = b64url_(payload);
  const sig = b64url_(Utilities.computeHmacSha256Signature(payloadB64, getAuthSecret_()));
  return payloadB64 + '.' + sig;
}

// Returns {memberId, role} with the LIVE role from the sheet — never the role baked into the
// token — or throws with an AUTH_* prefix the frontend detects. Also enforces live account state:
// a demoted/deactivated member or a bumped token version is rejected immediately (no 12h window).
function verifyToken_(token) {
  if (!token || String(token).indexOf('.') < 0) throw new Error('AUTH_INVALID: token');
  const parts = String(token).split('.');
  const payloadB64 = parts[0];
  const sig = parts[1];
  const expectedSig = b64url_(Utilities.computeHmacSha256Signature(payloadB64, getAuthSecret_()));
  if (!constantTimeEquals_(sig, expectedSig)) throw new Error('AUTH_INVALID: signature');
  // decode payload (base64url -> string)
  const b64 = payloadB64.replace(/-/g, '+').replace(/_/g, '/');
  const payload = Utilities.newBlob(Utilities.base64Decode(b64)).getDataAsString();
  const seg = payload.split('|');
  const memberId = seg[0], expiry = Number(seg[2]), tokenVer = Number(seg[3] || 0);
  if (!expiry || Date.now() > expiry) throw new Error('AUTH_EXPIRED: token');
  // Revocation: token version must match the current per-member counter.
  if (tokenVer !== getTokenVersion_(memberId)) throw new Error('AUTH_EXPIRED: token revoked');
  // Live state: member must still exist and be active, and we return the CURRENT role.
  const member = getMemberById(memberId);
  if (!member) throw new Error('AUTH_INVALID: member not found');
  if (member.active === false) throw new Error('AUTH_EXPIRED: account inactive');
  return { memberId: memberId, role: member.role };
}

function requireSession_(token) {
  return verifyToken_(token);
}

function requireAdminToken_(token) {
  const s = verifyToken_(token); // s.role is the LIVE role
  if (s.role !== CONFIG.VALUES.ROLE_ADMIN) throw new Error('AUTH_FORBIDDEN: admin required');
  return s;
}

// Client-safe profile (never includes the password hash).
function getProfileFor_(memberId) {
  const m = getMemberById(memberId);
  if (!m) throw new Error('AUTH_INVALID: member not found');
  return {
    memberId: m.memberId, fullName: m.fullName, email: m.email,
    bankCode: m.bankCode, bankNumber: m.bankNumber, bankOwner: m.bankOwner,
    role: m.role || CONFIG.VALUES.ROLE_MEMBER
  };
}

// --- OTP (email code) flow via CacheService --------------------------------

// 6-digit code from a CRYPTOGRAPHICALLY SECURE source (Utilities.getUuid() = v4 UUID backed by a
// secure RNG), not Math.random() (non-CSPRNG). Modulo bias over 2^32 vs 1e6 is negligible.
function secureOtpCode_() {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid());
  let n = 0;
  for (let i = 0; i < 4; i++) n = (n * 256 + (bytes[i] & 0xff)) >>> 0;
  return ('000000' + (n % 1000000)).slice(-6);
}

// Global OTP issuance cap per rolling hour (chống email-bomb across members / cạn quota MailApp).
// Chỉ tăng khi thực sự phát mã. Trả false khi vượt ngưỡng.
function otpGlobalAllow_() {
  const cache = CacheService.getScriptCache();
  const key = 'otp_global_' + Math.floor(Date.now() / 3600000);
  const n = Number(cache.get(key) || 0);
  if (n >= AUTH.OTP_GLOBAL_MAX_PER_HOUR) return false;
  cache.put(key, String(n + 1), 3600);
  return true;
}

function requestPasswordCode(email) {
  const norm = normalizeEmail_(email);
  const cache = CacheService.getScriptCache();
  // Phản hồi ĐỒNG NHẤT {success:true} bất kể email tồn tại/khóa/đang cooldown (anti-enumeration):
  // không case nào lộ ra qua lỗi khác biệt, và không gửi mail ở các case đó.
  const member = norm ? getMemberAuthByEmail_(norm) : null;
  if (!member || member.active === false) {
    logEvent('INFO', 'OTP_REQUEST_UNKNOWN', isValidEmail_(norm) ? norm : '(invalid email)', 'System');
    return { success: true };
  }
  if (cache.get('otp_cooldown_' + norm)) return { success: true }; // cooldown → im lặng

  // Chống email-bomb & bảo vệ quota mail nghiệp vụ: quá ngưỡng tổng/giờ hoặc gần cạn quota thì
  // im lặng không gửi (vẫn trả success để không tạo oracle).
  if (!otpGlobalAllow_() || MailApp.getRemainingDailyQuota() < 5) {
    logEvent('WARN', 'OTP_RATE_LIMITED', norm, 'System');
    return { success: true };
  }

  const code = secureOtpCode_();
  cache.put('otp_' + norm, JSON.stringify({ code: code, attempts: 0 }), AUTH.OTP_TTL_SEC);
  cache.put('otp_cooldown_' + norm, '1', AUTH.OTP_RESEND_COOLDOWN_SEC);

  const clubName = getConfigValue('CLUB_NAME', 'HBAC');
  try {
    MailApp.sendEmail({
      to: member.email,
      name: clubName + ' Finance',
      subject: `[${clubName}] Mã đăng nhập của bạn`,
      htmlBody: `
        <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #333; line-height: 1.6; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden;">
          <div style="background-color: #0ea5e9; padding: 20px; text-align: center;">
            <h2 style="color: white; margin: 0; font-size: 20px;">MÃ ĐĂNG NHẬP</h2>
          </div>
          <div style="padding: 30px; text-align: center;">
            <p style="margin-top: 0;">Chào <strong>${escapeHtml_(member.fullName)}</strong>,</p>
            <p>Dùng mã sau để đặt mật khẩu / đăng nhập vào <strong>${clubName} Finance</strong>:</p>
            <div style="font-size: 34px; font-weight: bold; letter-spacing: 8px; color: #0284c7; margin: 24px 0;">${code}</div>
            <p style="font-size: 13px; color: #6b7280;">Mã có hiệu lực trong 10 phút. Nếu bạn không yêu cầu, hãy bỏ qua email này.</p>
          </div>
          <div style="background-color: #f9fafb; padding: 15px; text-align: center; font-size: 12px; color: #9ca3af; border-top: 1px solid #e5e7eb;">
            <p style="margin: 0;">Email này được gửi tự động.</p>
          </div>
        </div>`
    });
  } catch (e) {
    logEvent('ERROR', 'OTP_SEND_FAIL', `${norm}: ${e.message}`, 'System');
    throw new Error('Không gửi được email mã. Vui lòng thử lại sau.');
  }
  logEvent('INFO', 'OTP_REQUEST', member.memberId, 'System'); // memberId thay email; never log the code
  return { success: true };
}

function setPasswordWithCode(email, code, newPassword) {
  const norm = normalizeEmail_(email);
  const cache = CacheService.getScriptCache();
  const raw = cache.get('otp_' + norm);
  if (!raw) throw new Error('OTP_EXPIRED: mã đã hết hạn, vui lòng yêu cầu mã mới.');
  const state = JSON.parse(raw);
  state.attempts = (state.attempts || 0) + 1;
  if (state.attempts > AUTH.OTP_MAX_ATTEMPTS) {
    cache.remove('otp_' + norm);
    throw new Error('OTP_LOCKED: nhập sai quá nhiều lần, vui lòng yêu cầu mã mới.');
  }
  if (String(code).trim() !== String(state.code)) {
    cache.put('otp_' + norm, JSON.stringify(state), AUTH.OTP_TTL_SEC);
    throw new Error('OTP_INVALID: mã không đúng.');
  }
  if (String(newPassword || '').length < AUTH.MIN_PASSWORD_LEN) {
    throw new Error('WEAK_PASSWORD: mật khẩu cần tối thiểu ' + AUTH.MIN_PASSWORD_LEN + ' ký tự.');
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const member = getMemberAuthByEmail_(norm);
    if (!member) throw new Error('AUTH_INVALID: member not found');
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(CONFIG.SHEET.DATA);
    sheet.getRange(member.rowIndex, CONFIG.COLS.DATA.PASSWORD_HASH).setValue(hashPassword_(newPassword));
    cache.remove('otp_' + norm);
    bumpTokenVersion_(member.memberId); // đặt lại mật khẩu → thu hồi mọi phiên cũ; token trả về đã dùng version mới
    logEvent('INFO', 'PASSWORD_SET', member.memberId, member.fullName);
    return { token: signToken_(member.memberId, member.role), profile: getProfileFor_(member.memberId), appData: bootstrapAppData_() };
  } finally {
    lock.releaseLock();
  }
}

// --- Login endpoints --------------------------------------------------------
function login(email, password) {
  const norm = normalizeEmail_(email);
  // Brute-force throttle: N sai/email trong cửa sổ LOGIN_LOCKOUT_SEC thì khóa tạm (mirror OTP).
  const cache = CacheService.getScriptCache();
  const key = 'login_fail_' + norm;
  const fails = Number(cache.get(key) || 0);
  if (fails >= AUTH.LOGIN_MAX_FAILS)
    throw new Error('LOGIN_LOCKED: đăng nhập sai quá nhiều lần, vui lòng thử lại sau ít phút hoặc dùng "Quên mật khẩu".');

  const member = getMemberAuthByEmail_(norm);
  // Lỗi CHUNG cho: email không tồn tại / tài khoản đã khóa / sai mật khẩu — không lộ trạng thái
  // tài khoản, và tính vào ngưỡng khóa.
  const bumpAndFail = function () {
    cache.put(key, String(fails + 1), AUTH.LOGIN_LOCKOUT_SEC);
    throw new Error('LOGIN_FAILED: email hoặc mật khẩu không đúng.');
  };
  if (!member || member.active === false) bumpAndFail();
  // Chưa đặt mật khẩu (hoặc hash legacy 50k) → hướng dẫn đặt/đặt lại qua OTP. Đây KHÔNG phải
  // lần đoán mật khẩu nên không tính vào ngưỡng khóa (cần cho onboarding thành viên mới).
  if (hashNeedsReset_(member.passwordHash))
    throw new Error('NO_PASSWORD_SET: chưa đặt mật khẩu, vui lòng dùng "Quên mật khẩu".');
  if (!verifyPassword_(password, member.passwordHash)) bumpAndFail();

  cache.remove(key); // đăng nhập thành công → reset bộ đếm
  maybeRehashPassword_(member, password); // nâng cấp hash cũ sang tham số mạnh hơn (xem #32)
  logEvent('INFO', 'LOGIN', member.memberId, member.fullName);
  return { token: signToken_(member.memberId, member.role), profile: getProfileFor_(member.memberId), appData: bootstrapAppData_() };
}

// --- Authenticated member endpoints ----------------------------------------
function getMyProfile(token) {
  const s = requireSession_(token);
  return getProfileFor_(s.memberId); // re-reads role so role changes apply next call
}

function getMyDebts(token) {
  const s = requireSession_(token);
  return getMemberDebts(s.memberId);
}

function changePassword(token, oldPassword, newPassword) {
  const s = requireSession_(token);
  const member = getMemberAuthByEmail_(getProfileFor_(s.memberId).email);
  if (!member) throw new Error('AUTH_INVALID: member not found');
  if (!verifyPassword_(oldPassword, member.passwordHash)) throw new Error('WRONG_PASSWORD: mật khẩu hiện tại không đúng.');
  if (String(newPassword || '').length < AUTH.MIN_PASSWORD_LEN) throw new Error('WEAK_PASSWORD: mật khẩu cần tối thiểu ' + AUTH.MIN_PASSWORD_LEN + ' ký tự.');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(CONFIG.SHEET.DATA);
    sheet.getRange(member.rowIndex, CONFIG.COLS.DATA.PASSWORD_HASH).setValue(hashPassword_(newPassword));
    bumpTokenVersion_(member.memberId); // thu hồi mọi phiên khác của tài khoản này
    logEvent('INFO', 'PASSWORD_CHANGE', member.memberId, member.fullName);
    // token mới (đã dùng version vừa tăng) để phiên hiện tại không bị đăng xuất
    return { success: true, token: signToken_(member.memberId, member.role) };
  } finally {
    lock.releaseLock();
  }
}

// Member marks their split as "transferred" -> PENDING (đợi chủ bill duyệt). Not PAID yet.
// memberId comes from the token, never the client.
function confirmMyPayment(token, billId) {
  const s = requireSession_(token);
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const bill = getBillRow_(billId);
    if (!bill) throw new Error('Không tìm thấy bill #' + billId);
    if (bill.values[CONFIG.COLS.BILL.STATUS - 1] !== CONFIG.VALUES.BILL_STATUS_OPEN)
      throw new Error('Bill chưa mở để xác nhận thanh toán.');
    // Only UNPAID (or idempotent re-PENDING) may move to PENDING — never overwrite a PAID split.
    const prev = setSplitStatus_(billId, s.memberId, CONFIG.VALUES.PAID_STATUS_PENDING, '',
      [CONFIG.VALUES.PAID_STATUS_UNPAID, CONFIG.VALUES.PAID_STATUS_PENDING]);
    // prev not in the allowed set => nothing was written; reject instead of reporting a false success.
    if (prev !== CONFIG.VALUES.PAID_STATUS_UNPAID && prev !== CONFIG.VALUES.PAID_STATUS_PENDING)
      throw new Error('Khoản này đã được xác nhận trả.');
    const member = getMemberById(s.memberId);
    logEvent('INFO', 'CONFIRM_PAYMENT_PENDING', `Bill #${billId} chờ chủ bill duyệt`, member ? member.fullName : s.memberId);
    return { success: true, status: CONFIG.VALUES.PAID_STATUS_PENDING };
  } catch (e) {
    logEvent('ERROR', 'CONFIRM_PAYMENT_FAIL', e.toString(), 'Unknown');
    throw e;
  } finally {
    lock.releaseLock();
  }
}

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

// --- Admin: manage member roles & invites ----------------------------------
function setMemberRole(token, memberId, role) {
  const s = requireAdminToken_(token);
  const newRole = normalizeRole_(role);
  // Không cho tự hạ quyền của chính mình (tránh admin tự khóa mình ra ngoài).
  if (String(s.memberId) === String(memberId) && newRole !== CONFIG.VALUES.ROLE_ADMIN)
    throw new Error('Không thể tự hạ quyền admin của chính mình.');
  // Không cho hạ quyền admin cuối cùng còn hoạt động.
  if (newRole !== CONFIG.VALUES.ROLE_ADMIN) {
    const admins = getAllMembers().filter(m => m.role === CONFIG.VALUES.ROLE_ADMIN && m.active !== false);
    if (admins.length <= 1 && admins.some(m => String(m.memberId) === String(memberId)))
      throw new Error('Không thể hạ quyền admin cuối cùng.');
  }
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG.SHEET.DATA);
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(memberId)) {
      sheet.getRange(i + 1, CONFIG.COLS.DATA.ROLE).setValue(newRole);
      invalidateCache_('members');
      bumpTokenVersion_(String(memberId)); // thu hồi token cũ → đổi vai trò có hiệu lực ngay (#30/#31)
      logEvent('INFO', 'ROLE_CHANGE', `${memberId} -> ${newRole}`, 'Admin (Web)');
      return { success: true, role: newRole };
    }
  }
  throw new Error('Không tìm thấy thành viên.');
}

function addMember(token, info) {
  requireAdminToken_(token);
  info = info || {};
  const fullName = String(info.fullName == null ? '' : info.fullName).trim();
  const email = String(info.email == null ? '' : info.email).trim();
  if (!fullName) throw new Error('Thiếu họ tên.');
  if (!isValidEmail_(email)) throw new Error('Email không hợp lệ.'); // fast fail before grabbing the lock

  // The uniqueness check + id allocation + append must be atomic, else two concurrent adds with
  // the same email could both pass the check (TOCTOU). Re-read members fresh inside the lock.
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  let id;
  try {
    invalidateCache_('members');
    assertEmailUsable_(email, null);
    id = nextMemberId_();
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET.DATA);
    sheet.appendRow([id, sanitizeCell_(fullName), sanitizeCell_(email),
      sanitizeCell_(String(info.bankCode || '')), sanitizeCell_(String(info.bankNumber || '')), sanitizeCell_(String(info.bankOwner || '')),
      CONFIG.VALUES.ROLE_MEMBER, '', CONFIG.VALUES.STATUS_ACTIVE]);
  } finally {
    lock.releaseLock();
  }
  invalidateCache_('members');
  logEvent('INFO', 'ADD_MEMBER', id + ' / ' + email, 'Admin (Web)');
  return { memberId: id, fullName: fullName, email: email, role: CONFIG.VALUES.ROLE_MEMBER, active: true };
}

function setMemberActive(token, memberId, active) {
  const s = requireAdminToken_(token);
  const makeActive = (active === true || active === 'true');
  if (!makeActive && String(s.memberId) === String(memberId)) throw new Error('Không thể tự ngừng tài khoản của chính mình.');
  // Lock the row-find + setValue: a concurrent writer could shift the row index between read and write.
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(CONFIG.SHEET.DATA);
    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0]) === String(memberId)) {
        sheet.getRange(i + 1, CONFIG.COLS.DATA.STATUS).setValue(makeActive ? CONFIG.VALUES.STATUS_ACTIVE : CONFIG.VALUES.STATUS_INACTIVE);
        invalidateCache_('members');
        if (!makeActive) bumpTokenVersion_(String(memberId)); // khóa tài khoản → thu hồi phiên ngay (#31)
        logEvent('INFO', makeActive ? 'MEMBER_ACTIVATE' : 'MEMBER_DEACTIVATE', String(memberId), 'Admin (Web)');
        return { success: true, memberId: String(memberId), active: makeActive };
      }
    }
    throw new Error('Không tìm thấy thành viên.');
  } finally {
    lock.releaseLock();
  }
}

function updateMemberInfo(token, memberId, fullName, email) {
  requireAdminToken_(token);
  fullName = String(fullName == null ? '' : fullName).trim();
  email = String(email == null ? '' : email).trim();
  if (!fullName) throw new Error('Thiếu họ tên.');
  if (!isValidEmail_(email)) throw new Error('Email không hợp lệ.'); // fast fail before grabbing the lock
  // Lock the uniqueness check + row-find + setValue together: the email check is TOCTOU-prone and the
  // row index can shift under a concurrent writer. Re-read members fresh inside the lock.
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    invalidateCache_('members');
    assertEmailUsable_(email, memberId);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(CONFIG.SHEET.DATA);
    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0]) === String(memberId)) {
        sheet.getRange(i + 1, CONFIG.COLS.DATA.FULLNAME).setValue(sanitizeCell_(fullName));
        sheet.getRange(i + 1, CONFIG.COLS.DATA.EMAIL).setValue(sanitizeCell_(email));
        invalidateCache_('members');
        logEvent('INFO', 'UPDATE_MEMBER', String(memberId) + ' / ' + email, 'Admin (Web)');
        return { success: true };
      }
    }
    throw new Error('Không tìm thấy thành viên.');
  } finally {
    lock.releaseLock();
  }
}

// Admin triggers a set-password / reset invite (emails an OTP to the member).
function adminInviteReset(token, memberId) {
  requireAdminToken_(token);
  const m = getMemberById(memberId);
  if (!m || !m.email) throw new Error('Thành viên không có email.');
  return requestPasswordCode(m.email);
}

function getMemberMap_() {
  const map = new Map();
  getAllMembers().forEach(m => map.set(m.memberId, m));
  return map;
}

// Resolve a member's display name from a memberMap, falling back to the raw id.
function getMemberName_(memberMap, id) {
  const m = memberMap.get(String(id));
  return m ? m.fullName : String(id);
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

  // encodeURIComponent MỌI phần chèn (kể cả bankNumber tự đặt) để một dấu " trong bankNumber
  // không thể phá vỡ thuộc tính src="${qrUrl}" trong email (xem #29).
  return `https://img.vietqr.io/image/${encodeURIComponent(bankId)}-${encodeURIComponent(member.bankNumber)}-compact2.png?amount=${encodeURIComponent(amount)}&addInfo=${encodeURIComponent(content)}&accountName=${encodeURIComponent(member.bankOwner)}`;
}

// HTML-escape user-supplied text before interpolating into an email htmlBody. Prevents markup/
// link/tracking-pixel injection into official club emails (xem #29).
function escapeHtml_(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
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

// A split still "worth notifying/reminding": not yet PAID and not PENDING (the member
// already transferred and is awaiting the bill owner's approval). Shared by every
// email/reminder path so they never drift apart.
function isActionableUnpaid_(status) {
  return status !== CONFIG.VALUES.PAID_STATUS_PAID
      && status !== CONFIG.VALUES.PAID_STATUS_PENDING;
}

function sendEmailsForBill_(billId) {
  const debts = getDebtsForBill_(billId);
  const clubName = getConfigValue('CLUB_NAME', 'HBAC');
  const webAppUrl = getConfigValue('PUBLIC_APP_URL', CONFIG.DEFAULT_CONFIG.PUBLIC_APP_URL);

  debts.forEach(d => {
    if(isActionableUnpaid_(d.paidStatus) && d.email) {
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
                <p style="margin-top: 0;">Chào <strong>${escapeHtml_(d.name)}</strong>,</p>
                <p><strong>${clubName}</strong> vừa ghi nhận một khoản chi mới có sự tham gia của bạn. Dưới đây là thông tin chi tiết:</p>
                
                <table style="width: 100%; border-collapse: collapse; margin: 25px 0; background-color: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0;">
                  <tr>
                    <td style="padding: 15px; border-bottom: 1px solid #e2e8f0; color: #64748b; font-size: 14px;">Mã khoản chi</td>
                    <td style="padding: 15px; border-bottom: 1px solid #e2e8f0; font-weight: bold; text-align: right;">#${billId}</td>
                  </tr>
                  <tr>
                    <td style="padding: 15px; border-bottom: 1px solid #e2e8f0; color: #64748b; font-size: 14px;">Nội dung</td>
                    <td style="padding: 15px; border-bottom: 1px solid #e2e8f0; font-weight: bold; text-align: right;">${escapeHtml_(d.description)}</td>
                  </tr>
                  <tr>
                    <td style="padding: 15px; color: #64748b; font-size: 14px;">Số tiền</td>
                    <td style="padding: 15px; font-weight: bold; color: #0284c7; font-size: 18px; text-align: right;">${Number(d.amount).toLocaleString()} đ</td>
                  </tr>
                </table>

              <div style="text-align: center; margin-bottom: 25px;">
                   <p style="font-size: 13px; color: #6b7280; margin-bottom: 10px;">Quét mã VietQR để thanh toán:</p>
                   <img src="${escapeHtml_(d.qrUrl)}" alt="VietQR Payment" style="width: 200px; height: auto; border: 1px solid #e5e7eb; border-radius: 8px; padding: 5px;" />
                  

                <div style="text-align: center;">
                  <a href="${webAppUrl}#/portal?bill=${billId}" style="background-color: #0284c7; color: white; padding: 12px 25px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">Xác nhận thanh toán</a>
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
  const memberMap = getMemberMap_(); // O(1) lookup instead of .find() per split
  let quota = MailApp.getRemainingDailyQuota(); // stop before silently failing on the daily cap

  const billsMap = new Map();
  billData.slice(1).forEach(r => billsMap.set(String(r[0]), { desc: r[1], date: new Date(r[5]), status: r[CONFIG.COLS.BILL.STATUS - 1] }));

  // Accumulate REMINDER_COUNT updates and flush in ONE setValues at the end.
  const countCol = splitData.slice(1).map(r => [Number(r[CONFIG.COLS.SPLIT.REMINDER_COUNT - 1]) || 0]);
  let count = 0, anyBump = false; const remindedBills = new Set();
  for (let i = 1; i < splitData.length; i++) {
    // Skip PAID and PENDING (already transferred, awaiting owner approval).
    if (!isActionableUnpaid_(splitData[i][5])) continue;

    const billInfo = billsMap.get(String(splitData[i][0]));
    if (!billInfo || isNaN(billInfo.date.getTime())) continue;
    // Only remind for live bills — never for pending-approval or rejected ones.
    if (billInfo.status !== CONFIG.VALUES.BILL_STATUS_OPEN) continue;

    const daysDiff = Math.floor((now - billInfo.date) / (1000 * 60 * 60 * 24));
    if (daysDiff <= threshold) continue;

    // Respect the configured reminder cap (0 = unlimited). Read the count BEFORE sending.
    const prevCount = Number(splitData[i][7]) || 0;
    if (maxR > 0 && prevCount >= maxR) continue;

    const member = memberMap.get(String(splitData[i][1]));
    if (!member || !member.email) continue;

    if (quota <= 0) {
      logEvent('WARNING', 'REMINDER_RUN', 'Hết quota gửi mail trong ngày — dừng sớm, còn khoản chưa nhắc.', 'System');
      break;
    }

    try {
      sendReminderEmail_({
        name: member.fullName,
        email: member.email,
        description: billInfo.desc,
        amount: Number(splitData[i][2]),
        qrUrl: splitData[i][3]
      }, splitData[i][0], clubName, webAppUrl);

      quota--;
      countCol[i - 1][0] = prevCount + 1;
      anyBump = true;
      count++;
      remindedBills.add(String(splitData[i][0]));
    } catch (e) {
      logEvent('ERROR', 'REMINDER_RUN', `Failed for ${member.email}: ${e.message}`, 'System');
    }
  }

  if (anyBump) splitSheet.getRange(2, CONFIG.COLS.SPLIT.REMINDER_COUNT, countCol.length, 1).setValues(countCol);
  // Mark each reminded bill's "Reminded" (REMINDER_SENT) column with the run time — previously
  // this column was written false at creation and never updated again.
  if (remindedBills.size) {
    const billRows = billData.slice(1);
    const sentCol = billRows.map(r => [r[CONFIG.COLS.BILL.REMINDER_SENT - 1]]);
    billRows.forEach((r, idx) => { if (remindedBills.has(String(r[0]))) sentCol[idx][0] = now; });
    billSheet.getRange(2, CONFIG.COLS.BILL.REMINDER_SENT, sentCol.length, 1).setValues(sentCol);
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
          <p style="margin-top: 0;">Chào <strong>${escapeHtml_(d.name)}</strong>,</p>
          <p>Đây là thông báo nhắc nhở về khoản chi phí chưa được thanh toán tại <strong>${clubName}</strong>. Vui lòng kiểm tra và thanh toán sớm để tránh ảnh hưởng đến quỹ chung.</p>
          <table style="width: 100%; border-collapse: collapse; margin: 25px 0; background-color: #fff1f2; border-radius: 8px; border: 1px solid #fecdd3;">
            <tr>
              <td style="padding: 15px; border-bottom: 1px solid #fecdd3; color: #881337; font-size: 14px;">Mã khoản chi</td>
              <td style="padding: 15px; border-bottom: 1px solid #fecdd3; font-weight: bold; text-align: right;">#${billId}</td>
            </tr>
            <tr>
              <td style="padding: 15px; border-bottom: 1px solid #fecdd3; color: #881337; font-size: 14px;">Nội dung</td>
              <td style="padding: 15px; border-bottom: 1px solid #fecdd3; font-weight: bold; text-align: right;">${escapeHtml_(d.description)}</td>
            </tr>
            <tr>
              <td style="padding: 15px; color: #881337; font-size: 14px;">Số tiền cần thanh toán</td>
              <td style="padding: 15px; font-weight: bold; color: #e11d48; font-size: 18px; text-align: right;">${Number(d.amount).toLocaleString()} đ</td>
            </tr>
          </table>
          <div style="text-align: center; margin-bottom: 25px;">
            <p style="font-size: 13px; color: #6b7280; margin-bottom: 10px;">Quét mã VietQR để thanh toán nhanh:</p>
            <img src="${escapeHtml_(d.qrUrl)}" alt="VietQR Payment" style="width: 200px; height: auto; border: 1px solid #e5e7eb; border-radius: 8px; padding: 5px;" />
          </div>
          <div style="text-align: center;">
            <a href="${webAppUrl}#/portal?bill=${billId}" style="background-color: #ef4444; color: white; padding: 12px 25px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">Truy cập web để xác nhận</a>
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

// Notify the bill creator that their pending bill was rejected (with the admin's reason).
function sendRejectionEmail_(creator, billId, description, total, reason, clubName) {
  MailApp.sendEmail({
    to: creator.email,
    name: clubName + " Finance",
    subject: `[${clubName}] Bill #${billId} đã bị từ chối`,
    htmlBody: `
      <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #333; line-height: 1.6; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden;">
        <div style="background-color: #ef4444; padding: 20px; text-align: center;">
          <h2 style="color: white; margin: 0; font-size: 20px;">BILL BỊ TỪ CHỐI</h2>
        </div>
        <div style="padding: 30px;">
          <p style="margin-top: 0;">Chào <strong>${escapeHtml_(creator.fullName)}</strong>,</p>
          <p>Khoản chi bạn tạo tại <strong>${clubName}</strong> đã <strong>không được duyệt</strong> và đã bị gỡ khỏi hệ thống. Chi tiết:</p>
          <table style="width: 100%; border-collapse: collapse; margin: 25px 0; background-color: #fff1f2; border-radius: 8px; border: 1px solid #fecdd3;">
            <tr>
              <td style="padding: 15px; border-bottom: 1px solid #fecdd3; color: #881337; font-size: 14px;">Mã khoản chi</td>
              <td style="padding: 15px; border-bottom: 1px solid #fecdd3; font-weight: bold; text-align: right;">#${billId}</td>
            </tr>
            <tr>
              <td style="padding: 15px; border-bottom: 1px solid #fecdd3; color: #881337; font-size: 14px;">Nội dung</td>
              <td style="padding: 15px; border-bottom: 1px solid #fecdd3; font-weight: bold; text-align: right;">${escapeHtml_(description)}</td>
            </tr>
            <tr>
              <td style="padding: 15px; border-bottom: 1px solid #fecdd3; color: #881337; font-size: 14px;">Số tiền</td>
              <td style="padding: 15px; border-bottom: 1px solid #fecdd3; font-weight: bold; text-align: right;">${Number(total).toLocaleString()} đ</td>
            </tr>
            <tr>
              <td style="padding: 15px; color: #881337; font-size: 14px;">Lý do từ chối</td>
              <td style="padding: 15px; font-weight: bold; color: #e11d48; text-align: right;">${reason || '(không ghi rõ)'}</td>
            </tr>
          </table>
          <p style="font-size: 13px; color: #6b7280;">Nếu bạn cho rằng đây là nhầm lẫn, vui lòng liên hệ ban quản trị hoặc tạo lại khoản chi.</p>
        </div>
        <div style="background-color: #f9fafb; padding: 15px; text-align: center; font-size: 12px; color: #9ca3af; border-top: 1px solid #e5e7eb;">
          <p style="margin: 0;">Email này được gửi tự động.</p>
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

// Remove every SplitDetail row for a bill (used when a pending bill is rejected, so its
// splits can never trigger reminders). Iterate bottom-up so deleteRow doesn't shift
// indexes out from under us.
function deleteSplitsForBill_(billId) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const splitSheet = ss.getSheetByName(CONFIG.SHEET.SPLIT);
  if (!splitSheet) return 0;
  const data = splitSheet.getDataRange().getValues();
  let removed = 0;
  for (let i = data.length - 1; i >= 1; i--) {
    if (String(data[i][0]) === String(billId)) { splitSheet.deleteRow(i + 1); removed++; }
  }
  return removed;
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

// Daily 8pm (ADMIN_REPORT_TIME) digest: email each bill owner (PaidBy) the list of
// payment confirmations still awaiting THEIR approval. NOTE: this is a trigger handler,
// so its name must NOT end in '_' (Apps Script can't invoke private functions).
function sendPendingApprovalDigest() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const billSheet = ss.getSheetByName(CONFIG.SHEET.BILL);
  const splitSheet = ss.getSheetByName(CONFIG.SHEET.SPLIT);
  if (!billSheet || !splitSheet) {
    logEvent('INFO', 'APPROVAL_DIGEST', 'Skipped: missing Bill/SplitDetail sheet.', 'System');
    return 0;
  }

  const clubName = getConfigValue('CLUB_NAME', 'HBAC');
  const webAppUrl = getConfigValue('PUBLIC_APP_URL', CONFIG.DEFAULT_CONFIG.PUBLIC_APP_URL);
  const memberMap = getMemberMap_();

  // billId -> { desc, payerId, status }
  const billInfo = new Map();
  billSheet.getDataRange().getValues().slice(1).forEach(r => {
    billInfo.set(String(r[0]), { desc: r[1], payerId: String(r[3]), status: r[CONFIG.COLS.BILL.STATUS - 1] });
  });

  // Group PENDING splits by the owner who must approve them (skip rejected bills).
  const byOwner = new Map(); // payerId -> [{desc, memberName, amount}]
  splitSheet.getDataRange().getValues().slice(1).forEach(r => {
    if (r[CONFIG.COLS.SPLIT.PAID_STATUS - 1] !== CONFIG.VALUES.PAID_STATUS_PENDING) return;
    const info = billInfo.get(String(r[0]));
    if (!info || info.status !== CONFIG.VALUES.BILL_STATUS_OPEN) return; // only live bills (excl. pending-approval/rejected/done)
    (byOwner.get(info.payerId) || byOwner.set(info.payerId, []).get(info.payerId)).push({
      desc: info.desc, memberName: getMemberName_(memberMap, r[1]), amount: Number(r[2])
    });
  });

  let quota = MailApp.getRemainingDailyQuota();
  let sent = 0;
  byOwner.forEach((items, ownerId) => {
    const owner = memberMap.get(String(ownerId));
    if (!owner || !owner.email || !items.length) return;
    if (quota <= 0) return;
    try {
      sendApprovalDigestEmail_(owner, items, clubName, webAppUrl);
      quota--;
      sent++;
    } catch (e) {
      logEvent('ERROR', 'APPROVAL_DIGEST', `Failed for ${owner.email}: ${e.message}`, 'System');
    }
  });
  logEvent('INFO', 'APPROVAL_DIGEST', `Sent ${sent} digest email(s) for pending approvals.`, 'System');
  return sent;
}

function sendApprovalDigestEmail_(owner, items, clubName, webAppUrl) {
  const rows = items.map(it => `
    <tr>
      <td style="padding: 12px 15px; border-bottom: 1px solid #e2e8f0; font-size: 14px;">${escapeHtml_(it.memberName)}</td>
      <td style="padding: 12px 15px; border-bottom: 1px solid #e2e8f0; font-size: 14px; color: #64748b;">${escapeHtml_(it.desc)}</td>
      <td style="padding: 12px 15px; border-bottom: 1px solid #e2e8f0; font-weight: bold; text-align: right; color: #0284c7;">${Number(it.amount).toLocaleString()} đ</td>
    </tr>`).join('');
  MailApp.sendEmail({
    to: owner.email,
    name: clubName + " Finance",
    subject: `[${clubName}] ${items.length} khoản thanh toán chờ bạn duyệt`,
    htmlBody: `
      <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #333; line-height: 1.6; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden;">
        <div style="background-color: #0ea5e9; padding: 20px; text-align: center;">
          <h2 style="color: white; margin: 0; font-size: 20px;">THANH TOÁN CHỜ DUYỆT</h2>
        </div>
        <div style="padding: 30px;">
          <p style="margin-top: 0;">Chào <strong>${owner.fullName}</strong>,</p>
          <p>Có <strong>${items.length}</strong> khoản thành viên đã báo chuyển khoản và đang chờ bạn xác nhận cho các bill bạn là người trả hộ:</p>
          <table style="width: 100%; border-collapse: collapse; margin: 20px 0; background-color: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0;">
            <tr>
              <td style="padding: 12px 15px; border-bottom: 2px solid #e2e8f0; font-size: 12px; color: #64748b; text-transform: uppercase;">Người nộp</td>
              <td style="padding: 12px 15px; border-bottom: 2px solid #e2e8f0; font-size: 12px; color: #64748b; text-transform: uppercase;">Nội dung</td>
              <td style="padding: 12px 15px; border-bottom: 2px solid #e2e8f0; font-size: 12px; color: #64748b; text-transform: uppercase; text-align: right;">Số tiền</td>
            </tr>
            ${rows}
          </table>
          <div style="text-align: center;">
            <a href="${webAppUrl}#/approvals" style="background-color: #0284c7; color: white; padding: 12px 25px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">Vào web để duyệt</a>
          </div>
        </div>
        <div style="background-color: #f9fafb; padding: 15px; text-align: center; font-size: 12px; color: #9ca3af; border-top: 1px solid #e5e7eb;">
          <p style="margin: 0;">Email này được gửi tự động lúc cuối ngày.</p>
        </div>
      </div>
    `
  });
}

function setupDailyReportTrigger() {
  removeDailyReportTrigger();
  ScriptApp.newTrigger('sendPendingApprovalDigest')
    .timeBased().everyDays(1).atHour(Number(getConfigValue('ADMIN_REPORT_TIME', 20))).create();
}

function removeDailyReportTrigger() {
  ScriptApp.getProjectTriggers().forEach(t => {
    if (t.getHandlerFunction() === 'sendPendingApprovalDigest') ScriptApp.deleteTrigger(t);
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
        // Roster (name/email/bank/role) is member-only data — never anonymous.
        requireSession_(args[0]);
        result = getData();
        break;
      // --- Auth ---
      case 'login':
        result = login(args[0], args[1]);
        break;
      case 'requestPasswordCode':
        result = requestPasswordCode(args[0]);
        break;
      case 'setPasswordWithCode':
        result = setPasswordWithCode(args[0], args[1], args[2]);
        break;
      case 'getMyProfile':
        result = getMyProfile(args[0]);
        break;
      case 'getMyDebts':
        result = getMyDebts(args[0]);
        break;
      case 'changePassword':
        result = changePassword(args[0], args[1], args[2]);
        break;
      case 'updateMyBank':
        result = updateMyBank(args[0], args[1]);
        break;
      case 'confirmMyPayment':
        result = confirmMyPayment(args[0], args[1]);
        break;
      case 'setMemberRole':
        result = setMemberRole(args[0], args[1], args[2]);
        break;
      case 'addMember':
        result = addMember(args[0], args[1]);
        break;
      case 'setMemberActive':
        result = setMemberActive(args[0], args[1], args[2]);
        break;
      case 'updateMemberInfo':
        result = updateMemberInfo(args[0], args[1], args[2], args[3]);
        break;
      case 'adminInviteReset':
        result = adminInviteReset(args[0], args[1]);
        break;
      // --- Approvals (bills & payments) ---
      case 'getPendingBills':
        result = getPendingBills(args[0]);
        break;
      case 'approveBill':
        result = approveBill(args[0], args[1]);
        break;
      case 'rejectBill':
        result = rejectBill(args[0], args[1], args[2]);
        break;
      case 'getPendingPaymentsForOwner':
        result = getPendingPaymentsForOwner(args[0]);
        break;
      case 'getAllPendingPayments':
        result = getAllPendingPayments(args[0]);
        break;
      case 'getPendingCounts':
        result = getPendingCounts(args[0]);
        break;
      case 'reviewPayment':
        result = reviewPayment(args[0], args[1], args[2], args[3]);
        break;
      case 'getMyCreatedBills':
        result = getMyCreatedBills(args[0]);
        break;
      // --- App ---
      case 'createBillFromFormImproved':
        result = createBillFromFormImproved(args[0]);
        break;
      case 'getDashboardData':
        // Club-wide who-owes-what aggregate — admin only.
        requireAdminToken_(args[0]);
        result = getDashboardData();
        break;
      case 'updateSettings':
        result = updateSettings(args[0], args[1]);
        break;
      case 'getLogs':
        result = getLogs(args[0], args[1]);
        break;
      case 'toggleReminderTrigger':
        result = toggleReminderTrigger(args[0], args[1]);
        break;
      case 'toggleApprovalReport':
        result = toggleApprovalReport(args[0], args[1]);
        break;
      case 'getUnpaidDebtSummary':
        result = getUnpaidDebtSummary(args[0]);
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
    // Chỉ trả message cho lỗi nghiệp vụ ta chủ động throw (new Error, name === 'Error').
    // Lỗi runtime/nội bộ (TypeError, dịch vụ Apps Script...) trả thông báo chung, ghi chi tiết ở server.
    var msg = (err && err.message) ? String(err.message) : String(err);
    if (!(err instanceof Error) || err.name !== 'Error') {
      try { logEvent('ERROR', 'UNHANDLED', (action || '?') + ': ' + msg, 'System'); } catch (e2) {}
      msg = 'Đã xảy ra lỗi, vui lòng thử lại.';
    }
    return ContentService.createTextOutput(JSON.stringify({ success: false, error: msg }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

