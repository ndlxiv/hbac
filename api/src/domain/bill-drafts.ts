import { vnIso, type BillDraftData, type BillKind, type Me, type Ok, type ServerBillDraft } from '@hbac/contract';
import type { Env } from '../env';
import { badRequest } from '../lib/errors';

/**
 * The bill a member is writing, kept on their account (Plan BO) so it is there on another device
 * and after the tab is gone. One per member; every statement is scoped by member_id. Never read by
 * a public handler, and it never creates a bill: that stays the create screen's button.
 */

/** Generous caps: a draft may be unfinished, but it may not be a dump. */
const MAX = { desc: 500, people: 300, tag: 20, id: 12, money: 1_000_000_000_000 };

const money = (v: unknown): number => (Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) <= MAX.money ? (v as number) : 0);

/** What is kept of whatever was sent: wrong shapes become empty values, never an error. */
export function sanitizeBillDraft(raw: unknown): BillDraftData {
  const d = (raw ?? {}) as Record<string, unknown>;
  const kind: BillKind = d.kind === 'reimburse' ? 'reimburse' : 'split';
  const id = (v: unknown) => (typeof v === 'string' && /^\d{1,12}$/.test(v) ? v : null);
  const selected: string[] = [];
  for (const v of Array.isArray(d.selected) ? d.selected : []) {
    const m = id(v);
    if (m && !selected.includes(m) && selected.length < MAX.people) selected.push(m);
  }
  const custom: Record<string, number> = {};
  for (const [k, v] of Object.entries((d.custom && typeof d.custom === 'object' ? d.custom : {}) as Record<string, unknown>)) {
    if (id(k) && Object.keys(custom).length < MAX.people) custom[k] = money(v);
  }
  const date = typeof d.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.date) ? d.date : '';
  const tag = typeof d.tag === 'string' && /^(event|project):\d{1,10}$/.test(d.tag) ? d.tag : '';
  const step = Number.isInteger(d.step) && (d.step as number) >= 1 && (d.step as number) <= 6 ? (d.step as number) : 1;
  return {
    kind,
    desc: String(d.desc ?? '').slice(0, MAX.desc),
    amount: money(d.amount),
    date,
    payer: id(d.payer) ?? '',
    selected,
    mode: d.mode === 2 ? 2 : 1,
    custom,
    tag,
    sendEmail: d.sendEmail !== false,
    step,
  };
}

/** Something worth keeping: an amount, a description or people. Nothing of those left means the draft is gone. */
export function draftHasContent(d: BillDraftData): boolean {
  return d.amount > 0 || d.desc.trim() !== '' || d.selected.length > 0;
}

function mustWrite(actor: Me): void {
  if (actor.status === 'alumni') throw badRequest('Cựu thành viên không tạo khoản mới được.');
}

export async function getBillDraft(env: Env, actor: Me): Promise<ServerBillDraft | null> {
  const row = await env.DB.prepare('SELECT data, saved_at FROM bill_drafts WHERE member_id = ?')
    .bind(Number(actor.memberId))
    .first<{ data: string; saved_at: string }>();
  if (!row) return null;
  try {
    return { data: sanitizeBillDraft(JSON.parse(row.data)), savedAt: vnIso(row.saved_at) };
  } catch {
    return null;
  }
}

export async function saveBillDraft(env: Env, actor: Me, raw: unknown): Promise<{ savedAt: string }> {
  mustWrite(actor);
  const data = sanitizeBillDraft(raw);
  // Nothing left of it: the draft is deleted rather than kept empty.
  if (!draftHasContent(data)) {
    await deleteBillDraft(env, actor);
    return { savedAt: '' };
  }
  const row = await env.DB.prepare(
    `INSERT INTO bill_drafts (member_id, data) VALUES (?, ?)
     ON CONFLICT (member_id) DO UPDATE SET data = excluded.data, saved_at = datetime('now', '+7 hours')
     RETURNING saved_at`,
  ).bind(Number(actor.memberId), JSON.stringify(data)).first<{ saved_at: string }>();
  return { savedAt: vnIso(row?.saved_at ?? '') ?? '' };
}

export async function deleteBillDraft(env: Env, actor: Me): Promise<Ok> {
  await env.DB.prepare('DELETE FROM bill_drafts WHERE member_id = ?').bind(Number(actor.memberId)).run();
  return { success: true };
}
