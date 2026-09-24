/**
 * Authentication — password hashing, HMAC session tokens, OTP, login.
 *
 * Apps Script has no crypto library beyond Utilities.computeDigest, so the hashing and token signing here are built from those primitives. Tokens are stateless and carry a version that bumping revokes.
 */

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
  if (!otpGlobalAllow_() || remainingMailQuota_() < 5) {
    logEvent('WARN', 'OTP_RATE_LIMITED', norm, 'System');
    return { success: true };
  }

  const code = secureOtpCode_();
  cache.put('otp_' + norm, JSON.stringify({ code: code, attempts: 0 }), AUTH.OTP_TTL_SEC);
  cache.put('otp_cooldown_' + norm, '1', AUTH.OTP_RESEND_COOLDOWN_SEC);

  const clubName = getConfigValue('CLUB_NAME', 'HBAC');
  try {
    sendMailObj_({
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

