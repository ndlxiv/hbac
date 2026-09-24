/**
 * Spreadsheet menu — admin tasks run from inside the Sheet itself.
 *
 * onOpen builds the menu; the menu* functions are its handlers. Kept apart from the web API because they use SpreadsheetApp.getUi(), which only exists in that context.
 */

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

