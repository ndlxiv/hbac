import type { BillLiveMessage } from '@hbac/contract';
import type { Env } from '../env';

/** Who reads the club's money beyond a bill's own people: approvers and those shown the statistics. */
const MONEY_READERS = ['bills.approve', 'reports.view', 'reports.team', 'members.manage'] as const;

function hub(env: Env) {
  return env.TASK_HUB!.get(env.TASK_HUB!.idFromName('club'));
}

/**
 * Tells the open screens of everyone concerned that a bill changed (Plan BM): its creator, payer and
 * members, approvers and the readers of the club's money, the person acting included (their other
 * tabs and devices). Only the bill's number travels; each screen reads again what it may read.
 * 'mail' (a round of its mail moved) goes to who sees the bill's mail only. Never throws, never
 * delays the answer.
 */
export async function pushBillChanged(env: Env, billId: number, what: BillLiveMessage['what'] = 'money'): Promise<void> {
  if (!env.TASK_HUB || !Number.isInteger(billId) || billId <= 0) return;
  const work = (async () => {
    const own = `SELECT created_by AS id FROM bills WHERE id = ?1 UNION SELECT paid_by_member_id FROM bills WHERE id = ?1`;
    const sql =
      what === 'mail'
        ? `${own} UNION ${holders(['bills.approve'])}`
        : `${own} UNION SELECT member_id FROM splits WHERE bill_id = ?1 UNION ${holders(MONEY_READERS)}`;
    const { results } = await env.DB.prepare(sql).bind(billId).all<{ id: number }>();
    const msg = JSON.stringify({ kind: 'bill', billId, what } satisfies BillLiveMessage);
    const pairs = [...new Set(results.map((r) => Number(r.id)))].map((id) => [id, msg]);
    if (pairs.length === 0) return;
    await hub(env).fetch('https://hub/notify', { method: 'POST', body: JSON.stringify(pairs) });
  })().catch((e) => console.warn('bill push failed:', e instanceof Error ? e.message : e));
  if (env.defer) env.defer(work);
  else await work;
}

/** Active members holding any of these permissions (the system role holds them all). */
function holders(perms: readonly string[]): string {
  const list = perms.map((p) => `'${p}'`).join(', ');
  return `SELECT DISTINCT m.id FROM members m
    JOIN member_roles mr ON mr.member_id = m.id
    JOIN roles r ON r.id = mr.role_id
    LEFT JOIN role_permissions rp ON rp.role_id = r.id AND rp.permission IN (${list})
    WHERE m.active = 1 AND (r.is_system = 1 OR rp.permission IS NOT NULL)`;
}

/** The bill a write under /bills touched: its first argument, or the new bill's id (createBill). */
export function billOfWrite(name: string, args: unknown[], result: unknown): number | null {
  const id = name === 'createBill' ? (result as { billId?: unknown } | null)?.billId : args[0];
  const n = Number(id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** Writes that move only a bill's mail, not its money: their push goes to who sees the mail. */
export const MAIL_ONLY_WRITES = new Set(['sendBillMail', 'triggerBillAction']);

/**
 * A bill deleted for good (Plan CG): its own people can no longer be read from it once it is gone, so the
 * caller reads them first and they are told here; the router's push after the write still reaches the
 * money readers. Never throws, never delays the answer.
 */
export async function pushBillDeleted(env: Env, billId: number, memberIds: number[]): Promise<void> {
  if (!env.TASK_HUB || memberIds.length === 0) return;
  const msg = JSON.stringify({ kind: 'bill', billId, what: 'money' } satisfies BillLiveMessage);
  const pairs = [...new Set(memberIds)].map((id) => [id, msg]);
  const work = hub(env)
    .fetch('https://hub/notify', { method: 'POST', body: JSON.stringify(pairs) })
    .then(() => undefined)
    .catch((e) => console.warn('bill push failed:', e instanceof Error ? e.message : e));
  if (env.defer) env.defer(work);
  else await work;
}
