/**
 * Small shared helpers — lookups, escaping, date and string formatting.
 *
 * escapeHtml_ must wrap any user-supplied text interpolated into an email body.
 */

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

