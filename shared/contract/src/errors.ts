/**
 * Error codes the backend throws and the Vietnamese copy the UI shows for them.
 *
 * The backend throws `new Error('LOGIN_FAILED')`-style codes rather than prose so
 * that the wire never carries localised text; this file is the only place the
 * translation lives. Anything not listed falls through to the raw message.
 */

export const ERROR_MESSAGES = {
  LOGIN_FAILED: 'Email hoặc mật khẩu chưa đúng. Sai nhiều lần liền thì phải đợi 15 phút mới thử lại được.',
  LOGIN_LOCKED: 'Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau ít phút hoặc bấm "Quên mật khẩu?" để đặt lại.',
  NO_PASSWORD_SET: 'Tài khoản chưa đặt mật khẩu. Bấm "Quên mật khẩu?" để nhận mã và đặt mật khẩu.',
  OTP_COOLDOWN: 'Vui lòng đợi một chút trước khi gửi lại mã.',
  OTP_EXPIRED: 'Mã đã hết hạn, vui lòng yêu cầu mã mới.',
  OTP_INVALID: 'Mã không đúng.',
  OTP_LOCKED: 'Nhập sai quá nhiều lần, vui lòng yêu cầu mã mới.',
  RESET_LINK_INVALID: 'Link đặt lại mật khẩu đã hết hạn hoặc đã được dùng. Nhờ Quản trị viên gửi link mới, hoặc bấm "Quên mật khẩu?" để nhận mã.',
  WEAK_PASSWORD: 'Mật khẩu cần tối thiểu 8 ký tự.',
  WRONG_PASSWORD: 'Mật khẩu hiện tại không đúng.',
  AUTH_EXPIRED: 'Phiên đã hết hạn, vui lòng đăng nhập lại.',
  AUTH_INVALID: 'Phiên không hợp lệ, vui lòng đăng nhập lại.',
  AUTH_FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
  ACCOUNT_INACTIVE: 'Tài khoản đã ngừng hoạt động, vui lòng liên hệ admin.',
  MAIL_SEND_FAILED: 'Không gửi được email. Vui lòng thử lại hoặc báo admin.',
  BOT_CHECK_FAILED: 'Xác minh chống bot không thành công. Tải lại trang rồi thử lại.',
} as const;

export type ErrorCode = keyof typeof ERROR_MESSAGES;

const CODES = Object.keys(ERROR_MESSAGES) as ErrorCode[];

/** Codes that mean the session is gone — the UI logs out rather than just toasting. */
export const SESSION_ENDED_CODES: readonly ErrorCode[] = [
  'AUTH_EXPIRED', 'AUTH_INVALID', 'ACCOUNT_INACTIVE',
];

export function errorCodeOf(e: unknown): ErrorCode | null {
  const message = String((e as Error | undefined)?.message ?? e ?? '');
  return CODES.find((code) => message.includes(code)) ?? null;
}

/** Human-readable Vietnamese message for any thrown value. */
export function friendlyError(e: unknown): string {
  const code = errorCodeOf(e);
  if (code) return ERROR_MESSAGES[code];
  return String((e as Error | undefined)?.message ?? e ?? '').replace(/^Error:\s*/, '');
}

export function isSessionEnded(e: unknown): boolean {
  const code = errorCodeOf(e);
  return code !== null && SESSION_ENDED_CODES.includes(code);
}

export const isEmail = (s: unknown): boolean =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s ?? '').trim());
