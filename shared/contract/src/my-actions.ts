import { BILL_PAYMENTS_PATH, BILL_WORK_PATH } from './finance-paths.js';
import { formatMoney } from './money.js';

/**
 * "Việc của bạn" (Plan CN 1): everything waiting on the signed-in member, in one list, each line saying what to do
 * and with a button that does it. Gathered by the server in one read (getMyActions), ordered here, pure and tested.
 */
export type MyActionKind = 'pay' | 'confirm' | 'approve' | 'reimburse' | 'task' | 'review' | 'ack' | 'event' | 'bank' | 'mail-approval';

export interface MyAction {
  /** Stable per item, for React keys and tests. */
  id: string;
  kind: MyActionKind;
  title: string;
  detail: string;
  /** In-app path where it is done. */
  link: string;
  /** The button's words. */
  action: string;
  /** YYYY-MM-DD when it has one. */
  due: string | null;
  /** 2 overdue or to do now, 1 due within two days, 0 later. */
  urgency: 0 | 1 | 2;
}

/** What the server read, as plain facts. */
export interface MyActionFacts {
  today: string;
  /** Unpaid shares grouped by who fronted them. */
  owed: Array<{ payerName: string; total: number; count: number; due: string }>;
  /** Shares reported as paid, waiting for the caller (the payer) to confirm. */
  toConfirm: number;
  /** Khoản waiting for approval (holders of bills.approve). */
  toApprove: number;
  /** Reimbursements to pay back (holders of fund.pay). */
  toReimburse: number;
  /** The caller's unfinished tasks with a due date within two days or past. */
  tasks: Array<{ publicId: string; title: string; projectName: string; due: string | null; returned: boolean }>;
  /** Tasks submitted for review in projects the caller manages. */
  toReview: number;
  reviewPublicId?: string | null;
  /** Announcements asking the caller to confirm they read them. */
  toAck: number;
  toApproveMail?: number;
  /** Events the caller is invited to in the next seven days. */
  events: Array<{ title: string; startsAt: string; location: string }>;
  /** The caller's bank account is incomplete (they cannot create or front a khoản). */
  bankMissing: boolean;
}

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const dm = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

function dueUrgency(due: string, today: string): 0 | 1 | 2 {
  if (due < today) return 2;
  return due <= addDays(today, 2) ? 1 : 0;
}

function dueWords(due: string, today: string): string {
  if (due < today) return `Quá hạn từ ${dm(due)}`;
  if (due === today) return 'Hạn hôm nay';
  if (due === addDays(today, 1)) return 'Hạn ngày mai';
  return `Hạn ${dm(due)}`;
}

/** The list, most pressing first (overdue and to do now, then due soon, then the rest), nearest due first within each. */
export function buildMyActions(f: MyActionFacts): MyAction[] {
  const out: MyAction[] = [];
  for (const o of f.owed) {
    out.push({
      id: `pay:${o.payerName}`, kind: 'pay',
      title: `Chuyển ${formatMoney(o.total)} cho ${o.payerName}`,
      detail: `${o.count} khoản. ${dueWords(o.due, f.today)}.`,
      link: BILL_PAYMENTS_PATH, action: 'Chuyển khoản', due: o.due, urgency: dueUrgency(o.due, f.today),
    });
  }
  if (f.toConfirm > 0) {
    out.push({ id: 'confirm', kind: 'confirm', title: `${f.toConfirm} người báo đã chuyển tiền cho bạn`, detail: 'Kiểm tra tài khoản rồi xác nhận đã nhận.', link: BILL_WORK_PATH, action: 'Xác nhận', due: null, urgency: 2 });
  }
  if (f.toApprove > 0) {
    out.push({ id: 'approve', kind: 'approve', title: `${f.toApprove} khoản chờ bạn duyệt`, detail: 'Khoản chỉ được chia tiền sau khi duyệt.', link: BILL_WORK_PATH, action: 'Duyệt', due: null, urgency: 2 });
  }
  if (f.toReimburse > 0) {
    out.push({ id: 'reimburse', kind: 'reimburse', title: `${f.toReimburse} khoản quỹ cần hoàn tiền`, detail: 'Chuyển tiền cho người đã ứng rồi gửi minh chứng.', link: BILL_WORK_PATH, action: 'Hoàn tiền', due: null, urgency: 2 });
  }
  for (const t of f.tasks) {
    out.push({
      id: `task:${t.publicId}`, kind: 'task',
      title: t.returned ? `Sửa lại việc bị trả: ${t.title}` : t.title,
      detail: t.due ? `${t.projectName}. ${dueWords(t.due, f.today)}.` : t.projectName,
      link: `/tasks?task=${t.publicId}`, action: 'Mở việc', due: t.due, urgency: t.returned ? 2 : t.due ? dueUrgency(t.due, f.today) : 0,
    });
  }
  if (f.toReview > 0) {
    out.push({ id: 'review', kind: 'review', title: `${f.toReview} việc chờ bạn duyệt`, detail: 'Người làm đã gửi việc, chờ bạn xem và duyệt hoặc trả lại.', link: f.reviewPublicId ? `/tasks?task=${f.reviewPublicId}` : '/tasks', action: 'Xem việc', due: null, urgency: 1 });
  }
  if (f.toAck > 0) {
    out.push({ id: 'ack', kind: 'ack', title: `${f.toAck} thông báo cần bạn xác nhận đã đọc`, detail: 'Đọc hết nội dung rồi bấm Xác nhận đã đọc.', link: '/notifications', action: 'Đọc', due: null, urgency: 1 });
  }
  if ((f.toApproveMail ?? 0) > 0) {
    out.push({ id: 'mail-approval', kind: 'mail-approval', title: `${f.toApproveMail} đợt gửi mail chờ duyệt`, detail: 'Kiểm tra nội dung và người nhận trước khi quyết định.', link: '/mail?status=approval', action: 'Xem đợt gửi', due: null, urgency: 2 });
  }
  for (const e of f.events) {
    const day = e.startsAt.slice(0, 10);
    out.push({
      id: `event:${e.startsAt}:${e.title}`, kind: 'event', title: e.title,
      detail: `${day === f.today ? 'Hôm nay' : dm(day)} lúc ${e.startsAt.slice(11, 16)}${e.location ? `, ${e.location}` : ''}. Nhớ quét mã QR điểm danh.`,
      link: '/home?focus=upcoming', action: 'Xem lịch', due: day, urgency: day === f.today ? 1 : 0,
    });
  }
  if (f.bankMissing) {
    out.push({ id: 'bank', kind: 'bank', title: 'Thêm tài khoản ngân hàng nhận tiền', detail: 'Cần có trước khi bạn tạo hay ứng tiền cho một khoản.', link: '/home?settings=bank', action: 'Thêm', due: null, urgency: 0 });
  }
  return out.sort((a, b) => b.urgency - a.urgency || (a.due ?? '9999').localeCompare(b.due ?? '9999'));
}
