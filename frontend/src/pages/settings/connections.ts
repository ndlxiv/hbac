import type { WebhookChannel, WebhookProvider } from '@hbac/contract';

/**
 * Kết nối (Plan DW): the rows of Cài đặt → Kết nối, after Kaneo's Integrations. Each is a service HBAC is joined to;
 * the address holds the open one (`?settings=connections&connect=discord`).
 */
export type ConnectionId = 'email' | 'google' | 'ntfy' | 'discord' | 'telegram' | 'webhook';

export interface Connection {
  id: ConnectionId;
  label: string;
  /** What it does for the club, one line. */
  about: string;
  /** The outside channel's provider, for the four that are channels. */
  provider?: WebhookProvider;
}

export const CONNECTIONS: readonly Connection[] = [
  { id: 'email', label: 'Email gửi đi', about: 'Tài khoản gửi mail của CLB và nhận phản hồi.' },
  { id: 'google', label: 'Google Sheets', about: 'Đọc danh sách và câu trả lời từ Google Sheets.' },
  { id: 'ntfy', label: 'ntfy', about: 'Đẩy thông báo của CLB tới app ntfy.', provider: 'ntfy' },
  { id: 'discord', label: 'Discord', about: 'Gửi thông báo vào một kênh Discord.', provider: 'discord' },
  { id: 'telegram', label: 'Telegram', about: 'Gửi thông báo vào một nhóm Telegram.', provider: 'telegram' },
  { id: 'webhook', label: 'Webhook', about: 'Gửi thông báo tới một địa chỉ bất kỳ, kèm chữ ký.', provider: 'generic' },
];

/** The service an address names; anything else is the list. */
export function connectionOf(id: string | null): Connection | null {
  return CONNECTIONS.find((c) => c.id === id) ?? null;
}

export type ConnectionTone = 'ok' | 'warn' | 'error' | 'off' | 'wait';

/** How a service stands, in words (a dot beside them is never the only sign) and the button it offers. */
export interface ConnectionState {
  tone: ConnectionTone;
  text: string;
  action: 'Kết nối' | 'Cấu hình';
}

const WAIT: ConnectionState = { tone: 'wait', text: 'Đang kiểm tra', action: 'Cấu hình' };
const NONE: ConnectionState = { tone: 'off', text: 'Chưa kết nối', action: 'Kết nối' };

/** From the sending accounts (`listMailAccounts`): any account set up and on is a connection. */
export function emailState(accounts: ReadonlyArray<{ configured: boolean; enabled?: boolean }> | undefined): ConnectionState {
  if (!accounts) return WAIT;
  const set = accounts.filter((a) => a.configured);
  if (set.length === 0) return NONE;
  if (set.every((a) => a.enabled === false)) return { tone: 'warn', text: 'Đang tắt', action: 'Cấu hình' };
  return { tone: 'ok', text: 'Đã kết nối', action: 'Cấu hình' };
}

/** From Google's own status (`getGoogleSettings.source`: 'none' until a key is saved). */
export function googleState(source: string | undefined): ConnectionState {
  if (source === undefined) return WAIT;
  return source === 'none' ? NONE : { tone: 'ok', text: 'Đã kết nối', action: 'Cấu hình' };
}

/** From the club's channels of one provider: a problem outranks the count, and a channel the system switched off is one. */
export function channelState(channels: ReadonlyArray<Pick<WebhookChannel, 'enabled' | 'disabledReason' | 'lastError'>> | undefined): ConnectionState {
  if (!channels) return WAIT;
  if (channels.length === 0) return NONE;
  if (channels.some((c) => c.disabledReason || c.lastError)) return { tone: 'error', text: 'Có lỗi', action: 'Cấu hình' };
  const on = channels.filter((c) => c.enabled).length;
  if (on === 0) return { tone: 'warn', text: channels.length === 1 ? '1 kênh, đang tắt' : `${channels.length} kênh, đang tắt`, action: 'Cấu hình' };
  return { tone: 'ok', text: `${channels.length} kênh`, action: 'Cấu hình' };
}
