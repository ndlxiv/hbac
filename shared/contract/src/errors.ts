/**
 * Error codes the backend throws and the Vietnamese copy the UI shows for them.
 *
 * The backend throws `new Error('LOGIN_FAILED')`-style codes rather than prose so
 * that the wire never carries localised text; this file is the only place the
 * translation lives. Anything not listed falls through to the raw message.
 */

export const ERROR_MESSAGES = {
  LOGIN_FAILED: 'Email hoặc mật khẩu chưa đúng.',
  LOGIN_LOCKED: 'Đăng nhập sai quá nhiều lần.',
  NO_PASSWORD_SET: 'Tài khoản chưa đặt mật khẩu. Bấm "Quên mật khẩu?" để nhận mã và đặt mật khẩu.',
  OTP_COOLDOWN: 'Vui lòng đợi một chút trước khi gửi lại mã.',
  TOO_SOON: 'Bạn vừa làm việc này nhiều lần. Đợi vài phút rồi thử lại.',
  OTP_EXPIRED: 'Mã đã hết hạn.',
  OTP_INVALID: 'Mã không đúng.',
  OTP_LOCKED: 'Nhập sai quá nhiều lần.',
  RESET_LINK_INVALID: 'Liên kết đặt lại mật khẩu đã hết hạn hoặc đã được dùng. Nhờ Quản trị viên gửi liên kết mới, hoặc bấm "Quên mật khẩu?" để nhận mã.',
  WEAK_PASSWORD: 'Mật khẩu cần tối thiểu 8 ký tự.',
  WRONG_PASSWORD: 'Mật khẩu hiện tại không đúng.',
  AUTH_EXPIRED: 'Phiên đã hết hạn, vui lòng đăng nhập lại.',
  AUTH_INVALID: 'Phiên không hợp lệ, vui lòng đăng nhập lại.',
  AUTH_FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
  ACCOUNT_INACTIVE: 'Tài khoản đã ngừng hoạt động, vui lòng liên hệ quản trị viên.',
  MAIL_SEND_FAILED: 'Không gửi được email. Vui lòng thử lại hoặc báo quản trị viên.',
  DUPLICATE_BILL: 'Bạn vừa tạo một khoản giống hệt (cùng số tiền và nội dung) trong 5 phút qua.',
  /** A link (?bill=, ?task=, ?project=) that names nothing this member may open: gone, or never theirs (Plan CK). */
  LINK_NOT_FOUND: 'Không tìm thấy. Có thể đã bị xoá hoặc bạn không có quyền xem.',
  BOT_CHECK_FAILED: 'Xác minh chống bot không thành công. Tải lại trang rồi thử lại.',
} as const;

export type ErrorCode = keyof typeof ERROR_MESSAGES;

const CODES = Object.keys(ERROR_MESSAGES) as ErrorCode[];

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

export const isEmail = (s: unknown): boolean =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s ?? '').trim());

/** An answer carrying `field` is thrown by the transport as this: the message is as before, `field` names the input it is about (Plan CN 3). */
export class ApiError extends Error {
  constructor(message: string, readonly field?: string, readonly status?: number) {
    super(message);
    this.name = 'ApiError';
  }
}

/** The input a thrown error names, if the server named one. */
export function fieldOf(e: unknown): string | null {
  const f = (e as { field?: unknown } | null | undefined)?.field;
  return typeof f === 'string' && f !== '' ? f : null;
}
