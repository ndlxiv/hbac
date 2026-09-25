import type { BillAction, BillActionResult, CreateBillInput, CreateBillResult, Me, MyCreatedBill } from '@hbac/contract';
import { getConfigValue } from '../db/config';
import { billOpened, billPendingApproval } from './events';
import { ineligibleForNewBill } from './membership';
import { can } from './rbac';
import { logEvent } from '../db/log';
import type { BillRow } from '../db/types';
import type { Env } from '../env';
import { transferContent } from '../lib/qr';
import { badRequest, notFound } from '../lib/errors';

/*
 * NOTE ON QR CODES: the VietQR url is derived at read time (see domain/queries)
 * rather than stored on the split row. The old schema had a QR_URL column, but
 * the url embeds the payer's bank account — so once a payer corrected their
 * account number, every previously stored QR kept pointing at the old one.
 * Deriving it means it is always current.
 */

/**
 * Splits a total across members.
 *
 * The remainder from integer division is handed to the first member rather
 * than dropped, so the parts always sum to exactly the total. The Apps Script
 * version used Math.floor per member and let the difference vanish, which is
 * how a bill's splits could add up to less than the bill.
 */
export function splitEqually(total: number, memberIds: string[]): Map<string, number> {
  const out = new Map<string, number>();
  if (memberIds.length === 0) return out;

  const base = Math.floor(total / memberIds.length);
  const remainder = total - base * memberIds.length;

  memberIds.forEach((id, i) => out.set(id, base + (i < remainder ? 1 : 0)));
  return out;
}

export async function createBill(env: Env, actor: Me, data: CreateBillInput): Promise<CreateBillResult> {
  const description = String(data?.description ?? '').trim();
  const total = Math.round(Number(data?.totalAmount));
  const memberIds = [...new Set((data?.selectedMembers ?? []).map(String))];

  if (!description) throw badRequest('Thiếu nội dung chi.');
  if (!Number.isFinite(total) || total <= 0) throw badRequest('Số tiền phải lớn hơn 0.');
  if (memberIds.length === 0) throw badRequest('Chưa chọn thành viên nào.');
  if (!data?.paidByMemberId) throw badRequest('Chưa chọn người ứng tiền.');

  const splitType = data.splitType === 2 ? 2 : 1;

  let amounts: Map<string, number>;
  if (splitType === 2) {
    amounts = new Map(memberIds.map((id) => [id, Math.round(Number(data.customAmounts?.[id]) || 0)]));
    const sum = [...amounts.values()].reduce((a, b) => a + b, 0);
    // Validated server-side now. The old frontend merely warned and let a
    // mismatched split through, so the books could not be reconciled.
    if (sum !== total) {
      throw badRequest(`Tổng chia (${sum.toLocaleString('vi-VN')}đ) khác tổng bill (${total.toLocaleString('vi-VN')}đ).`);
    }
    if ([...amounts.values()].some((v) => v < 0)) throw badRequest('Số tiền chia không được âm.');
  } else {
    amounts = splitEqually(total, memberIds);
  }

  // Alumni still sign in to settle old bills, but do not start new ones.
  if (actor.status === 'alumni') throw badRequest('Cựu thành viên không tạo bill mới được.');

  // Someone who could approve the bill anyway skips the queue.
  const status = can(actor, 'bills.approve') ? 'OPEN' : 'PENDING_APPROVAL';
  const club = await getConfigValue(env.DB, 'CLUB_NAME', 'HBAC');

  const { results: memberRows } = await env.DB.prepare(
    `SELECT id, full_name, bank_code, bank_number, bank_owner, status, active FROM members WHERE id IN (${memberIds.map(() => '?').join(',')})`,
  )
    .bind(...memberIds.map(Number))
    .all<{ id: number; full_name: string; bank_code: string; bank_number: string; bank_owner: string; status: string; active: number }>();

  if (memberRows.length !== memberIds.length) throw badRequest('Có thành viên không tồn tại.');
  const offBill = ineligibleForNewBill(memberRows);
  if (offBill.length > 0) throw badRequest(`Không thể thêm cựu thành viên hoặc tài khoản bị khoá vào bill mới: ${offBill.join(', ')}.`);

  const payer = await env.DB.prepare('SELECT id, full_name, status, active FROM members WHERE id = ?')
    .bind(Number(data.paidByMemberId))
    .first<{ id: number; full_name: string; status: string; active: number }>();
  if (!payer) throw badRequest('Người ứng tiền không tồn tại.');
  if (ineligibleForNewBill([payer]).length > 0) throw badRequest(`${payer.full_name} không còn là thành viên nên không ứng tiền cho bill mới được.`);

  const billInsert = await env.DB.prepare(
    `INSERT INTO bills (description, total_amount, paid_by_member_id, split_type, bill_date, status, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(description, total, Number(data.paidByMemberId), splitType, String(data.date), status, Number(actor.memberId))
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

  await env.DB.batch(statements);

  await logEvent(env.DB, 'INFO', 'CREATE_BILL', `#${billId} ${description} ${total}`, actor.fullName);

  // In-app always; email only when asked. Either way only for a live bill —
  // a pending one goes to the approvers instead.
  if (status === 'OPEN') await billOpened(env, billId);
  else await billPendingApproval(env, billId);

  if (data.sendEmail && status === 'OPEN') {
    const { notifyBill } = await import('./notify');
    await notifyBill(env, billId);
  }

  return { billId, status };
}

export async function getMyCreatedBills(env: Env, member: Me): Promise<MyCreatedBill[]> {
  // The correlated subquery picks the LATEST rejection: a bill can be
  // rejected, resubmitted and rejected again, and only the current reason is
  // useful to the creator.
  const { results } = await env.DB.prepare(
    `SELECT b.id, b.description, b.total_amount, b.bill_date, b.status,
            (SELECT r.reason FROM rejection_history r
              WHERE r.bill_id = b.id ORDER BY r.id DESC LIMIT 1) AS rejection_reason
     FROM bills b WHERE b.created_by = ? ORDER BY b.id DESC LIMIT 100`,
  )
    .bind(Number(member.memberId))
    .all<{
      id: number; description: string; total_amount: number; bill_date: string;
      status: MyCreatedBill['status']; rejection_reason: string | null;
    }>();

  return results.map((r) => ({
    billId: String(r.id),
    description: r.description,
    total: r.total_amount,
    date: r.bill_date,
    status: r.status,
    ...(r.rejection_reason ? { rejectionReason: r.rejection_reason } : {}),
  }));
}

/** Marks a bill DONE once every share is settled. */
export async function syncBillStatusIfDone(db: D1Database, billId: number): Promise<void> {
  const row = await db
    .prepare("SELECT COUNT(*) AS n FROM splits WHERE bill_id = ? AND paid_status != 'PAID'")
    .bind(billId)
    .first<{ n: number }>();

  const status = (row?.n ?? 0) === 0 ? 'DONE' : 'OPEN';
  await db
    .prepare("UPDATE bills SET status = ? WHERE id = ? AND status IN ('OPEN', 'DONE')")
    .bind(status, billId)
    .run();
}

export async function triggerBillAction(
  env: Env,
  actor: Me,
  billId: number,
  action: BillAction,
): Promise<BillActionResult> {
  const bill = await env.DB.prepare('SELECT * FROM bills WHERE id = ?').bind(billId).first<BillRow>();
  if (!bill) throw notFound(`Không tìm thấy Bill #${billId}.`);

  // Manual mail actions apply only to a live bill — never dun members of a
  // bill that is still pending approval or was rejected.
  if (bill.status !== 'OPEN') {
    return { success: false, message: `Bill #${billId} không ở trạng thái OPEN.` };
  }

  const { notifyBill, remindBill } = await import('./notify');

  if (action === 'RESEND_ALL') {
    const r = await notifyBill(env, billId);
    await logEvent(env.DB, 'INFO', 'RESEND_ALL', `#${billId} sent=${r.sent} failed=${r.failed}`, actor.fullName);
    return { success: true, message: `Đã gửi lại ${r.sent} email cho Bill #${billId}.` };
  }

  if (action === 'REMIND_UNPAID') {
    // A manual reminder ignores MAX_REMINDERS (an admin is deciding) but still
    // increments the counter, so the audit trail stays truthful.
    const r = await remindBill(env, billId, { respectMaxReminders: false });
    await logEvent(env.DB, 'INFO', 'MANUAL_REMIND', `#${billId} sent=${r.sent} failed=${r.failed}`, actor.fullName);
    return { success: true, message: `Đã gửi nhắc nợ tới ${r.sent} người.` };
  }

  return { success: false, message: 'Unknown Action' };
}
