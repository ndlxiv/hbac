import type { NotificationKind } from './notifications.js';

/**
 * Plan DV: some of the club's notifications are also pushed to a chat channel (ntfy, Discord, Telegram or a generic
 * webhook), one message per event for each channel, never one per recipient. Send only: nothing here opens a door into
 * the Worker. A club channel carries no personal data, so only the kinds in CLUB_WEBHOOK_KINDS ever leave.
 */

export const WEBHOOK_PROVIDERS = ['ntfy', 'discord', 'telegram', 'generic'] as const;
export type WebhookProvider = (typeof WEBHOOK_PROVIDERS)[number];

export const WEBHOOK_PROVIDER_LABEL: Record<WebhookProvider, string> = {
  ntfy: 'ntfy',
  discord: 'Discord',
  telegram: 'Telegram',
  generic: 'Webhook chung',
};

export type WebhookKindGroup = 'news' | 'work';

export interface WebhookKindInfo {
  group: WebhookKindGroup;
  /** The kinds of the "news" group carry the text (cut at WEBHOOK_BODY_MAX); a "work" kind only its title and link. */
  withBody: boolean;
  /** The kinds whose app title names an amount or a person: the channel gets this fixed title instead. */
  fixedTitle?: string;
  label: string;
  /** The news kinds go out only when the whole club is the audience; a work kind is for whoever must act. */
  needsClubAudience: boolean;
}

export const WEBHOOK_BODY_MAX = 300;

/**
 * The only kinds that may leave for a club channel, fixed here and held by a test. Anything sent to one person
 * (a payment, a role, an assignment) is not in the table and so never goes out.
 */
export type WebhookKind = Extract<
  NotificationKind,
  'ANNOUNCEMENT' | 'EVENT_NEW' | 'EVENT_CHANGED' | 'EVENT_CANCELLED' | 'EVENT_REMINDER' | 'DOC_UPDATED' | 'BILL_PENDING_APPROVAL' | 'REIMBURSE_TO_PAY' | 'TASK_SUBMITTED' | 'CAMPAIGN_PENDING'
>;

export const CLUB_WEBHOOK_KINDS: Record<WebhookKind, WebhookKindInfo> = {
  ANNOUNCEMENT: { group: 'news', withBody: true, label: 'Thông báo của CLB', needsClubAudience: true },
  EVENT_NEW: { group: 'news', withBody: true, label: 'Sự kiện mới', needsClubAudience: true },
  EVENT_CHANGED: { group: 'news', withBody: true, label: 'Sự kiện đổi lịch', needsClubAudience: true },
  EVENT_CANCELLED: { group: 'news', withBody: true, label: 'Sự kiện bị huỷ', needsClubAudience: true },
  EVENT_REMINDER: { group: 'news', withBody: true, label: 'Nhắc sự kiện', needsClubAudience: true },
  DOC_UPDATED: { group: 'news', withBody: true, label: 'Tài liệu mới hoặc cập nhật', needsClubAudience: true },
  BILL_PENDING_APPROVAL: { group: 'work', withBody: false, fixedTitle: 'Có khoản chờ duyệt', label: 'Khoản chờ duyệt', needsClubAudience: false },
  REIMBURSE_TO_PAY: { group: 'work', withBody: false, fixedTitle: 'Có khoản chờ hoàn tiền', label: 'Khoản cần hoàn tiền', needsClubAudience: false },
  TASK_SUBMITTED: { group: 'work', withBody: false, fixedTitle: 'Có việc chờ duyệt', label: 'Việc chờ duyệt', needsClubAudience: false },
  CAMPAIGN_PENDING: { group: 'work', withBody: false, fixedTitle: 'Có đợt gửi mail chờ duyệt', label: 'Đợt gửi mail chờ duyệt', needsClubAudience: false },
};

export const WEBHOOK_KINDS = Object.keys(CLUB_WEBHOOK_KINDS) as WebhookKind[];
export const WEBHOOK_GROUP_LABEL: Record<WebhookKindGroup, string> = { news: 'Tin CLB', work: 'Việc chờ xử lý' };

export const isWebhookKind = (kind: string): kind is WebhookKind => Object.prototype.hasOwnProperty.call(CLUB_WEBHOOK_KINDS, kind);

/** The parts of a channel's address that are not secret. Which fields count depends on the provider. */
export interface WebhookTarget {
  /** ntfy: the server, e.g. https://ntfy.sh */
  origin?: string;
  /** ntfy: the topic */
  topic?: string;
  /** Telegram: the group's id */
  chatId?: string;
  /** Telegram or Discord: a thread inside the channel */
  threadId?: string;
  /** Generic webhook: where to POST */
  url?: string;
}

/**
 * The server an ntfy address names, written one way (lower case, no trailing slash, no default port), or '' when it is
 * not an address. Two channel forms with the same value talk to the same server (Plan DX 1).
 */
export function ntfyServer(origin: string | null | undefined): string {
  try {
    return new URL(String(origin ?? '').trim()).origin;
  } catch {
    return '';
  }
}

export const WEBHOOK_NAME_MAX = 80;
/** ntfy topics: letters, digits, underscore and dash. */
export const NTFY_TOPIC_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export interface WebhookChannel {
  id: number;
  name: string;
  provider: WebhookProvider;
  target: WebhookTarget;
  /** The secret is never sent back: only whether one is saved and its last 4 characters. */
  hasSecret: boolean;
  secretTail: string;
  kinds: WebhookKind[];
  enabled: boolean;
  /** Why the system switched it off by itself, in words. */
  disabledReason: string | null;
  failures: number;
  /** ISO with +07:00 */
  lastSentAt: string | null;
  lastError: string | null;
  /** Messages waiting to go out. */
  pending: number;
}

export interface WebhookChannelInput {
  /** Set to change a channel; absent to create one. */
  id?: number;
  name: string;
  provider: WebhookProvider;
  target: WebhookTarget;
  /** Left empty on an existing channel, the saved secret stays. */
  secret?: string;
  kinds: WebhookKind[];
  enabled: boolean;
}

export interface WebhookChannelList {
  channels: WebhookChannel[];
  /** False when the deployment has no CONFIG_ENCRYPTION_KEY: a secret cannot be saved. */
  canStore: boolean;
  /** The switch of the whole feature (system_config WEBHOOKS_ENABLED). */
  enabled: boolean;
}

export interface WebhookTestResult {
  ok: boolean;
  /** In Vietnamese, with no token or address in it. */
  error: string | null;
}

export interface TelegramChat {
  chatId: string;
  title: string;
  type: string;
  threadIds: string[];
}

/** What findTelegramChats and a test send read: the form as it stands, with the saved secret when the field is empty. */
export type WebhookDraft = Pick<WebhookChannelInput, 'id' | 'provider' | 'target' | 'secret'> & Partial<Pick<WebhookChannelInput, 'name' | 'kinds' | 'enabled'>>;
