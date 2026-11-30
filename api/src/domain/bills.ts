import { bankComplete, splitEqually, vnDate, vnMs, type BillAction, type BillActionResult, type CreateBillInput, type CreateBillResult, type Me, type ClubBill, type MyCreatedBill, formatMoney } from '@hbac/contract';
import { getConfigValue } from '../db/config';
import { failedMailCounts, queueNoticeStatement } from './bill-mail';
import { billOpened, billPendingApproval, billSelfApproved } from './events';
import { ineligibleForNewBill } from './membership';
import { can } from './rbac';
import { logEvent } from '../db/log';
import type { BillRow } from '../db/types';
import type { Env } from '../env';
import { transferContent } from '../lib/qr';
import { badRequest, forbidden, notFound, fieldError } from '../lib/errors';
import { isCalendarDate } from './task-rules';

/*
 * NOTE ON QR CODES: the VietQR url is derived at read time (see domain/queries)
 * rather than stored on the split row. The old schema had a QR_URL column, but
 * the url embeds the payer's bank account — so once a payer corrected their
 * account number, every previously stored QR kept pointing at the old one.
 * Deriving it means it is always current.
 */

/** Lives in the contract so the create-bill screen previews the same shares. */
export { splitEqually };

interface MemberRowForBill {
  id: number;
  full_name: string;
  bank_code: string;
  bank_number: string;
  bank_owner: string;
  status: string;
  active: number;
}

/** A bill's optional link: an existing event or project, never both. */
export async function checkTag(env: Env, eventRaw: unknown, projectRaw: unknown): Promise<{ eventId: number | null; projectId: number | null }> {
  const eventId = eventRaw == null || eventRaw === '' ? null : Number(eventRaw);
  const projectId = projectRaw == null || projectRaw === '' ? null : Number(projectRaw);
  if (eventId !== null && projectId !== null) throw fieldError('tag', 'Chỉ gắn khoản với một sự kiện hoặc một dự án.');
  if (eventId !== null) {
    if (!Number.isInteger(eventId) || !(await env.DB.prepare('SELECT 1 FROM events WHERE id = ?').bind(eventId).first())) throw fieldError('tag', 'Sự kiện không tồn tại.');
  }
  if (projectId !== null) {
    if (!Number.isInteger(projectId) || !(await env.DB.prepare('SELECT 1 FROM projects WHERE id = ?').bind(projectId).first())) throw fieldError('tag', 'Dự án không tồn tại.');
  }
  return { eventId, projectId };
}

export const BILL_DESCRIPTION_MAX = 500;

/**
 * A bill's description and date, or throws. The date is a real calendar day
 * 'YYYY-MM-DD': it drives days overdue, reminders and the monthly figures, so
 * anything else stored there would silently break them.
 */
export function sanitizeBillBasics(descriptionRaw: unknown, dateRaw: unknown): { description: string; date: string } {
  const description = String(descriptionRaw ?? '').trim();
  const date = String(dateRaw ?? '').trim();
  if (!description) throw fieldError('description', 'Thiếu nội dung chi.');
  if (description.length > BILL_DESCRIPTION_MAX) throw fieldError('description', `Nội dung chi tối đa ${BILL_DESCRIPTION_MAX} ký tự.`);
  if (!date) throw fieldError('date', 'Thiếu ngày.');
  if (!isCalendarDate(date)) throw fieldError('date', 'Ngày không hợp lệ.');
  return { description, date };
}

/** Why a split cannot stand (Plan AR): someone with nothing to pay, or a negative share. Null when every share is above 0. */
export function zeroShareProblem(amounts: ReadonlyMap<string, number>): string | null {
  const values = [...amounts.values()];
  if (values.some((v) => v < 0)) return 'Số tiền chia không được âm.';
  if (values.some((v) => v === 0)) return 'Mỗi người trong khoản phải chia một số tiền lớn hơn 0 đ.';
  return null;
}

export interface PayerRow {
  full_name: string;
  status: string;
  active: number;
  bank_code: string | null;
  bank_number: string | null;
  bank_owner: string | null;
}

/** The payer is who everyone on the bill transfers to: without a complete account the QR codes lead nowhere. */
export function assertPayerBank(payer: PayerRow): void {
  if (!bankComplete({ bankCode: payer.bank_code, bankNumber: payer.bank_number, bankOwner: payer.bank_owner })) {
    throw fieldError('payer', `${payer.full_name} chưa cập nhật đủ tài khoản ngân hàng nên chưa đứng tên ứng tiền được.`);
  }
}

export async function createBill(env: Env, actor: Me, data: CreateBillInput): Promise<CreateBillResult> {
  const { description, date } = sanitizeBillBasics(data?.description, data?.date);
  const total = Math.round(Number(data?.totalAmount));
  // A reimbursement is owed by the club fund, not split among members.
  const kind = data?.kind === 'reimburse' ? 'reimburse' : 'split';
  const memberIds = kind === 'split' ? [...new Set((data?.selectedMembers ?? []).map(String))] : [];

  if (!Number.isFinite(total) || total <= 0) throw fieldError('amount', 'Số tiền phải lớn hơn 0.');
  if (kind === 'split' && memberIds.length === 0) throw fieldError('members', 'Chưa chọn thành viên nào.');
  if (!data?.paidByMemberId) throw fieldError('payer', 'Chưa chọn người ứng tiền.');

  const splitType = data.splitType === 2 ? 2 : 1;

  let amounts: Map<string, number>;
  if (splitType === 2) {
    amounts = new Map(memberIds.map((id) => [id, Math.round(Number(data.customAmounts?.[id]) || 0)]));
    const sum = [...amounts.values()].reduce((a, b) => a + b, 0);
    // Validated server-side now. The old frontend merely warned and let a
    // mismatched split through, so the books could not be reconciled.
    if (sum !== total) {
      throw fieldError('members', `Tổng chia (${formatMoney(sum)}) khác tổng khoản (${formatMoney(total)}).`);
    }
  } else {
    amounts = splitEqually(total, memberIds);
  }
  // Nobody is on a khoản for nothing (Plan AR): a share of 0 đ is a slip, and so is splitting less than 1 đ each.
  const zero = zeroShareProblem(amounts);
  if (zero) throw fieldError('members', zero);

  // Alumni still sign in to settle old bills, but do not start new ones.
  if (actor.status === 'alumni') throw badRequest('Cựu thành viên không tạo khoản mới được.');
  // Every transfer on a bill goes into a member's account: no bill until the creator's is set up.
  if (!bankComplete(actor)) throw badRequest('Cập nhật đủ tài khoản ngân hàng ở Cài đặt trước khi tạo khoản.');

  // Someone who could approve the bill anyway skips the queue. Not so for a
  // reimbursement: money leaves the club fund, so someone else always looks first.
  const status = kind === 'split' && can(actor, 'bills.approve') ? 'OPEN' : 'PENDING_APPROVAL';
  const club = await getConfigValue(env.DB, 'CLUB_NAME', 'HBAC');
  const tag = await checkTag(env, data?.eventId, data?.projectId);

  const { results: memberRows } = kind === 'reimburse' ? { results: [] as MemberRowForBill[] } : await env.DB.prepare(
    `SELECT id, full_name, bank_code, bank_number, bank_owner, status, active FROM members WHERE id IN (${memberIds.map(() => '?').join(',')})`,
  )
    .bind(...memberIds.map(Number))
    .all<MemberRowForBill>();

  if (memberRows.length !== memberIds.length) throw fieldError('members', 'Có thành viên không tồn tại.');
  const offBill = ineligibleForNewBill(memberRows);
  if (offBill.length > 0) throw fieldError('members', `Không thể thêm cựu thành viên hoặc tài khoản bị khoá vào khoản mới: ${offBill.join(', ')}.`);

  const payer = await env.DB.prepare('SELECT id, full_name, status, active, bank_code, bank_number, bank_owner FROM members WHERE id = ?')
    .bind(Number(data.paidByMemberId))
    .first<PayerRow & { id: number }>();
  if (!payer) throw fieldError('payer', 'Người ứng tiền không tồn tại.');

  // The same khoản twice by a double press or a second tab (Plan AR): the same creator, total and description within
  // five minutes is asked about once; the screen sends it again with allowDuplicate when the person means it.
  if (!data.allowDuplicate) {
    // Compared here, not in SQL: SQLite's lower() folds ASCII only, so "HỌP" and "họp" would differ.
    const same = (x: string) => x.trim().normalize('NFC').toLocaleLowerCase('vi');
    const { results: recent } = await env.DB.prepare(
      `SELECT id, description FROM bills WHERE created_by = ? AND total_amount = ?
         AND status NOT IN ('CANCELLED', 'REJECTED') AND created_at >= datetime('now', '+7 hours', '-5 minutes')`,
    ).bind(Number(actor.memberId), total).all<{ id: number; description: string }>();
    const twin = recent.find((r) => same(r.description) === same(description));
    if (twin) throw badRequest(`DUPLICATE_BILL #${twin.id}`);
  }
  if (ineligibleForNewBill([payer]).length > 0) throw fieldError('payer', `${payer.full_name} không còn là thành viên nên không ứng tiền cho khoản mới được.`);
  assertPayerBank(payer);

  const billInsert = await env.DB.prepare(
    // Owed from the moment it opens (Plan AR): now for one that opens at once, at approval for one that waits.
    `INSERT INTO bills (description, total_amount, paid_by_member_id, split_type, bill_date, status, created_by, kind, event_id, project_id, opened_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CASE WHEN ? = 'OPEN' THEN datetime('now', '+7 hours') END)`,
  )
    .bind(description, total, Number(data.paidByMemberId), splitType, date, status, Number(actor.memberId), kind, tag.eventId, tag.projectId, status)
    .run();

  const billId = Number(billInsert.meta.last_row_id);

  const nameById = new Map(memberRows.map((r) => [String(r.id), r.full_name]));

  /**
   * All splits in one atomic batch. On Sheets this was a loop of appendRow
   * calls guarded by LockService, and a failure part-way left a bill with some
   * of its splits — the "orphan bill" in the roadmap. D1 either writes them all
   * or none.
   */
  const statements = memberIds.map((id) => {
    const amount = amounts.get(id) ?? 0;
    const content = transferContent(club, billId, nameById.get(id) ?? '');
    return env.DB.prepare(
      `INSERT INTO splits (bill_id, member_id, amount, transfer_content, paid_status)
       VALUES (?, ?, ?, ?, ?)`,
    ).bind(
      billId,
      Number(id),
      amount,
      content,
      // The payer owes nothing to themselves.
      String(id) === String(data.paidByMemberId) ? 'PAID' : 'UNPAID',
    );
  });

  // The notice, one mail per member owing (Plan BM), is queued in the same batch as the splits: a
  // bill that exists has its mail owed, whatever then happens to the creator's screen.
  const mailToSend = Boolean(data.sendEmail && status === 'OPEN' && kind === 'split');
  if (mailToSend) statements.push(queueNoticeStatement(env.DB, billId));
  if (statements.length) await env.DB.batch(statements);

  await logEvent(env.DB, 'INFO', kind === 'reimburse' ? 'CREATE_REIMBURSE' : 'CREATE_BILL', `#${billId} ${description} ${total}`, actor.fullName);

  // In-app always; email only when asked. Either way only for a live bill —
  // a pending one goes to the approvers instead.
  if (status === 'OPEN') await billOpened(env, billId);
  else await billPendingApproval(env, billId);
  // An approver's own khoản opens at once (it benefits the one who opened it): the other approvers are told (Plan AR, option c).
  if (status === 'OPEN') await billSelfApproved(env, billId, actor.memberId, actor.fullName, 'created');

  // The mail is not sent here: creating answers at once, and the creator's screen sends the queue
  // in rounds (sendBillMail), showing the progress; the 5-minute job sends what it leaves.
  return { billId, status, ...(mailToSend ? { mailToSend } : {}) };
}

/** The most khoản Thu/Chi → Toàn CLB reads (Plan DK 1): the club has far fewer, this only bounds the answer. */
export const CLUB_BILLS_LIMIT = 500;

/**
 * Every khoản of the club, any state, newest first (Plan DK 1, auth bills.viewAll). Read only: the same row as a member's
 * own list plus how many shares were reported and wait on the payer. Names and sums only, never a bank detail or an email.
 */
export async function getClubBills(env: Env, member: Me): Promise<ClubBill[]> {
  const { results } = await env.DB.prepare(
    `SELECT b.id, b.kind, b.description, b.total_amount, b.bill_date, b.status,
            p.full_name AS payer_name, c.full_name AS creator_name,
            (SELECT COUNT(*) FROM splits s WHERE s.bill_id = b.id AND s.member_id != b.paid_by_member_id AND s.paid_status != 'PAID') AS unpaid,
            (SELECT COUNT(*) FROM splits s WHERE s.bill_id = b.id AND s.member_id != b.paid_by_member_id AND s.paid_status = 'PENDING') AS reported,
            b.paid_by_member_id AS payer_id
     FROM bills b JOIN members p ON p.id = b.paid_by_member_id JOIN members c ON c.id = b.created_by
     ORDER BY b.id DESC LIMIT ${CLUB_BILLS_LIMIT}`,
  ).all<{
    id: number; kind: ClubBill['kind']; description: string; total_amount: number; bill_date: string; status: ClubBill['status'];
    payer_name: string; creator_name: string; unpaid: number; reported: number; payer_id: number;
  }>();
  return results.map((r) => {
    const open = r.status === 'OPEN';
    return {
      billId: String(r.id),
      kind: r.kind,
      description: r.description,
      total: r.total_amount,
      date: r.bill_date,
      status: r.status,
      payerName: r.payer_name,
      createdByName: r.creator_name,
      unpaid: open ? Number(r.unpaid) : 0,
      reported: open ? Number(r.reported) : 0,
      // Only the one who fronted it has these to confirm.
      toConfirm: open && String(r.payer_id) === String(member.memberId) ? Number(r.reported) : 0,
    };
  });
}

export async function getMyCreatedBills(env: Env, member: Me): Promise<MyCreatedBill[]> {
  // The correlated subquery picks the LATEST rejection: a bill can be
  // rejected, resubmitted and rejected again, and only the current reason is
  // useful to the creator.
  const { results } = await env.DB.prepare(
    `SELECT b.id, b.kind, b.description, b.total_amount, b.bill_date, b.status,
            p.full_name AS payer_name, c.full_name AS creator_name,
            (SELECT COUNT(*) FROM splits s WHERE s.bill_id = b.id AND s.member_id != b.paid_by_member_id AND s.paid_status != 'PAID') AS unpaid,
            (SELECT COUNT(*) FROM splits s WHERE s.bill_id = b.id AND s.member_id != b.paid_by_member_id AND s.paid_status = 'PENDING') AS reported,
            b.paid_by_member_id AS payer_id,
            (SELECT r.reason FROM rejection_history r
              WHERE r.bill_id = b.id ORDER BY r.id DESC LIMIT 1) AS rejection_reason
     FROM bills b JOIN members p ON p.id = b.paid_by_member_id JOIN members c ON c.id = b.created_by
     WHERE b.created_by = ? OR b.paid_by_member_id = ? ORDER BY b.id DESC LIMIT 100`,
  )
    .bind(Number(member.memberId), Number(member.memberId))
    .all<{
      id: number; kind: MyCreatedBill['kind']; description: string; total_amount: number; bill_date: string;
      status: MyCreatedBill['status']; rejection_reason: string | null; payer_name: string; creator_name: string; unpaid: number;
      reported: number; payer_id: number;
    }>();

  const failed = await failedMailCounts(env, Number(member.memberId));
  return results.map((r) => ({
    billId: String(r.id),
    kind: r.kind,
    description: r.description,
    total: r.total_amount,
    date: r.bill_date,
    status: r.status,
    payerName: r.payer_name,
    createdByName: r.creator_name,
    // Only a khoản that is still being settled has anyone to wait for.
    unpaid: r.status === 'OPEN' ? Number(r.unpaid) : 0,
    // Shares reported as paid that wait on the viewer, the one who fronted it (Plan CE A5): their work, said first.
    toConfirm: r.status === 'OPEN' && String(r.payer_id) === String(member.memberId) ? Number(r.reported) : 0,
    ...(r.rejection_reason ? { rejectionReason: r.rejection_reason } : {}),
    ...(failed.get(r.id) ? { mailFailed: failed.get(r.id) } : {}),
  }));
}

/** Marks a bill DONE once every share is settled. */
export async function syncBillStatusIfDone(db: D1Database, billId: number): Promise<void> {
  const row = await db
    .prepare("SELECT COUNT(*) AS n FROM splits WHERE bill_id = ? AND paid_status != 'PAID'")
    .bind(billId)
    .first<{ n: number }>();

  const status = (row?.n ?? 0) === 0 ? 'DONE' : 'OPEN';
  // A reimbursement has no splits: it is done when the club pays it back, not when none are unpaid.
  await db
    .prepare("UPDATE bills SET status = ? WHERE id = ? AND status IN ('OPEN', 'DONE') AND kind = 'split'")
    .bind(status, billId)
    .run();
}

/**
 * Who may send a bill's mail by hand (Plan Y, decided 28/09/2026). Approvers
 * (bills.approve) may resend and remind at any time. The bill's payer, whose
 * money it is, may remind the unpaid once per Vietnam day: a reminder already
 * sent today (by anyone, the automatic job included) makes them wait until
 * tomorrow. `forbidden` = never allowed; `wait` = allowed, not yet.
 */
export function billMailRule(
  actor: { memberId: string; approver: boolean },
  bill: { status: string; kind: string; paid_by_member_id: number; reminder_sent_at: string | null; created_by?: number; created_at?: string },
  action: BillAction,
  today: string,
  nowMs: number = Date.now(),
): { forbidden?: string; wait?: string } {
  if (bill.kind === 'reimburse') return { forbidden: 'Khoản hoàn ứng không có ai phải trả.' };
  if (action === 'NOTIFY_NEW') {
    // The first notice, right after creating: the creator (or an approver), within 15 minutes.
    if (!actor.approver && String(bill.created_by) !== String(actor.memberId)) return { forbidden: 'Chỉ người tạo khoản gửi thông báo đầu tiên được.' };
    if (!bill.created_at || nowMs - vnMs(bill.created_at) > 15 * 60_000) return { forbidden: 'Đã quá lúc gửi thông báo đầu tiên; nhờ người duyệt khoản gửi lại.' };
    return {};
  }
  if (action === 'RETRY_FAILED') {
    // Only the mails that failed go again: the creator, the payer or an approver.
    const own = String(bill.created_by) === String(actor.memberId) || String(bill.paid_by_member_id) === String(actor.memberId);
    return actor.approver || own ? {} : { forbidden: 'Chỉ người tạo khoản, người ứng tiền hoặc người duyệt gửi lại mail lỗi được.' };
  }
  if (actor.approver) return {};
  if (action !== 'REMIND_UNPAID') return { forbidden: 'Chỉ người duyệt khoản gửi lại thông báo được.' };
  if (String(bill.paid_by_member_id) !== String(actor.memberId)) return { forbidden: 'Chỉ người ứng tiền hoặc người duyệt khoản nhắc thanh toán được.' };
  if (bill.reminder_sent_at && bill.reminder_sent_at.slice(0, 10) === today) return { wait: 'Khoản này đã được nhắc hôm nay, ngày mai nhắc lại được.' };
  return {};
}

export async function triggerBillAction(
  env: Env,
  actor: Me,
  billId: number,
  action: BillAction,
): Promise<BillActionResult> {
  const bill = await env.DB.prepare('SELECT * FROM bills WHERE id = ?').bind(billId).first<BillRow>();
  if (!bill) throw notFound(`Không tìm thấy Khoản #${billId}.`);
  const rule = billMailRule({ memberId: actor.memberId, approver: can(actor, 'bills.approve') }, bill, action, vnDate(Date.now()));
  if (rule.forbidden) throw forbidden(rule.forbidden);
  if (rule.wait) throw badRequest(rule.wait);

  // Manual mail actions apply only to a live bill: never dun members of a
  // bill that is still pending approval or was rejected.
  if (bill.status !== 'OPEN') {
    return { success: false, message: `Khoản #${billId} không ở trạng thái OPEN.` };
  }

  // Plan BM: each action puts its mails in the bill's queue; the screen then sends them in rounds
  // (sendBillMail) and shows the progress, and the 5-minute job sends whatever is left.
  const mail = await import('./bill-mail');

  if (action === 'NOTIFY_NEW') {
    // A screen from before Plan BM, right after creating: the notice was queued with the bill; send a round.
    const r = await mail.drainBillMails(env, { billId, limit: 20 });
    return {
      success: r.failed === 0 && !r.paused,
      message: r.failed === 0 ? `Đang gửi mail thông báo Khoản #${billId}: đã gửi ${r.sent} mail.` : `Khoản #${billId}: đã gửi ${r.sent} mail, ${r.failed} mail lỗi.`,
    };
  }

  if (action === 'RESEND_ALL') {
    const queued = await mail.queueNotice(env, billId);
    await logEvent(env.DB, 'INFO', 'RESEND_ALL', `#${billId} queued=${queued}`, actor.fullName);
    if (queued === 0) return { success: true, message: 'Không còn ai chưa trả để gửi.', queued };
    return { success: true, message: `Đã xếp ${queued} mail thông báo Khoản #${billId} để gửi.`, queued };
  }

  if (action === 'REMIND_UNPAID') {
    // A manual reminder ignores MAX_REMINDERS (someone is deciding) but still counts, so the trail stays truthful.
    const queued = await mail.queueReminder(env, billId, { respectMaxReminders: false });
    await logEvent(env.DB, 'INFO', 'MANUAL_REMIND', `#${billId} queued=${queued}`, actor.fullName);
    if (queued === 0) return { success: true, message: 'Không còn ai chưa trả để nhắc.', queued };
    return { success: true, message: `Đã nhắc ${queued} người trong app; mail nhắc đang được gửi.`, queued };
  }

  if (action === 'RETRY_FAILED') {
    const queued = await mail.requeueFailed(env, billId);
    await logEvent(env.DB, 'INFO', 'RETRY_BILL_MAIL', `#${billId} queued=${queued}`, actor.fullName);
    if (queued === 0) return { success: true, message: 'Không có mail lỗi nào để gửi lại.', queued };
    return { success: true, message: `Đã xếp lại ${queued} mail lỗi để gửi.`, queued };
  }

  return { success: false, message: 'Unknown Action' };
}
