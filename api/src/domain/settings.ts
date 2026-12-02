import { isMailAccountNo, REMINDER_OFFSET_CHOICES, storeMailedKinds, storeReminderOffsets } from '@hbac/contract';
import { badRequest, fieldError } from '../lib/errors';

/**
 * System settings an admin may edit from the Settings screen, and how to
 * check them. Anything not listed here is refused: mail keys (encrypted
 * password included) are only written through the mail settings action.
 * The automatic jobs' switches, hours and rhythm are saved here too (Plan X1).
 */
export const EDITABLE_SETTINGS = [
  'CLUB_NAME', 'REMINDER_DAYS_THRESHOLD', 'MAX_REMINDERS', 'PUBLIC_APP_URL',
  'AUTO_REMINDER_ENABLED', 'AUTO_REMINDER_TIME', 'REMINDER_REPEAT_DAYS',
  'TASK_REMINDER_ENABLED', 'TASK_REMINDER_TIME', 'TASK_REMINDER_DAYS_BEFORE',
  'EVENT_REMINDER_ENABLED', 'EVENT_REMINDER_OFFSETS', 'TASK_REMINDER_OFFSETS',
  // Which notifications also go by mail (Plan CL 3): kinds joined by commas, 'none', or '' for the defaults.
  'MAIL_NOTIFY_KINDS',
  // The system's own sender (Plan CL 2): an account number ('' for the club's order) and the name readers see.
  'MAIL_SYSTEM_ACCOUNT', 'MAIL_SYSTEM_FROM_NAME',
  // Plan CL 5: campaigns wait for an approver ('false' turns it off).
  'MAIL_APPROVAL_REQUIRED',
] as const;
export type EditableSetting = (typeof EDITABLE_SETTINGS)[number];

function int(value: unknown, label: string, min: number, max: number): string {
  const s = String(value ?? '').trim();
  if (!/^\d+$/.test(s)) throw badRequest(`${label} phải là số nguyên.`);
  const n = Number(s);
  if (n < min || n > max) throw badRequest(`${label} phải từ ${min} đến ${max}.`);
  return String(n);
}

function flag(value: unknown, label: string): string {
  if (value === true || value === 'true') return 'true';
  if (value === false || value === 'false') return 'false';
  throw badRequest(`${label} phải là bật hoặc tắt.`);
}

export function sanitizeSettings(input: unknown): Array<[EditableSetting, string]> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw badRequest('Cấu hình không hợp lệ.');
  const out: Array<[EditableSetting, string]> = [];
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    switch (key) {
      case 'CLUB_NAME': {
        const s = String(value ?? '').trim().replace(/\s+/g, ' ');
        if (!s || s.length > 50) throw fieldError(key, 'Tên CLB phải từ 1 đến 50 ký tự.');
        out.push([key, s]);
        break;
      }
      case 'REMINDER_DAYS_THRESHOLD':
        out.push([key, int(value, 'Ngưỡng nhắc thanh toán', 0, 60)]);
        break;
      case 'MAX_REMINDERS':
        out.push([key, int(value, 'Số lần nhắc tối đa', 0, 20)]);
        break;
      case 'MAIL_APPROVAL_REQUIRED':
      case 'AUTO_REMINDER_ENABLED':
      case 'TASK_REMINDER_ENABLED':
      case 'EVENT_REMINDER_ENABLED':
        out.push([key, flag(value, 'Công tắc tác vụ')]);
        break;
      case 'AUTO_REMINDER_TIME':
      case 'TASK_REMINDER_TIME':
        out.push([key, int(value, 'Giờ chạy', 0, 23)]);
        break;
      case 'REMINDER_REPEAT_DAYS':
        out.push([key, int(value, 'Nhắc lại sau (ngày)', 1, 30)]);
        break;
      case 'MAIL_SYSTEM_ACCOUNT': {
        const s = String(value ?? '').trim();
        if (s !== '' && !isMailAccountNo(Number(s))) throw fieldError(key, 'Tài khoản gửi thư hệ thống không hợp lệ.');
        out.push([key, s]);
        break;
      }
      case 'MAIL_SYSTEM_FROM_NAME': {
        const s = String(value ?? '').replace(/[\r\n<>"]+/g, ' ').replace(/\s+/g, ' ').trim();
        if (s.length > 80) throw fieldError(key, 'Tên hiển thị tối đa 80 ký tự.');
        out.push([key, s]);
        break;
      }
      case 'MAIL_NOTIFY_KINDS': {
        const list = Array.isArray(value) ? value.map(String) : String(value ?? '').split(',');
        out.push([key, storeMailedKinds(list.map((k) => k.trim()).filter(Boolean))]);
        break;
      }
      case 'TASK_REMINDER_DAYS_BEFORE':
        out.push([key, int(value, 'Nhắc trước hạn (ngày)', 0, 14)]);
        break;
      case 'EVENT_REMINDER_OFFSETS':
      case 'TASK_REMINDER_OFFSETS': {
        const list = (Array.isArray(value) ? value : String(value ?? '').split(',')).map((x) => Number(String(x).trim())).filter((n) => Number.isFinite(n));
        const allowed = new Set(REMINDER_OFFSET_CHOICES.map((c) => c.minutes));
        if (list.some((n) => !allowed.has(n))) throw fieldError(key, 'Mốc nhắc không hợp lệ.');
        out.push([key, storeReminderOffsets(list)]);
        break;
      }
      case 'PUBLIC_APP_URL': {
        const s = String(value ?? '').trim();
        let u: URL;
        try {
          u = new URL(s);
        } catch {
          throw fieldError(key, 'Địa chỉ website không hợp lệ.');
        }
        if (u.protocol !== 'https:') throw fieldError(key, 'Địa chỉ website phải bắt đầu bằng https://');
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
