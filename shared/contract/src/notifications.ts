/**
 * Per-member notifications.
 *
 * Two sources feed one inbox per member: events the system raises (a bill you
 * owe on opened, a payment you claimed was confirmed…) and announcements a
 * member holding `notifications.send` writes by hand.
 */

export type NotificationKind =
  | 'BILL_NEW'
  | 'BILL_PENDING_APPROVAL'
  | 'BILL_APPROVED'
  | 'BILL_REJECTED'
  | 'BILL_CHANGED'
  | 'BILL_CANCELLED'
  | 'BILL_MAIL_FAILED'
  | 'CAMPAIGN_NOT_STARTED'
  | 'MAIL_REPLY'
  | 'PAYMENT_CLAIMED'
  | 'PAYMENT_APPROVED'
  | 'PAYMENT_REJECTED'
  | 'PAYMENT_SETTLED'
  | 'PAYMENT_UNSETTLED'
  | 'DEBT_REMINDER'
  | 'ANNOUNCEMENT'
  | 'ROLE_GRANTED'
  | 'ROLE_REVOKED'
  | 'GEN_STARTED'
  | 'MEMBER_LEFT'
  | 'MEMBER_RETURNED'
  | 'TASK_ASSIGNED'
  | 'TASK_COMMENT'
  | 'TASK_SUBMITTED'
  | 'TASK_APPROVED'
  | 'TASK_RETURNED'
  | 'TASK_DUE'
  | 'TASK_UPDATED'
  | 'PROJECT_ADDED'
  | 'REIMBURSE_TO_PAY'
  | 'REIMBURSED'
  /** Plan AR: an approver opened a khoản that benefits them; the other approvers are told. */
  | 'BILL_SELF_APPROVED'
  /** Plan AR: an approver recorded a share for a payer whose account is locked. */
  | 'SETTLED_ON_BEHALF'
  /** Plan AR: a paid-back reimbursement was taken back within 24 hours. */
  | 'UNREIMBURSED';

export interface AppNotification {
  id: number;
  kind: NotificationKind;
  title: string;
  body: string;
  /** In-app path to open, always starting with a single "/". */
  link: string | null;
  createdAt: string;
  read: boolean;
  /** When it was read (ISO, +07:00); for an announcement that asked for it, when it was confirmed. */
  readAt: string | null;
  /** An announcement that asked for confirmation: only its own button reads it ("mark all" and opening skip it). */
  requiresAck: boolean;
}

export interface NotificationFilter {
  /** Return items older than this id: keyset pagination, newest first. */
  before?: number;
  unreadOnly?: boolean;
  /** Server clamps to 1..50. */
  limit?: number;
}

export interface NotificationPage {
  items: AppNotification[];
  unread: number;
  hasMore: boolean;
}

/** Who a hand-written announcement goes to. Resolved to members at send time. */
export type Audience =
  | { kind: 'all' }
  | { kind: 'members'; memberIds: string[] }
  | { kind: 'roles'; roleIds: number[] }
  /** Members of these Ban (Plan AL): a way to reach a group quickly, never a permission. */
  | { kind: 'teams'; teamIds: number[] };

export interface AnnouncementInput {
  title: string;
  body: string;
  audience: Audience;
  /** Ask for confirmation: only opening it or confirming it counts as read. */
  requireAck?: boolean;
  /** Also email every recipient (sent in rounds by emailAnnouncement). */
  sendEmail?: boolean;
}

/** Email progress of one announcement; null on Announcement when it was not emailed. */
export interface AnnouncementEmail {
  sent: number;
  failed: number;
  pending: number;
}

/** One round of emailAnnouncement. */
export interface EmailRound extends AnnouncementEmail {
  /** Why sending stopped with people still pending (no mail settings, daily quota); null otherwise. */
  stopped: string | null;
}

export interface Announcement {
  id: number;
  title: string;
  body: string;
  audience: Audience;
  /** Human description of the audience, e.g. "Vai trò: Thủ quỹ". */
  audienceLabel: string;
  /** Members it was delivered to. Fixed at send time. */
  recipientCount: number;
  /** How many of those have read it. */
  readCount: number;
  requireAck: boolean;
  email: AnnouncementEmail | null;
  createdById: string;
  createdByName: string;
  createdAt: string;
}

/**
 * Accepts only an in-app path: a single leading slash, no scheme, no "//".
 * Anything else becomes null rather than a link someone could be sent through.
 */
export function safeInternalLink(raw: unknown): string | null {
  const s = String(raw ?? '').trim();
  if (!s.startsWith('/') || s.startsWith('//') || s.startsWith('/\\')) return null;
  // eslint-disable-next-line no-control-regex -- control characters are what this matches, on purpose
  if (/[\s\u0000-\u001f]/.test(s)) return null;
  return s;
}

/** One recipient of an announcement, for the sender's read list. */
export interface ReceiptRow {
  memberId: string;
  fullName: string;
  genName: string | null;
  /** ISO time it was read; null while unread. */
  readAt: string | null;
}

export interface AnnouncementReceipts {
  announcementId: number;
  /** Most recent reader first. */
  read: ReceiptRow[];
  /** By name. */
  unread: ReceiptRow[];
}
