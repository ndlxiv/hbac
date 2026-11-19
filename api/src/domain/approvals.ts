import { vnDaysSince, type Me, type Member } from '@hbac/contract';
import { recordBillEvent } from '../db/bill-events';
import { logEvent } from '../db/log';
import type { BillRow } from '../db/types';
import type { Env } from '../env';
import { badRequest, forbidden, notFound } from '../lib/errors';
import { syncBillStatusIfDone } from './bills';
import { ineligibleForNewBill } from './membership';
import { ownReimbursementProblem, reimbursementToPay } from './reimburse';
import { billApproved, billRejected, billSelfApproved, paymentClaimed, paymentReviewed, paymentRevoked, paymentSettled, settledOnBehalf } from './events';
import { can } from './rbac';
import { vnDate } from './task-rules';

/** A member marks their own share as transferred; the bill owner confirms. */
export async function confirmMyPayment(env: Env, member: Member, billId: number): Promise<{ success: true }> {
  // The WHERE clause is the authorisation: it can only ever touch this
  // member's own row, on a live bill, that is not already settled. The Apps
  // Script version read the sheet, checked in JavaScript, then wrote — which
  // is what made the unauthenticated confirmPayment bug in the roadmap
  // possible in the first place.
  const res = await env.DB.prepare(`
    UPDATE splits SET paid_status = 'PENDING', claimed_at = datetime('now', '+7 hours')
    WHERE bill_id = ? AND member_id = ? AND paid_status = 'UNPAID'
      AND EXISTS (SELECT 1 FROM bills b WHERE b.id = splits.bill_id AND b.status = 'OPEN')`)
    .bind(billId, Number(member.memberId))
    .run();

  if (res.meta.changes === 0) {
    throw badRequest('Khoản này không tồn tại, đã thanh toán, hoặc đang chờ duyệt.');
  }

  await logEvent(env.DB, 'INFO', 'CONFIRM_PAYMENT', `#${billId}`, member.fullName);
  await recordBillEvent(env.DB, { billId, kind: 'claimed', memberId: Number(member.memberId), actorId: Number(member.memberId) });
  await paymentClaimed(env, billId, member.memberId, member.fullName);
  return { success: true };
}

/** Payments move only on a live bill: not one waiting for approval, rejected or cancelled. */
function assertLive(bill: BillRow): void {
  if (bill.status !== 'OPEN' && bill.status !== 'DONE') throw badRequest(`Khoản #${bill.id} không còn hiệu lực nên không ghi nhận thanh toán được.`);
}

/**
 * The bill's payer accepts or rejects a claimed payment.
 *
 * ONLY the payer — not an admin. The money is supposed to land in the payer's
 * own bank account, so they are the only person who can actually know whether
 * it arrived. An admin approving on their behalf would be recording a fact
 * nobody has verified, which is exactly the kind of entry that makes a debt
 * ledger untrustworthy.
 */
export async function reviewPayment(
  env: Env,
  actor: Member,
  billId: number,
  memberId: string,
  approve: boolean,
  reason?: unknown,
): Promise<{ success: true }> {
  // Saying "not received" may say why (Plan AR); it reaches the member and the khoản's history.
  const why = approve ? '' : String(reason ?? '').trim();
  if (why.length > REASON_MAX) throw badRequest(`Lý do dài tối đa ${REASON_MAX} ký tự.`);
  const bill = await env.DB.prepare('SELECT * FROM bills WHERE id = ?').bind(billId).first<BillRow>();
  if (!bill) throw notFound(`Không tìm thấy Khoản #${billId}.`);

  if (String(bill.paid_by_member_id) !== String(actor.memberId)) {
    throw forbidden(`khoản #${billId} do thành viên ${bill.paid_by_member_id} ứng tiền`);
  }
  assertLive(bill);

  const next = approve ? 'PAID' : 'UNPAID';
  const res = await env.DB.prepare(
    `UPDATE splits SET paid_status = ?, paid_date = ?, claimed_at = CASE WHEN ? = 'PAID' THEN claimed_at ELSE NULL END
     WHERE bill_id = ? AND member_id = ? AND paid_status = 'PENDING'`,
  )
    .bind(next, approve ? vnDate(Date.now()) : null, next, billId, Number(memberId))
    .run();

  if (res.meta.changes === 0) throw badRequest('Khoản này không còn ở trạng thái chờ duyệt.');

  if (approve) await syncBillStatusIfDone(env.DB, billId);

  await logEvent(
    env.DB,
    'INFO',
    approve ? 'APPROVE_PAYMENT' : 'REJECT_PAYMENT',
    `#${billId} member=${memberId}`,
    actor.fullName,
  );
  await recordBillEvent(env.DB, { billId, kind: approve ? 'confirmed' : 'refused', memberId: Number(memberId), actorId: Number(actor.memberId), ...(why ? { note: why } : {}) });
  await paymentReviewed(env, billId, memberId, approve, why || undefined);
  return { success: true };
}

export async function approveBill(env: Env, actor: Me, billId: number): Promise<{ success: true; mailToSend?: boolean }> {
  const bill = await env.DB.prepare('SELECT kind, created_by, paid_by_member_id FROM bills WHERE id = ?')
    .bind(billId)
    .first<Pick<BillRow, 'kind' | 'created_by' | 'paid_by_member_id'>>();
  if (!bill) throw notFound(`Không tìm thấy Khoản #${billId}.`);
  const own = ownReimbursementProblem(actor, bill);
  if (own) throw badRequest(own);
  // People may have left or been locked while the bill waited: approving would hand them a new debt.
  const { results: people } = await env.DB.prepare(
    `SELECT m.full_name, m.status, m.active FROM members m
     WHERE m.id IN (SELECT member_id FROM splits WHERE bill_id = ?) OR m.id = (SELECT paid_by_member_id FROM bills WHERE id = ?)`,
  )
    .bind(billId, billId)
    .all<{ full_name: string; status: string; active: number }>();
  const gone = ineligibleForNewBill(people);
  if (gone.length > 0) {
    throw badRequest(`Khoản có người đã rời CLB hoặc bị khoá: ${gone.join(', ')}. Sửa khoản trước khi duyệt.`);
  }
  const res = await env.DB.prepare(
    // Owed from now (Plan AR): reminders and "quá hạn" count from the day it opened, not the day the money was spent.
    "UPDATE bills SET status = 'OPEN', approved_by = ?, approved_at = datetime('now', '+7 hours'), opened_at = datetime('now', '+7 hours') WHERE id = ? AND status = 'PENDING_APPROVAL'",
  )
    .bind(Number(actor.memberId), billId)
    .run();

  if (res.meta.changes === 0) throw badRequest(`Khoản #${billId} không ở trạng thái chờ duyệt.`);

  await logEvent(env.DB, 'INFO', 'APPROVE_BILL', `#${billId}`, actor.fullName);

  await billApproved(env, billId, actor.memberId);
  // A khoản that benefits the one approving it is not stopped (Plan AR, option c): the other approvers are told.
  if (bill.kind === 'split' && (String(bill.created_by) === String(actor.memberId) || String(bill.paid_by_member_id) === String(actor.memberId))) {
    await billSelfApproved(env, billId, actor.memberId, actor.fullName, 'approved');
  }

  if (bill.kind === 'reimburse') {
    // Nobody owes anything among members; whoever pays the club's money back is told.
    await reimbursementToPay(env, billId, actor.memberId);
    return { success: true };
  }
  // Everyone owing gets the notice (Plan BM): queued now, sent in rounds by the approver's screen,
  // and by the 5-minute job if that screen goes away first.
  const { queueNotice } = await import('./bill-mail');
  const queued = await queueNotice(env, billId);
  return { success: true, ...(queued > 0 ? { mailToSend: true } : {}) };
}

export async function rejectBill(
  env: Env,
  actor: Member,
  billId: number,
  reason: string,
): Promise<{ success: true }> {
  const text = String(reason ?? '').trim();
  if (!text) throw badRequest('Cần nêu lý do từ chối.');
  if (text.length > REASON_MAX) throw badRequest(`Lý do dài tối đa ${REASON_MAX} ký tự.`);

  const bill = await env.DB.prepare('SELECT * FROM bills WHERE id = ?').bind(billId).first<BillRow>();
  if (!bill) throw notFound(`Không tìm thấy Khoản #${billId}.`);
  if (bill.status !== 'PENDING_APPROVAL') throw badRequest(`Khoản #${billId} không ở trạng thái chờ duyệt.`);

  // Status change and the reason are one batch: a rejected bill without a
  // recorded reason would leave the creator with no explanation.
  await env.DB.batch([
    env.DB.prepare("UPDATE bills SET status = 'REJECTED' WHERE id = ?").bind(billId),
    env.DB.prepare('INSERT INTO rejection_history (bill_id, reason, rejected_by) VALUES (?, ?, ?)').bind(
      billId,
      text,
      Number(actor.memberId),
    ),
  ]);

  await logEvent(env.DB, 'INFO', 'REJECT_BILL', `#${billId}: ${text}`, actor.fullName);
  await billRejected(env, billId, text, actor.memberId);

  const { notifyRejection } = await import('./notify');
  await notifyRejection(env, billId, text);

  return { success: true };
}

/**
 * The payer records a share as settled — or undoes that.
 *
 * Separate from reviewPayment on purpose. reviewPayment answers a member's
 * claim ("I transferred"); this is the payer asserting receipt with no claim
 * to answer, which is how cash gets recorded. They are logged under different
 * actions so the audit trail can tell the two apart: one was member-initiated
 * and acknowledged, the other was entered unilaterally.
 *
 * Same authorisation rule as reviewPayment: only the person whose account the
 * money belongs in.
 */
export async function settlePayment(
  env: Env,
  actor: Member,
  billId: number,
  memberId: string,
  settled: boolean,
): Promise<{ success: true }> {
  const bill = await env.DB.prepare('SELECT * FROM bills WHERE id = ?').bind(billId).first<BillRow>();
  if (!bill) throw notFound(`Không tìm thấy Khoản #${billId}.`);

  if (String(bill.paid_by_member_id) !== String(actor.memberId)) {
    throw forbidden(`khoản #${billId} do thành viên ${bill.paid_by_member_id} ứng tiền`);
  }
  assertLive(bill);
  // The payer's own share is paid by definition: un-settling it would make them owe themselves.
  if (String(memberId) === String(bill.paid_by_member_id)) throw badRequest('Phần của người ứng tiền luôn tính là đã trả.');

  // Taking a confirmation back needs a reason and is kept in the history: revokePayment.
  if (!settled) throw badRequest('Thu hồi xác nhận cần nêu lý do.');

  // Settling accepts UNPAID or PENDING. The WHERE clause carries that rule so a double-click cannot do it twice.
  const res = await env.DB.prepare(
    `UPDATE splits SET paid_status = 'PAID', paid_date = ?
     WHERE bill_id = ? AND member_id = ? AND paid_status IN ('UNPAID', 'PENDING')`,
  ).bind(vnDate(Date.now()), billId, Number(memberId)).run();

  if (res.meta.changes === 0) throw badRequest('Khoản này đã được ghi nhận rồi.');

  await syncBillStatusIfDone(env.DB, billId);

  await logEvent(env.DB, 'INFO', 'SETTLE_DIRECT', `#${billId} member=${memberId}`, actor.fullName);
  await recordBillEvent(env.DB, { billId, kind: 'recorded', memberId: Number(memberId), actorId: Number(actor.memberId) });
  await paymentSettled(env, billId, memberId, true);
  return { success: true };
}

/** The longest reason kept for refusing, rejecting, cancelling or taking back (Plan AR). */
export const REASON_MAX = 500;
/** After this many days a confirmation is history: only an approver takes it back (Plan AR). */
export const REVOKE_PAYER_DAYS = 30;

/**
 * Who may take back a confirmation (Plan AR): the payer, while it is at most 30 days old; after that an approver only,
 * since a share settled a month ago is part of the club's books. Null when allowed, else why not.
 */
export function revokeRule(who: { isPayer: boolean; approver: boolean }, paidDate: string | null, nowMs = Date.now()): string | null {
  const old = paidDate ? vnDaysSince(paidDate, nowMs) > REVOKE_PAYER_DAYS : false;
  if (old) return who.approver ? null : `Đã xác nhận hơn ${REVOKE_PAYER_DAYS} ngày: chỉ người có quyền duyệt khoản thu hồi được.`;
  return who.isPayer ? null : 'Chỉ người ứng tiền thu hồi được xác nhận của mình.';
}

/**
 * The payer takes back a confirmation they gave (a share set to paid, whether the member reported it
 * or the payer recorded it themselves), saying why: "pressed by mistake before the money arrived".
 * The share goes back to waiting when the member had reported paying, to unpaid when they had not;
 * the reason is kept in the khoản's history (`bill_events`) and sent to the member.
 *
 * Only the person whose account the money belongs in, like confirming; never the payer's own share.
 * The row is written and the share changed in one batch, and the row only if the share is still paid,
 * so a double press leaves one line.
 */
export async function revokePayment(
  env: Env,
  actor: Member,
  billId: number,
  memberId: string,
  reason: string,
): Promise<{ success: true }> {
  const text = String(reason ?? '').trim();
  if (!text) throw badRequest('Cần nêu lý do thu hồi xác nhận.');
  if (text.length > REASON_MAX) throw badRequest(`Lý do thu hồi dài tối đa ${REASON_MAX} ký tự.`);

  const bill = await env.DB.prepare('SELECT * FROM bills WHERE id = ?').bind(billId).first<BillRow>();
  if (!bill) throw notFound(`Không tìm thấy Khoản #${billId}.`);
  assertLive(bill);
  if (String(memberId) === String(bill.paid_by_member_id)) throw badRequest('Phần của người ứng tiền luôn tính là đã trả.');
  const share = await env.DB.prepare('SELECT paid_date FROM splits WHERE bill_id = ? AND member_id = ?').bind(billId, Number(memberId)).first<{ paid_date: string | null }>();
  const approver = Array.isArray((actor as Partial<Me>).permissions) && can(actor as Me, 'bills.approve');
  const refusal = revokeRule({ isPayer: String(bill.paid_by_member_id) === String(actor.memberId), approver }, share?.paid_date ?? null);
  if (refusal) throw badRequest(refusal);

  const [, res] = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO bill_events (bill_id, kind, member_id, actor_id, note)
       SELECT ?, 'revoked', ?, ?, ? WHERE EXISTS (SELECT 1 FROM splits WHERE bill_id = ? AND member_id = ? AND paid_status = 'PAID')`,
    ).bind(billId, Number(memberId), Number(actor.memberId), text, billId, Number(memberId)),
    env.DB.prepare(
      `UPDATE splits SET paid_status = CASE WHEN claimed_at IS NOT NULL THEN 'PENDING' ELSE 'UNPAID' END, paid_date = NULL
       WHERE bill_id = ? AND member_id = ? AND paid_status = 'PAID' RETURNING member_id`,
    ).bind(billId, Number(memberId)),
  ]);
  // The batch is one transaction, so the row above exists exactly when this changed a share.
  if (!res || res.results.length === 0) throw badRequest('Phần này chưa được xác nhận nên không thu hồi được.');

  await syncBillStatusIfDone(env.DB, billId);
  await logEvent(env.DB, 'INFO', 'REVOKE_PAYMENT', `#${billId} member=${memberId}: ${text}`, actor.fullName);
  await paymentRevoked(env, billId, memberId, text);
  return { success: true };
}


/**
 * An approver records a share as paid for a payer whose account is locked (Plan AR, an exception to "only the payer
 * confirms", decided 28/09/2026): otherwise those shares could never be settled. Only while the payer is locked, always
 * with a reason; logged apart (SETTLE_ON_BEHALF) and told to both the member and the payer.
 */
export async function settleOnBehalf(env: Env, actor: Me, billId: number, memberId: string, reason: unknown): Promise<{ success: true }> {
  const text = String(reason ?? '').trim();
  if (!text) throw badRequest('Cần nêu lý do ghi nhận thay.');
  if (text.length > REASON_MAX) throw badRequest(`Lý do dài tối đa ${REASON_MAX} ký tự.`);
  if (!can(actor, 'bills.approve')) throw forbidden('bills.approve');
  const bill = await env.DB.prepare('SELECT b.*, p.active AS payer_active FROM bills b JOIN members p ON p.id = b.paid_by_member_id WHERE b.id = ?')
    .bind(billId)
    .first<BillRow & { payer_active: number }>();
  if (!bill) throw notFound(`Không tìm thấy Khoản #${billId}.`);
  assertLive(bill);
  if (bill.payer_active === 1) throw badRequest('Người ứng tiền vẫn đăng nhập được: họ tự xác nhận.');
  if (String(memberId) === String(bill.paid_by_member_id)) throw badRequest('Phần của người ứng tiền luôn tính là đã trả.');
  const [, res] = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO bill_events (bill_id, kind, member_id, actor_id, note)
       SELECT ?, 'recorded', ?, ?, ? WHERE EXISTS (SELECT 1 FROM splits WHERE bill_id = ? AND member_id = ? AND paid_status IN ('UNPAID', 'PENDING'))`,
    ).bind(billId, Number(memberId), Number(actor.memberId), `Ghi nhận thay người ứng (tài khoản bị khoá): ${text}`, billId, Number(memberId)),
    env.DB.prepare(
      `UPDATE splits SET paid_status = 'PAID', paid_date = ? WHERE bill_id = ? AND member_id = ? AND paid_status IN ('UNPAID', 'PENDING') RETURNING member_id`,
    ).bind(vnDate(Date.now()), billId, Number(memberId)),
  ]);
  if (!res || res.results.length === 0) throw badRequest('Phần này đã được ghi nhận rồi.');
  await syncBillStatusIfDone(env.DB, billId);
  await logEvent(env.DB, 'WARN', 'SETTLE_ON_BEHALF', `#${billId} member=${memberId}: ${text}`, actor.fullName);
  await settledOnBehalf(env, billId, memberId, actor.fullName, text);
  return { success: true };
}
