import type { Me, Member } from '@hbac/contract';
import { logEvent } from '../db/log';
import type { BillRow } from '../db/types';
import type { Env } from '../env';
import { badRequest, forbidden, notFound } from '../lib/errors';
import { syncBillStatusIfDone } from './bills';
import { ineligibleForNewBill } from './membership';
import { ownReimbursementProblem, reimbursementToPay } from './reimburse';
import { billApproved, billRejected, paymentClaimed, paymentReviewed, paymentSettled } from './events';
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
): Promise<{ success: true }> {
  const bill = await env.DB.prepare('SELECT * FROM bills WHERE id = ?').bind(billId).first<BillRow>();
  if (!bill) throw notFound(`Không tìm thấy Khoản #${billId}.`);

  if (String(bill.paid_by_member_id) !== String(actor.memberId)) {
    throw forbidden(`khoản #${billId} do thành viên ${bill.paid_by_member_id} ứng tiền`);
  }
  assertLive(bill);

  const next = approve ? 'PAID' : 'UNPAID';
  const res = await env.DB.prepare(
    `UPDATE splits SET paid_status = ?, paid_date = ?
     WHERE bill_id = ? AND member_id = ? AND paid_status = 'PENDING'`,
  )
    .bind(next, approve ? vnDate(Date.now()) : null, billId, Number(memberId))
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
  await paymentReviewed(env, billId, memberId, approve);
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
    "UPDATE bills SET status = 'OPEN', approved_by = ?, approved_at = datetime('now', '+7 hours') WHERE id = ? AND status = 'PENDING_APPROVAL'",
  )
    .bind(Number(actor.memberId), billId)
    .run();

  if (res.meta.changes === 0) throw badRequest(`Khoản #${billId} không ở trạng thái chờ duyệt.`);

  await logEvent(env.DB, 'INFO', 'APPROVE_BILL', `#${billId}`, actor.fullName);

  await billApproved(env, billId, actor.memberId);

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

  // Settling accepts UNPAID or PENDING; un-settling only reverses PAID. The
  // WHERE clause carries that rule so a double-click cannot flip it twice.
  const res = settled
    ? await env.DB.prepare(
        `UPDATE splits SET paid_status = 'PAID', paid_date = ?
         WHERE bill_id = ? AND member_id = ? AND paid_status IN ('UNPAID', 'PENDING')`,
      ).bind(vnDate(Date.now()), billId, Number(memberId)).run()
    : await env.DB.prepare(
        `UPDATE splits SET paid_status = 'UNPAID', paid_date = NULL
         WHERE bill_id = ? AND member_id = ? AND paid_status = 'PAID'`,
      ).bind(billId, Number(memberId)).run();

  if (res.meta.changes === 0) {
    throw badRequest(settled ? 'Khoản này đã được ghi nhận rồi.' : 'Khoản này chưa được ghi nhận là đã trả.');
  }

  await syncBillStatusIfDone(env.DB, billId);

  await logEvent(
    env.DB,
    'INFO',
    settled ? 'SETTLE_DIRECT' : 'UNSETTLE_DIRECT',
    `#${billId} member=${memberId}`,
    actor.fullName,
  );
  await paymentSettled(env, billId, memberId, settled);
  return { success: true };
}
