import { bankComplete, buildMyActions, dueOf, vnDate, type Me, type MyAction } from '@hbac/contract';
import { getConfigValue } from '../db/config';
import { OWED_FROM } from '../db/owed';
import type { Env } from '../env';
import { getMyUpcoming } from './club-events';
import { getPendingCounts } from './queries';
import { can } from './rbac';

/**
 * "Việc của bạn" (Plan CN 1): what waits on the caller, from what already exists (shares, khoản, tasks,
 * announcements, events, their own bank account). Their own only; the counts of the club's queues only for those
 * who work them, as getPendingCounts already decides.
 */
export async function getMyActions(env: Env, me: Me, nowMs = Date.now()): Promise<MyAction[]> {
  const memberId = Number(me.memberId);
  const today = vnDate(nowMs);
  const soon = vnDate(nowMs + 2 * 86_400_000);
  const week = vnDate(nowMs + 7 * 86_400_000);
  const manager = can(me, 'tasks.manage');
  const active = me.status === 'active';
  const [counts, upcoming, threshold, batch] = await Promise.all([
    getPendingCounts(env, me),
    active ? getMyUpcoming(env, me, nowMs) : Promise.resolve({ events: [], tasks: [] }),
    getConfigValue(env.DB, 'REMINDER_DAYS_THRESHOLD', '2').then(Number),
    env.DB.batch([
      env.DB.prepare(
        `SELECT p.full_name AS payer, SUM(s.amount) AS total, COUNT(*) AS n, MIN(${OWED_FROM}) AS opened
         FROM splits s JOIN bills b ON b.id = s.bill_id JOIN members p ON p.id = b.paid_by_member_id
         WHERE s.member_id = ? AND s.paid_status = 'UNPAID' AND b.status = 'OPEN' AND b.paid_by_member_id != ?
         GROUP BY b.paid_by_member_id ORDER BY opened`,
      ).bind(memberId, memberId),
      env.DB.prepare(
        `SELECT t.public_id, t.title, p.name AS project, t.due_date,
           COALESCE((SELECT a2.from_status = 'review' FROM task_activity a2
             WHERE a2.task_id = t.id AND a2.kind = 'status' ORDER BY a2.id DESC LIMIT 1), 0) AS returned
         FROM tasks t JOIN task_assignees a ON a.task_id = t.id JOIN projects p ON p.id = t.project_id
         WHERE a.member_id = ? AND t.status IN ('todo', 'doing') AND p.archived_at IS NULL AND (t.due_date <= ? OR COALESCE((SELECT a2.from_status = 'review' FROM task_activity a2
             WHERE a2.task_id = t.id AND a2.kind = 'status' ORDER BY a2.id DESC LIMIT 1), 0) = 1)
         ORDER BY returned DESC, t.due_date IS NULL, t.due_date LIMIT 10`,
      ).bind(memberId, soon),
      env.DB.prepare(
        `SELECT COUNT(*) AS n, MIN(t.public_id) AS public_id FROM tasks t JOIN projects p ON p.id = t.project_id
         WHERE t.status = 'review' AND p.archived_at IS NULL
           AND (? = 1 OR EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id = t.project_id AND pm.member_id = ? AND pm.role = 'manager'))`,
      ).bind(manager ? 1 : 0, memberId),
    ]),
  ]);
  const [owed, tasks, review] = batch as [D1Result<{ payer: string; total: number; n: number; opened: string }>, D1Result<{ public_id: string; title: string; project: string; due_date: string | null; returned: number }>, D1Result<{ n: number; public_id: string | null }>];
  return buildMyActions({
    today,
    owed: owed.results.map((o) => ({ payerName: o.payer, total: Number(o.total), count: Number(o.n), due: dueOf(o.opened, threshold, nowMs).dueDate })),
    toConfirm: counts.ownerPending,
    toApprove: counts.pendingBills,
    toReimburse: counts.reimbursePending,
    tasks: active ? tasks.results.map((t) => ({ publicId: t.public_id, title: t.title, projectName: t.project, due: t.due_date, returned: Boolean(t.returned) })) : [],
    toReview: active ? Number(review.results[0]?.n ?? 0) : 0,
    reviewPublicId: review.results[0]?.public_id ?? null,
    toAck: counts.acknowledgements ?? 0,
    toApproveMail: counts.campaignsToApprove ?? 0,
    events: upcoming.events.filter((e) => e.startsAt.slice(0, 10) <= week).map((e) => ({ title: e.title, startsAt: e.startsAt, location: e.location })),
    bankMissing: active && !bankComplete(me),
  });
}
