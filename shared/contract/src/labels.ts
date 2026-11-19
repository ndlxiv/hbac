import type { AttendanceStatus } from './events.js';
import type { CampaignStatus, RecipientStatus } from './mail.js';
import type { BillKind, BillStatus, PaidStatus } from './types.js';

/**
 * Every status a person reads, in one place (Plan BE, decided 27/10/2026): screens, server messages, mail titles and
 * in-app notifications take their words from here, so one state is never called two names. Words only: how a screen
 * colours them stays with the screen. docs/wording.md has the table these come from.
 */

/** A khoản shared among members. */
export const BILL_STATUS_LABEL: Record<BillStatus, string> = {
  PENDING_APPROVAL: 'Chờ duyệt',
  OPEN: 'Đang thu',
  DONE: 'Đã thu đủ',
  REJECTED: 'Bị từ chối',
  CANCELLED: 'Đã huỷ',
};

/** A reimbursement from the club fund: the same, but its money goes the other way. */
export const REIMBURSE_STATUS_LABEL: Record<BillStatus, string> = {
  ...BILL_STATUS_LABEL,
  OPEN: 'Chờ hoàn ứng',
  DONE: 'Đã hoàn ứng',
};

export const billStatusLabel = (kind: BillKind, status: BillStatus): string =>
  (kind === 'reimburse' ? REIMBURSE_STATUS_LABEL : BILL_STATUS_LABEL)[status] ?? status;

/** One person's share of a khoản (the payer reads "Chờ xác nhận" as: they said they paid, I have not confirmed). */
export const SHARE_STATUS_LABEL: Record<PaidStatus, string> = {
  PAID: 'Đã thanh toán',
  PENDING: 'Chờ xác nhận',
  UNPAID: 'Chưa thanh toán',
};

/** A member: still in the club, left it, or kept from signing in. */
export type MemberStateKey = 'active' | 'alumni' | 'locked';
export const MEMBER_STATE_LABEL: Record<MemberStateKey, string> = {
  active: 'Đang hoạt động',
  alumni: 'Cựu thành viên',
  locked: 'Bị khoá',
};

/** Someone's attendance at an event. */
export const ATTENDANCE_LABEL: Record<AttendanceStatus, string> = {
  present: 'Có mặt',
  late: 'Muộn',
  absent: 'Vắng',
};

/** A mail campaign. */
export const CAMPAIGN_STATUS_LABEL: Record<CampaignStatus, string> = {
  draft: 'Nháp',
  sending: 'Đang gửi',
  paused: 'Tạm dừng',
  done: 'Đã gửi xong',
};

/** One recipient of a campaign. */
export const RECIPIENT_STATUS_LABEL: Record<RecipientStatus, string> = {
  held: 'Chưa gửi',
  pending: 'Chờ gửi',
  sent: 'Đã gửi',
  failed: 'Lỗi',
};
