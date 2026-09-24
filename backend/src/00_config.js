/**
 * Configuration — sheet names, column maps, enums, defaults.
 *
 * Runtime behaviour is read from the SystemConfig sheet via getConfigValue(); change values there, not here. CONFIG.COLS is 1-based and must stay in step with shared/contract/src/types.ts.
 */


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
    PUBLIC_APP_URL: 'https://hbac-finance.vercel.app/',
    // Kênh gửi mail: 'smtp' = qua service mailer (nodemailer, SMTP thật);
    // 'mailapp' = dùng MailApp của Apps Script (trần 100 mail/ngày với Gmail thường).
    // Đổi ngay trong sheet SystemConfig, KHÔNG cần redeploy — để rollback được tức thì.
    MAIL_TRANSPORT: 'mailapp'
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

