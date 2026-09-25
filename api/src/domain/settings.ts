import { badRequest } from '../lib/errors';

/**
 * System settings an admin may edit from the Settings screen, and how to
 * check them. Anything not listed here is refused: mail keys (encrypted
 * password included) are only written through the mail settings action, and
 * the scheduler's flags through their own toggles.
 */
export const EDITABLE_SETTINGS = ['CLUB_NAME', 'REMINDER_DAYS_THRESHOLD', 'MAX_REMINDERS', 'PUBLIC_APP_URL'] as const;
export type EditableSetting = (typeof EDITABLE_SETTINGS)[number];

function int(value: unknown, label: string, min: number, max: number): string {
  const s = String(value ?? '').trim();
  if (!/^\d+$/.test(s)) throw badRequest(`${label} phải là số nguyên.`);
  const n = Number(s);
  if (n < min || n > max) throw badRequest(`${label} phải từ ${min} đến ${max}.`);
  return String(n);
}

export function sanitizeSettings(input: unknown): Array<[EditableSetting, string]> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw badRequest('Cấu hình không hợp lệ.');
  const out: Array<[EditableSetting, string]> = [];
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    switch (key) {
      case 'CLUB_NAME': {
        const s = String(value ?? '').trim().replace(/\s+/g, ' ');
        if (!s || s.length > 50) throw badRequest('Tên CLB phải từ 1 đến 50 ký tự.');
        out.push([key, s]);
        break;
      }
      case 'REMINDER_DAYS_THRESHOLD':
        out.push([key, int(value, 'Ngưỡng nhắc nợ', 0, 60)]);
        break;
      case 'MAX_REMINDERS':
        out.push([key, int(value, 'Số lần nhắc tối đa', 0, 20)]);
        break;
      case 'PUBLIC_APP_URL': {
        const s = String(value ?? '').trim();
        let u: URL;
        try {
          u = new URL(s);
        } catch {
          throw badRequest('Địa chỉ website không hợp lệ.');
        }
        if (u.protocol !== 'https:') throw badRequest('Địa chỉ website phải bắt đầu bằng https://');
        // Emails join paths onto it, so store the bare origin.
        out.push([key, u.origin]);
        break;
      }
      default:
        throw badRequest(`Không sửa được cấu hình "${key}" ở đây.`);
    }
  }
  if (out.length === 0) throw badRequest('Không có gì để lưu.');
  return out;
}

export const GMAIL_SMTP_HOST = 'smtp.gmail.com';

/**
 * Google shows an App Password as four groups of four ("abcd efgh ijkl
 * mnop"), and that is how people paste it. Gmail wants the 16 letters.
 */
export function normaliseSmtpPassword(host: string, password: string): string {
  return host.trim().toLowerCase() === GMAIL_SMTP_HOST ? password.replace(/\s+/g, '') : password;
}

/** Turns the provider's raw failure into something an admin can act on; keeps the raw text after it. */
export function explainMailError(raw: string, host: string): string {
  const msg = String(raw ?? '');
  const gmail = host.trim().toLowerCase() === GMAIL_SMTP_HOST;
  if (gmail && /\b535\b|BadCredentials|Username and Password not accepted/i.test(msg)) {
    return `Gmail từ chối đăng nhập: App Password sai, hoặc tài khoản chưa bật xác minh 2 bước. Tạo App Password mới tại myaccount.google.com/apppasswords. (${msg.trim()})`;
  }
  if (gmail && /\b534\b|Application-specific password required/i.test(msg)) {
    return `Gmail yêu cầu App Password, không dùng mật khẩu đăng nhập thường. (${msg.trim()})`;
  }
  if (/ETIMEDOUT|timed out|ECONNREFUSED|connect/i.test(msg)) {
    return `Không kết nối được máy chủ gửi thư. Kiểm tra máy chủ và cổng (465). (${msg.trim()})`;
  }
  return msg;
}
