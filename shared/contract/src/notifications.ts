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
  | 'UNREIMBURSED'
  /** Plan CN 2: an event was created for the member, moved or renamed, or cancelled. */
  | 'EVENT_NEW'
  | 'EVENT_CHANGED'
  | 'EVENT_CANCELLED'
  /** Plan DI F: the day-before reminder of an event the member is invited to. */
  | 'EVENT_REMINDER'
  /** Plan CN 2: someone else marked the member present, or took the mark back. */
  | 'ATTENDANCE_CHANGED'
  /** Plan CN 2: a khoản the member was on was deleted for good by an administrator. */
  | 'BILL_DELETED'
  /** Plan CN 2: the member was moved into a Ban or taken out of one. */
  | 'TEAM_MOVED'
  /** Plan CN 2: an article scheduled by the member went up. */
  | 'POST_PUBLISHED'
  | 'DOC_UPDATED'
  | 'MAIL_FORM_ISSUE'
  /** Plan CN 2: a mail campaign finished, or paused (failures, quota, budget). */
  | 'CAMPAIGN_DONE'
  | 'CAMPAIGN_PAUSED'
  // Plan CL 5: a campaign waiting for approval, approved, refused; an approver who sent their own.
  | 'CAMPAIGN_PENDING'
  | 'CAMPAIGN_APPROVED'
  | 'CAMPAIGN_REJECTED'
  | 'CAMPAIGN_SELF_SENT';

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

// --- Notifications by mail (Plan CL 3, 27/11/2026) --------------------------------------------------------------

/** What a member may turn off, by group, in Cài đặt → Thông báo. */
export type MailGroup = 'money' | 'tasks' | 'roles' | 'club';
export const MAIL_GROUPS: readonly MailGroup[] = ['money', 'tasks', 'roles', 'club'];
export const MAIL_GROUP_LABEL: Record<MailGroup, { title: string; about: string }> = {
  money: { title: 'Tiền', about: 'Khoản chờ bạn duyệt, xác nhận hay từ chối thanh toán, hoàn tiền.' },
  tasks: { title: 'Công việc', about: 'Được giao việc, việc sắp đến hạn, việc bị trả lại, được thêm vào dự án.' },
  roles: { title: 'Vai trò và gen', about: 'Được cấp hoặc thôi giữ một vai trò.' },
  club: { title: 'Thông báo CLB', about: 'Thông báo người gửi chọn "Gửi kèm email".' },
};

/** The kinds that may go by mail, each in its group and named for the administrator's list. */
export const MAILABLE_KINDS: Partial<Record<NotificationKind, { group: MailGroup; label: string }>> = {
  BILL_PENDING_APPROVAL: { group: 'money', label: 'Khoản chờ duyệt (gửi người duyệt)' },
  PAYMENT_CLAIMED: { group: 'money', label: 'Có người báo đã chuyển tiền (gửi người ứng)' },
  PAYMENT_APPROVED: { group: 'money', label: 'Người ứng xác nhận đã nhận tiền' },
  PAYMENT_REJECTED: { group: 'money', label: 'Người ứng báo chưa nhận được tiền' },
  PAYMENT_SETTLED: { group: 'money', label: 'Người ứng ghi đã nhận tiền mặt' },
  PAYMENT_UNSETTLED: { group: 'money', label: 'Người ứng thu hồi xác nhận' },
  REIMBURSE_TO_PAY: { group: 'money', label: 'Khoản quỹ cần hoàn (gửi người chi quỹ)' },
  REIMBURSED: { group: 'money', label: 'Quỹ đã hoàn tiền cho bạn' },
  TASK_ASSIGNED: { group: 'tasks', label: 'Được giao việc' },
  TASK_DUE: { group: 'tasks', label: 'Việc sắp đến hạn' },
  TASK_RETURNED: { group: 'tasks', label: 'Việc bị trả lại' },
  TASK_SUBMITTED: { group: 'tasks', label: 'Việc gửi chờ duyệt (gửi người quản lý)' },
  PROJECT_ADDED: { group: 'tasks', label: 'Được thêm vào dự án' },
  ROLE_GRANTED: { group: 'roles', label: 'Được cấp vai trò' },
  ROLE_REVOKED: { group: 'roles', label: 'Thôi giữ vai trò' },
  ANNOUNCEMENT: { group: 'club', label: 'Thông báo CLB có "Gửi kèm email"' },
  EVENT_NEW: { group: 'club', label: 'Sự kiện mới (gửi người được mời)' },
  EVENT_CHANGED: { group: 'club', label: 'Sự kiện đổi giờ hoặc địa điểm (gửi người được mời)' },
  EVENT_CANCELLED: { group: 'club', label: 'Sự kiện bị huỷ (gửi người được mời)' },
  EVENT_REMINDER: { group: 'club', label: 'Nhắc trước sự kiện (gửi người được mời)' },
  ATTENDANCE_CHANGED: { group: 'club', label: 'Được điểm danh hộ hoặc bị bỏ điểm danh' },
  BILL_DELETED: { group: 'money', label: 'Khoản bị xoá hẳn (gửi người trong khoản)' },
  TEAM_MOVED: { group: 'club', label: 'Được chuyển vào ban hoặc bỏ khỏi ban' },
  MAIL_FORM_ISSUE: { group: 'club', label: 'Form tự động có địa chỉ hoặc thư bị lỗi' },
  DOC_UPDATED: { group: 'club', label: 'Tài liệu mới hoặc được cập nhật' },
  POST_PUBLISHED: { group: 'club', label: 'Bài hẹn giờ đã đăng (gửi người viết)' },
  CAMPAIGN_DONE: { group: 'club', label: 'Đợt gửi mail đã xong (gửi người tạo)' },
  CAMPAIGN_PAUSED: { group: 'club', label: 'Đợt gửi mail tạm dừng (gửi người tạo)' },
  CAMPAIGN_PENDING: { group: 'club', label: 'Đợt gửi mail chờ duyệt (gửi người duyệt)' },
  CAMPAIGN_APPROVED: { group: 'club', label: 'Đợt gửi mail được duyệt (gửi người soạn)' },
  CAMPAIGN_REJECTED: { group: 'club', label: 'Đợt gửi mail bị từ chối (gửi người soạn)' },
  CAMPAIGN_SELF_SENT: { group: 'club', label: 'Người duyệt tự gửi đợt của mình (gửi người duyệt khác)' },
};

/** Chosen 27/11/2026: what goes by mail until an administrator changes it (Cài đặt → Thông báo tự động). */
export const DEFAULT_MAILED_KINDS: readonly NotificationKind[] = [
  'BILL_PENDING_APPROVAL', 'PAYMENT_CLAIMED', 'PAYMENT_APPROVED', 'PAYMENT_REJECTED', 'PAYMENT_SETTLED', 'PAYMENT_UNSETTLED',
  'REIMBURSE_TO_PAY', 'REIMBURSED', 'TASK_ASSIGNED', 'TASK_DUE', 'TASK_RETURNED', 'PROJECT_ADDED', 'ROLE_GRANTED', 'ROLE_REVOKED',
  'EVENT_REMINDER',
];

/** The system_config key holding the administrator's choice: kinds joined by commas; '' or absent: the defaults. */
export const MAIL_NOTIFY_KEY = 'MAIL_NOTIFY_KINDS';
/** Stored when the administrator turned every kind off ('' means the defaults). */
export const MAIL_NOTIFY_NONE = 'none';

/** The kinds that go by mail, from the stored value; unknown names are dropped. Announcements follow their sender's tick. */
export function mailedKinds(stored: string | null | undefined): NotificationKind[] {
  const s = String(stored ?? '').trim();
  if (!s) return [...DEFAULT_MAILED_KINDS];
  if (s === MAIL_NOTIFY_NONE) return [];
  return [...new Set(s.split(',').map((k) => k.trim()))].filter((k): k is NotificationKind => k in MAILABLE_KINDS && k !== 'ANNOUNCEMENT');
}

/** The value to store for a choice of kinds. */
export function storeMailedKinds(kinds: readonly string[]): string {
  const clean = [...new Set(kinds)].filter((k) => k in MAILABLE_KINDS && k !== 'ANNOUNCEMENT');
  return clean.length ? clean.join(',') : MAIL_NOTIFY_NONE;
}

/** A member's groups turned off, from the stored column. */
export function mailOff(stored: string | null | undefined): MailGroup[] {
  return String(stored ?? '').split(',').map((g) => g.trim()).filter((g): g is MailGroup => (MAIL_GROUPS as readonly string[]).includes(g));
}

/** Whether this member gets this kind by mail, given what they turned off. */
export function memberWantsMail(kind: NotificationKind, off: readonly MailGroup[]): boolean {
  const group = MAILABLE_KINDS[kind]?.group;
  return group ? !off.includes(group) : true;
}
