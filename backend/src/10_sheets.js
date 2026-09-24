/**
 * Sheet access layer — members, settings, system config, event log.
 *
 * Everything that reads or writes a sheet row lives here, so the rest of the backend never touches SpreadsheetApp directly. getAllMembers deliberately never reads the PASSWORD_HASH column.
 */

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

