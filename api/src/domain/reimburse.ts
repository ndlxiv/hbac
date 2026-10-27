import type { AttachmentFile, BillAttachment, BillTag, Me, Ok, Reimbursement, UploadAttachmentInput } from '@hbac/contract';
import { vnIso } from '@hbac/contract';
import { getConfigValue } from '../db/config';
import { logEvent } from '../db/log';
import { activeHoldersOf } from '../db/notification-delivery';
import type { BillRow } from '../db/types';
import type { Env } from '../env';
import { badRequest, forbidden, notFound } from '../lib/errors';
import { cleanFilename, decodeUpload, sniffImage } from '../lib/image';
import { transferContent, vietQrUrl } from '../lib/qr';
import { deliver } from './inbox';
import { can } from './rbac';

/**
 * Reimbursements from the club fund, and receipts on bills (Plan R).
 *
 * A reimbursement is a bill of kind 'reimburse' with no splits: approved like
 * any bill, then paid back by a holder of bills.approve, who is shown the
 * requester's bank details for that one purpose.
 *
 * Receipts are private. Their bytes sit in R2 under receipt/…, a prefix the
 * public media route never serves (MEDIA_KEY_PATTERN is img/ only); they are
 * read through getBillAttachment, which checks who may see the bill.
 */

const MAX_ATTACHMENTS = 5;
const vnd = (n: number) => `${n.toLocaleString('vi-VN')} đ`;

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
  if (bill.created_by === id || bill.paid_by_member_id === id || can(me, 'bills.approve')) return true;
  return Boolean(await env.DB.prepare('SELECT 1 FROM splits WHERE bill_id = ? AND member_id = ?').bind(bill.id, id).first());
}

/** Receipts stay once a reimbursement is paid back: they are the record of why the money left. */
const frozen = (bill: BillRow) => bill.status === 'REJECTED' || bill.status === 'CANCELLED' || (bill.kind === 'reimburse' && bill.status === 'DONE');

/** May add receipts: the creator or the payer (or an approver), while the bill is still in play. */
export function mayAttach(me: Me, bill: BillRow): boolean {
  const id = Number(me.memberId);
  return !frozen(bill) && (bill.created_by === id || bill.paid_by_member_id === id || can(me, 'bills.approve'));
}

export async function listAttachments(env: Env, billId: number): Promise<BillAttachment[]> {
  const { results } = await env.DB.prepare(
    `SELECT a.id, a.name, a.content_type, a.size, a.created_at, m.full_name AS uploaded_by_name
     FROM bill_attachments a JOIN members m ON m.id = a.uploaded_by WHERE a.bill_id = ? ORDER BY a.id`,
  )
    .bind(billId)
    .all<{ id: number; name: string; content_type: string; size: number; created_at: string; uploaded_by_name: string }>();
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

export async function getReimbursements(env: Env): Promise<Reimbursement[]> {
  const club = await getConfigValue(env.DB, 'CLUB_NAME', 'HBAC');
  const { results } = await env.DB.prepare(
    `SELECT b.id, b.description, b.total_amount, b.bill_date, b.paid_by_member_id, m.full_name,
            m.bank_code, m.bank_number, m.bank_owner, ${TAG_COLUMNS},
            (SELECT COUNT(*) FROM bill_attachments a WHERE a.bill_id = b.id) AS attachment_count
     FROM bills b JOIN members m ON m.id = b.paid_by_member_id ${TAG_JOINS}
     WHERE b.kind = 'reimburse' AND b.status = 'OPEN'
     ORDER BY b.bill_date, b.id`,
  ).all<TagRow & {
    id: number; description: string; total_amount: number; bill_date: string; paid_by_member_id: number; full_name: string;
    bank_code: string | null; bank_number: string | null; bank_owner: string | null; attachment_count: number;
  }>();
  return results.map((r) => {
    const content = transferContent(club, r.id, r.full_name);
    const bank = { bankCode: r.bank_code ?? '', bankNumber: r.bank_number ?? '', bankOwner: r.bank_owner ?? '' };
    return {
      billId: r.id,
      description: r.description,
      amount: r.total_amount,
      date: r.bill_date,
      requesterId: String(r.paid_by_member_id),
      requesterName: r.full_name,
      ...bank,
      qrUrl: vietQrUrl(bank, r.total_amount, content),
      transferContent: content,
      tag: toTag(r),
      attachmentCount: r.attachment_count,
    };
  });
}

export async function markReimbursed(env: Env, me: Me, billId: number): Promise<Ok> {
  const bill = await loadBill(env, billId);
  if (bill.kind !== 'reimburse') throw badRequest(`Khoản #${billId} không phải khoản hoàn ứng.`);
  const own = ownReimbursementProblem(me, bill);
  if (own) throw badRequest(own);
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
      link: `/approvals?bill=${billId}`,
    });
  }
  return { success: true };
}

/** After a reimbursement is approved: the people who pay the club's money back are told. Never throws. */
export async function reimbursementToPay(env: Env, billId: number, approverId: string): Promise<void> {
  try {
    const bill = await env.DB.prepare(
      'SELECT b.description, b.total_amount, b.paid_by_member_id, m.full_name FROM bills b JOIN members m ON m.id = b.paid_by_member_id WHERE b.id = ?',
    )
      .bind(billId)
      .first<{ description: string; total_amount: number; paid_by_member_id: number; full_name: string }>();
    if (!bill) return;
    const to = (await activeHoldersOf(env.DB, 'bills.approve')).filter((m) => m !== Number(approverId) && m !== bill.paid_by_member_id);
    if (to.length) {
      await deliver(env, to, {
        kind: 'REIMBURSE_TO_PAY',
        title: `Cần hoàn ${vnd(bill.total_amount)} cho ${bill.full_name}`,
        body: bill.description,
        link: '/approvals',
      });
    }
  } catch {
    // The approval has committed; a notice that fails must not look like a failed approval.
  }
}
