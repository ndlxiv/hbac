/**
 * Member endpoints — own profile, own debts, and admin roster management.
 *
 * The self-service half requires only a session; the roster half requires admin.
 */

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

