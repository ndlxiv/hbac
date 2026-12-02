import { billWorkLink } from '@hbac/contract';
import type { AttachmentFile, BillAttachment, BillTag, Me, Ok, UploadAttachmentInput } from '@hbac/contract';
import { vnIso, vnMs, formatMoney } from '@hbac/contract';
import { recordBillEvent } from '../db/bill-events';
import { logEvent } from '../db/log';
import { activeHoldersOf } from '../db/notification-delivery';
import type { BillRow } from '../db/types';
import type { Env } from '../env';
import { badRequest, forbidden, notFound } from '../lib/errors';
import { cleanFilename, decodeUpload, sniffImage } from '../lib/image';
import { deliver } from './inbox';
import { can } from './rbac';

/**
 * Reimbursements from the club fund, and receipts on bills (Plan R).
 *
 * A reimbursement is a bill of kind 'reimburse' with no splits: approved like
 * any bill, then paid back by a holder of fund.pay ("Chi quỹ CLB", Plan AR), who is shown the
 * requester's bank details for that one purpose and always attaches the transfer.
 *
 * Receipts are private. Their bytes sit in R2 under receipt/…, a prefix the
 * public media route never serves (MEDIA_KEY_PATTERN is img/ only); they are
 * read through getBillAttachment, which checks who may see the bill.
 */

const MAX_ATTACHMENTS = 5;
const vnd = formatMoney;

/** Columns and joins that give a bill its event or project, for any SELECT over `bills b`. */
export const TAG_COLUMNS = 'b.event_id, b.project_id, tev.title AS tag_event, tpj.name AS tag_project';
export const TAG_JOINS = 'LEFT JOIN events tev ON tev.id = b.event_id LEFT JOIN projects tpj ON tpj.id = b.project_id';

export interface TagRow {
  event_id: number | null;
  project_id: number | null;
  tag_event: string | null;
  tag_project: string | null;
}

export function toTag(r: TagRow): BillTag | null {
  if (r.event_id !== null && r.tag_event) return { kind: 'event', id: r.event_id, name: r.tag_event };
  if (r.project_id !== null && r.tag_project) return { kind: 'project', id: r.project_id, name: r.tag_project };
  return null;
}

/** Events of the last two months and still to come, and open projects: what a new bill is likely for. */
export async function listBillTags(env: Env): Promise<BillTag[]> {
  const [events, projects] = await env.DB.batch<{ id: number; name: string }>([
    env.DB.prepare(
      `SELECT id, title AS name FROM events WHERE starts_at >= strftime('%Y-%m-%dT%H:%M', 'now', '+7 hours', '-60 days')
       ORDER BY starts_at DESC LIMIT 30`,
    ),
    env.DB.prepare('SELECT id, name FROM projects WHERE archived_at IS NULL ORDER BY name COLLATE NOCASE LIMIT 60'),
  ]);
  return [
    ...(events?.results ?? []).map((r) => ({ kind: 'event' as const, id: r.id, name: r.name })),
    ...(projects?.results ?? []).map((r) => ({ kind: 'project' as const, id: r.id, name: r.name })),
  ];
}

// --- Receipts ------------------------------------------------------------------

async function loadBill(env: Env, billId: number): Promise<BillRow> {
  const bill = await env.DB.prepare('SELECT * FROM bills WHERE id = ?').bind(billId).first<BillRow>();
  if (!bill) throw notFound(`Không tìm thấy Khoản #${billId}.`);
  return bill;
}

/** Who may see a bill, and so its receipts: its creator, its payer, anyone on it, and approvers. */
async function maySee(env: Env, me: Me, bill: BillRow): Promise<boolean> {
  const id = Number(me.memberId);
  if (bill.created_by === id || bill.paid_by_member_id === id || can(me, 'bills.approve') || can(me, 'fund.pay')) return true;
  return Boolean(await env.DB.prepare('SELECT 1 FROM splits WHERE bill_id = ? AND member_id = ?').bind(bill.id, id).first());
}

/** Receipts stay once a reimbursement is paid back: they are the record of why the money left. */
const frozen = (bill: BillRow) => bill.status === 'REJECTED' || bill.status === 'CANCELLED' || (bill.kind === 'reimburse' && bill.status === 'DONE');

/** May add receipts: the creator or the payer (or an approver, or whoever pays the fund back), while the bill is still in play. */
export function mayAttach(me: Me, bill: BillRow): boolean {
  const id = Number(me.memberId);
  return !frozen(bill) && (bill.created_by === id || bill.paid_by_member_id === id || can(me, 'bills.approve') || (bill.kind === 'reimburse' && can(me, 'fund.pay')));
}

export interface AttachmentRow { id: number; name: string; content_type: string; size: number; created_at: string; uploaded_by_name: string; uploaded_by: number }

/** The statement behind `listAttachments`, for a caller batching it with its own reads. */
export const attachmentsQuery = (db: D1Database, billId: number): D1PreparedStatement =>
  db.prepare(
    `SELECT a.id, a.name, a.content_type, a.size, a.created_at, a.uploaded_by, m.full_name AS uploaded_by_name
     FROM bill_attachments a JOIN members m ON m.id = a.uploaded_by WHERE a.bill_id = ? ORDER BY a.id`,
  ).bind(billId);

export async function listAttachments(env: Env, billId: number): Promise<BillAttachment[]> {
  const { results } = await attachmentsQuery(env.DB, billId).all<AttachmentRow>();
  return toAttachments(results);
}

export function toAttachments(results: AttachmentRow[]): BillAttachment[] {
  return results.map((r) => ({
    id: r.id,
    name: r.name,
    contentType: r.content_type,
    size: r.size,
    uploadedByName: r.uploaded_by_name,
    createdAt: vnIso(r.created_at),
  }));
}

/** A receipt is an image (shrunk in the browser) or a PDF (an e-invoice); decided from the bytes. */
export function sniffReceipt(bytes: Uint8Array): { mime: string; ext: string } | null {
  const image = sniffImage(bytes);
  if (image) return image;
  // "%PDF-"
  if (bytes.length > 5 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d) {
    return { mime: 'application/pdf', ext: 'pdf' };
  }
  return null;
}

export async function uploadBillAttachment(env: Env, me: Me, billId: number, data: unknown): Promise<BillAttachment> {
  const bill = await loadBill(env, billId);
  if (!mayAttach(me, bill)) throw forbidden(`attach to bill #${billId}`);
  const n = (await env.DB.prepare('SELECT COUNT(*) AS n FROM bill_attachments WHERE bill_id = ?').bind(billId).first<{ n: number }>())?.n ?? 0;
  if (n >= MAX_ATTACHMENTS) throw badRequest(`Mỗi khoản tối đa ${MAX_ATTACHMENTS} minh chứng.`);

  const input = (data ?? {}) as Partial<UploadAttachmentInput>;
  const bytes = decodeUpload(input.dataBase64, 'Tệp');
  const type = sniffReceipt(bytes);
  if (!type) throw badRequest('Minh chứng chỉ nhận ảnh (JPEG, PNG, WebP, GIF) hoặc PDF.');

  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const key = `receipt/${[...digest.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('')}.${type.ext}`;
  // Private: no public caching, and served only through getBillAttachment.
  await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: type.mime, cacheControl: 'private, no-store' } });
  const name = cleanFilename(input.filename) || `minh-chung.${type.ext}`;
  const res = await env.DB.prepare(
    'INSERT INTO bill_attachments (bill_id, key, content_type, size, name, uploaded_by) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(billId, key, type.mime, bytes.length, name, Number(me.memberId))
    .run();
  await logEvent(env.DB, 'INFO', 'ATTACH_RECEIPT', `#${billId} ${name}`, me.fullName);
  const id = Number(res.meta.last_row_id);
  return (await listAttachments(env, billId)).find((a) => a.id === id)!;
}

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export async function getBillAttachment(env: Env, me: Me, billId: number, attachmentId: number): Promise<AttachmentFile> {
  const bill = await loadBill(env, billId);
  if (!(await maySee(env, me, bill))) throw forbidden(`receipt of bill #${billId}`);
  const row = await env.DB.prepare('SELECT key, name, content_type FROM bill_attachments WHERE id = ? AND bill_id = ?')
    .bind(attachmentId, billId)
    .first<{ key: string; name: string; content_type: string }>();
  if (!row) throw notFound('Không tìm thấy minh chứng.');
  const object = await env.MEDIA.get(row.key);
  if (!object) throw notFound('Không tìm thấy tệp minh chứng.');
  return { name: row.name, contentType: row.content_type, dataBase64: toBase64(new Uint8Array(await object.arrayBuffer())) };
}

export async function deleteBillAttachment(env: Env, me: Me, billId: number, attachmentId: number): Promise<Ok> {
  const bill = await loadBill(env, billId);
  const row = await env.DB.prepare('SELECT key, name, uploaded_by FROM bill_attachments WHERE id = ? AND bill_id = ?')
    .bind(attachmentId, billId)
    .first<{ key: string; name: string; uploaded_by: number }>();
  if (!row) throw notFound('Không tìm thấy minh chứng.');
  if (frozen(bill)) throw badRequest('Khoản đã khép lại, minh chứng được giữ nguyên.');
  if (row.uploaded_by !== Number(me.memberId) && !can(me, 'bills.approve')) throw forbidden(`delete receipt of bill #${billId}`);
  await env.DB.prepare('DELETE FROM bill_attachments WHERE id = ?').bind(attachmentId).run();
  // The same file may back another bill's receipt (same bytes, same key).
  const still = await env.DB.prepare('SELECT 1 FROM bill_attachments WHERE key = ?').bind(row.key).first();
  if (!still) await env.MEDIA.delete(row.key);
  await logEvent(env.DB, 'INFO', 'DELETE_RECEIPT', `#${billId} ${row.name}`, me.fullName);
  return { success: true };
}

// --- Reimbursements --------------------------------------------------------------

/**
 * Nobody approves or pays back their own reimbursement: money leaves the club
 * fund, so a second pair of eyes is the point. The system role is the escape
 * hatch for a club whose only approver is also the one who spent.
 */
export function ownReimbursementProblem(me: Me, bill: Pick<BillRow, 'kind' | 'created_by' | 'paid_by_member_id'>): string | null {
  if (bill.kind !== 'reimburse') return null;
  const id = Number(me.memberId);
  if (bill.created_by !== id && bill.paid_by_member_id !== id) return null;
  if (me.roles.some((r) => r.isSystem)) return null;
  return 'Khoản hoàn ứng của chính bạn cần người khác có quyền duyệt xử lý.';
}

/** Whether this person has attached the transfer to this reimbursement: what paying it back needs (Plan AR). */
export async function hasTransferProof(env: Env, me: Pick<Me, 'memberId'>, billId: number): Promise<boolean> {
  return Boolean(await env.DB.prepare('SELECT 1 FROM bill_attachments WHERE bill_id = ? AND uploaded_by = ? LIMIT 1').bind(billId, Number(me.memberId)).first());
}

export const PROOF_NEEDED = 'Đính kèm ảnh giao dịch chuyển tiền ở mục Minh chứng trước khi bấm Đã hoàn tiền.';

/**
 * The club's money paid back (Plan AR): only a holder of fund.pay ("Chi quỹ CLB"), never for their own, and always with
 * the transfer attached by them, so the record says how the money left as well as who sent it.
 */
export async function markReimbursed(env: Env, me: Me, billId: number): Promise<Ok> {
  const bill = await loadBill(env, billId);
  if (bill.kind !== 'reimburse') throw badRequest(`Khoản #${billId} không phải khoản hoàn ứng.`);
  if (!can(me, 'fund.pay')) throw forbidden('fund.pay');
  const own = ownReimbursementProblem(me, bill);
  if (own) throw badRequest(own);
  if (!(await hasTransferProof(env, me, billId))) throw badRequest(PROOF_NEEDED);
  const res = await env.DB.prepare(
    "UPDATE bills SET status = 'DONE', reimbursed_at = datetime('now', '+7 hours'), reimbursed_by = ? WHERE id = ? AND status = 'OPEN'",
  )
    .bind(Number(me.memberId), billId)
    .run();
  if (res.meta.changes === 0) throw badRequest('Khoản này chưa được duyệt hoặc đã hoàn rồi.');
  await logEvent(env.DB, 'INFO', 'REIMBURSED', `#${billId} ${bill.total_amount}`, me.fullName);
  const to = [...new Set([bill.paid_by_member_id, bill.created_by])].filter((m) => m !== Number(me.memberId));
  if (to.length) {
    await deliver(env, to, {
      kind: 'REIMBURSED',
      title: `Đã hoàn ${vnd(bill.total_amount)}: ${bill.description}`,
      body: `${me.fullName} đã chuyển khoản hoàn ứng từ quỹ CLB.`,
      link: billWorkLink(bill.public_id),
    });
  }
  return { success: true };
}

/** How long a payment back may be taken back (Plan AR): a mistake is seen the same day. */
export const UNDO_REIMBURSE_HOURS = 24;
export const REASON_MAX = 500;

/**
 * A reimbursement marked paid back by mistake is taken back (Plan AR): within 24 hours, by a holder of fund.pay, always
 * saying why. It returns to "chờ hoàn"; the history keeps the line and the people it concerns are told.
 */
export async function undoReimbursed(env: Env, me: Me, billId: number, reason: unknown): Promise<Ok> {
  const text = String(reason ?? '').trim();
  if (!text) throw badRequest('Cần nêu lý do hoàn tác.');
  if (text.length > REASON_MAX) throw badRequest(`Lý do dài tối đa ${REASON_MAX} ký tự.`);
  if (!can(me, 'fund.pay')) throw forbidden('fund.pay');
  const bill = await loadBill(env, billId);
  if (bill.kind !== 'reimburse' || bill.status !== 'DONE' || !bill.reimbursed_at) throw badRequest('Khoản này chưa được hoàn nên không hoàn tác được.');
  if (!undoReimburseOpen(bill.reimbursed_at, Date.now())) throw badRequest(`Chỉ hoàn tác được trong ${UNDO_REIMBURSE_HOURS} giờ sau khi bấm Đã hoàn tiền.`);
  const res = await env.DB.prepare("UPDATE bills SET status = 'OPEN', reimbursed_at = NULL, reimbursed_by = NULL WHERE id = ? AND status = 'DONE'").bind(billId).run();
  if (res.meta.changes === 0) throw badRequest('Khoản này chưa được hoàn nên không hoàn tác được.');
  await recordBillEvent(env.DB, { billId, kind: 'edited', actorId: Number(me.memberId), note: `Hoàn tác "đã hoàn": ${text}` });
  await logEvent(env.DB, 'WARN', 'UNDO_REIMBURSED', `#${billId}: ${text}`, me.fullName);
  const to = [...new Set([bill.paid_by_member_id, bill.created_by])].filter((m) => m !== Number(me.memberId));
  if (to.length) {
    await deliver(env, to, { kind: 'UNREIMBURSED', title: `Khoản hoàn ứng quay lại chờ hoàn: ${bill.description}`, body: `${me.fullName}: ${text}`, link: billWorkLink(bill.public_id) });
  }
  return { success: true };
}

/** Still within the 24 hours to take a payment back. */
export const undoReimburseOpen = (reimbursedAt: string | null | undefined, nowMs: number): boolean =>
  Boolean(reimbursedAt) && nowMs - vnMs(reimbursedAt) <= UNDO_REIMBURSE_HOURS * 3_600_000;

/** After a reimbursement is approved: the people who pay the club's money back are told. Never throws. */
export async function reimbursementToPay(env: Env, billId: number, approverId: string): Promise<void> {
  try {
    const bill = await env.DB.prepare(
      'SELECT b.public_id, b.description, b.total_amount, b.paid_by_member_id, m.full_name FROM bills b JOIN members m ON m.id = b.paid_by_member_id WHERE b.id = ?',
    )
      .bind(billId)
      .first<{ public_id: string; description: string; total_amount: number; paid_by_member_id: number; full_name: string }>();
    if (!bill) return;
    const to = (await activeHoldersOf(env.DB, 'fund.pay')).filter((m) => m !== Number(approverId) && m !== bill.paid_by_member_id);
    if (to.length) {
      await deliver(env, to, {
        kind: 'REIMBURSE_TO_PAY',
        title: `Cần hoàn ${vnd(bill.total_amount)} cho ${bill.full_name}`,
        body: bill.description,
        // The khoản itself (Plan CS): Duyệt opens its dialog, and the mail finds whom to pay back from it.
        link: billWorkLink(bill.public_id),
      });
    }
  } catch {
    // The approval has committed; a notice that fails must not look like a failed approval.
  }
}
