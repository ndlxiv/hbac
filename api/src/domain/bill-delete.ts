import type { Me } from '@hbac/contract';
import { logEvent } from '../db/log';
import type { Env } from '../env';
import { badRequest, notFound } from '../lib/errors';
import { pushBillDeleted } from '../live/bill-push';
import { REASON_MAX } from './approvals';
import { billDeleted } from './events';

/**
 * Deleting a khoản for good (Plan CG, decided 26/11/2026): administrators only (`bills.delete` is adminOnly).
 * Huỷ khoản stays the everyday way out and keeps the record; this is for one that should never have been there.
 *
 * One batch deletes the bill; its splits, receipts' rows, mail queue and history go with it (ON DELETE CASCADE),
 * and rejection_history, which has no foreign key, is deleted in the same batch. A receipt's file in R2 is
 * removed once no other khoản holds the same bytes. The log keeps one line, the only trace left.
 */
export async function deleteBill(env: Env, actor: Me, billId: number, confirm: string, reason: string): Promise<{ success: true }> {
  if (!Number.isInteger(billId) || billId <= 0) throw notFound('Không tìm thấy khoản.');
  const typed = String(confirm ?? '').trim().replace(/^#/, '');
  if (typed !== String(billId)) throw badRequest(`Gõ lại số khoản (#${billId}) để xác nhận.`);
  const text = String(reason ?? '').trim();
  if (!text) throw badRequest('Cần nêu lý do xoá.');
  if (text.length > REASON_MAX) throw badRequest(`Lý do dài tối đa ${REASON_MAX} ký tự.`);

  const [billRes, splitsRes, filesRes] = await env.DB.batch([
    env.DB.prepare(
      `SELECT b.id, b.description, b.total_amount, b.status, b.kind, b.created_by, b.paid_by_member_id, p.full_name AS payer
       FROM bills b LEFT JOIN members p ON p.id = b.paid_by_member_id WHERE b.id = ?`,
    ).bind(billId),
    env.DB.prepare('SELECT member_id, paid_status FROM splits WHERE bill_id = ?').bind(billId),
    env.DB.prepare('SELECT DISTINCT key FROM bill_attachments WHERE bill_id = ?').bind(billId),
  ]);
  const bill = billRes?.results[0] as
    | { id: number; description: string; total_amount: number; status: string; kind: string; created_by: number; paid_by_member_id: number; payer: string | null }
    | undefined;
  if (!bill) throw notFound(`Không tìm thấy Khoản #${billId}.`);
  const splits = (splitsRes?.results ?? []) as Array<{ member_id: number; paid_status: string }>;
  const keys = ((filesRes?.results ?? []) as Array<{ key: string }>).map((r) => r.key);

  await env.DB.batch([
    env.DB.prepare('DELETE FROM rejection_history WHERE bill_id = ?').bind(billId),
    // Its mail in the outbox has no foreign key to the bill (one table for every kind, Plan CL 3).
    env.DB.prepare("DELETE FROM mail_outbox WHERE kind IN ('bill_notice', 'bill_remind') AND ref_id = ?").bind(billId),
    env.DB.prepare('DELETE FROM bills WHERE id = ?').bind(billId),
  ]);

  // Files shared with another khoản stay; the rest go. A failure here leaves an unreachable file, never a broken bill.
  for (const key of keys) {
    const still = await env.DB.prepare('SELECT 1 FROM bill_attachments WHERE key = ? LIMIT 1').bind(key).first();
    if (!still) await env.MEDIA.delete(key).catch((e) => console.warn('receipt delete failed:', e instanceof Error ? e.message : e));
  }

  const paid = splits.filter((s) => s.paid_status === 'PAID').length;
  await logEvent(
    env.DB,
    'WARN',
    'DELETE_BILL',
    `#${billId} "${bill.description}" ${bill.total_amount}, ${bill.kind === 'reimburse' ? 'quỹ hoàn ứng' : 'chia cho thành viên'}, trạng thái ${bill.status}, ` +
      `${splits.length} người (${paid} đã trả), người ứng ${bill.payer ?? `#${bill.paid_by_member_id}`}, ${keys.length} minh chứng, lý do: ${text}`,
    actor.fullName,
  );
  const people = [bill.created_by, bill.paid_by_member_id, ...splits.map((s) => s.member_id)];
  await pushBillDeleted(env, billId, people);
  // Plan CN 2: told after the commit, from the people read before it; never failing the delete.
  await billDeleted(env, { id: billId, description: bill.description, reason: text }, people, actor.memberId);
  return { success: true };
}
