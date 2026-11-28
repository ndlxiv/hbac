import { dueOf, vnDaysSince, vnIso, type BillMailKind, type BillMailRound } from '@hbac/contract';
import { getConfigValue } from '../db/config';
import { OWED_FROM } from '../db/owed';
import type { Env } from '../env';
import { forbidden, notFound } from '../lib/errors';
import { MAIL_PAUSE_KEY } from './campaigns';
import { debtReminded } from './events';
import { drainOutbox, enqueueStatements, MAX_ATTEMPTS } from './outbox';
import type { OutboxKind } from './outbox-kinds';

/**
 * Every mail about a bill, one row per member and kind (Plan BM, 24/10/2026), kept in the system's one outbox since
 * Plan CL 3 (part 2, 27/11/2026): kinds `bill_notice` and `bill_remind`, `ref_id` the bill.
 *
 * Bill #18 lost its notice because sending it was left to the creator's tab, which closed first. The rows are written
 * with the bill (or with the approval, the resend, the reminder), so what is owed is known whatever happens to a
 * browser: the screen that asked sends them in rounds and shows the progress, the minute job sends whatever is left a
 * minute later and retries what failed, and the bill shows who got it. What each mail says, and when it is skipped,
 * is in outbox-kinds.ts; claiming, retrying and the quota hold in outbox.ts.
 */

export { MAX_ATTEMPTS };
/** One round from a screen: short enough to answer in a few seconds, so the progress moves. */
export const SCREEN_ROUND = 8;

const NOW = "datetime('now', '+7 hours')";
const BILL_KINDS: OutboxKind[] = ['bill_notice', 'bill_remind'];
const KIND_OF: Record<OutboxKind, BillMailKind | null> = { bill_notice: 'notice', bill_remind: 'remind', notification: null };

/**
 * The statement that queues a bill's notice for everyone who owes on it (the payer owes nothing).
 * A statement, not a run, so creating a bill writes its splits and its mail in one batch.
 */
export function queueNoticeStatement(db: D1Database, billId: number): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO mail_outbox (kind, ref_id, member_id)
       SELECT 'bill_notice', ?, s.member_id FROM splits s WHERE s.bill_id = ? AND s.paid_status = 'UNPAID'
       ON CONFLICT (kind, ref_id, member_id) DO UPDATE SET
         status = 'pending', attempts = 0, error = NULL, claimed_at = NULL, sent_at = NULL, queued_at = ${NOW}`,
    )
    .bind(billId, billId);
}

/** Queues the notice again for everyone still owing (approval, Gửi lại thông báo); returns how many. */
export async function queueNotice(env: Env, billId: number): Promise<number> {
  await queueNoticeStatement(env.DB, billId).run();
  const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM mail_outbox WHERE kind = 'bill_notice' AND ref_id = ? AND status = 'pending'")
    .bind(billId)
    .first<{ n: number }>();
  return Number(row?.n ?? 0);
}

/**
 * Queues a reminder on one bill. The daily job (`respectMaxReminders`) reminds who is overdue and
 * not yet reminded MAX_REMINDERS times; a person pressing "Nhắc N người chưa trả" decides, and
 * reminds every one of those N (24/10/2026: the button promised N and sent none on a bill younger
 * than the overdue threshold). The in-app reminder goes at once to everyone due, whatever later
 * happens to their mail, and the bill is marked reminded today (the payer's once-a-day rule reads it).
 */
export async function queueReminder(env: Env, billId: number, opts: { respectMaxReminders: boolean }): Promise<number> {
  const [threshold, maxReminders] = await Promise.all([
    getConfigValue(env.DB, 'REMINDER_DAYS_THRESHOLD', '2').then(Number),
    getConfigValue(env.DB, 'MAX_REMINDERS', '3').then(Number),
  ]);
  const { results } = await env.DB.prepare(
    `SELECT s.member_id, s.amount, s.reminder_count, ${OWED_FROM} AS bill_date
     FROM splits s JOIN bills b ON b.id = s.bill_id JOIN members m ON m.id = s.member_id
     WHERE s.bill_id = ? AND s.paid_status = 'UNPAID' AND b.status = 'OPEN' AND m.active = 1 AND m.email != ''`,
  )
    .bind(billId)
    .all<{ member_id: number; amount: number; reminder_count: number; bill_date: string }>();
  const due = results.filter((r) => {
    if (!opts.respectMaxReminders) return true;
    if (vnDaysSince(r.bill_date) <= threshold) return false;
    // 0 means unlimited.
    return !(opts.respectMaxReminders && maxReminders > 0 && r.reminder_count >= maxReminders);
  });
  if (due.length === 0) return 0;

  await env.DB.batch([
    ...enqueueStatements(env.DB, due.map((r) => ({ kind: 'bill_remind' as const, refId: billId, memberId: r.member_id }))),
    env.DB.prepare(`UPDATE bills SET reminder_sent_at = ${NOW} WHERE id = ?`).bind(billId),
  ]);
  // "Quá hạn N ngày" counts from the due date, as Cá nhân says it (Plan CE A4).
  await debtReminded(env, billId, due.map((r) => ({ memberId: r.member_id, amount: r.amount, daysOverdue: dueOf(r.bill_date, threshold).daysPastDue })));
  return due.length;
}

/** Puts a bill's failed mails back in the queue (Gửi lại cho người lỗi); returns how many. */
export async function requeueFailed(env: Env, billId: number): Promise<number> {
  const res = await env.DB.prepare(
    "UPDATE mail_outbox SET status = 'pending', attempts = 0, error = NULL, claimed_at = NULL WHERE kind IN ('bill_notice', 'bill_remind') AND ref_id = ? AND status = 'failed'",
  )
    .bind(billId)
    .run();
  return res.meta.changes ?? 0;
}

export { billMailSkip as skipReason } from './outbox-kinds';

export interface DrainResult {
  sent: number;
  failed: number;
  skipped: number;
  /** The account's sending limit was hit: everything waits an hour. */
  paused: boolean;
  /** Bills whose rows moved in this run (their screens are told). */
  bills: number[];
}

/**
 * Sends up to `limit` queued bill mails: one bill's (a screen's round) or anyone's (the minute job, which leaves rows
 * younger than `minAgeSeconds` to the screen that queued them). Claimed once, so a screen and the job never mail
 * anyone twice.
 */
export async function drainBillMails(env: Env, opts: { billId?: number; limit: number; minAgeSeconds?: number }): Promise<DrainResult> {
  const r = await drainOutbox(env, { kinds: BILL_KINDS, ...(opts.billId !== undefined ? { refId: opts.billId } : {}), limit: opts.limit, ...(opts.minAgeSeconds ? { minAgeSeconds: opts.minAgeSeconds } : {}) });
  return { sent: r.sent, failed: r.failed, skipped: r.skipped, paused: r.paused, bills: [...new Set(r.touched.filter((t) => KIND_OF[t.kind]).map((t) => t.refId))] };
}

export interface StatusRow {
  kind: BillMailKind;
  status: 'pending' | 'sent' | 'failed' | 'skipped';
  attempts: number;
  error: string | null;
  sent_at: string | null;
  claimed_at: string | null;
  member_id: number;
  full_name: string;
}

/** What the bill shows of its mail: one round per kind, latest state of each member's row. */
export function summariseRounds(rows: StatusRow[], pausedUntil = 0, nowMs = Date.now()): BillMailRound[] {
  const rounds: BillMailRound[] = [];
  for (const kind of ['notice', 'remind'] as const) {
    const mine = rows.filter((r) => r.kind === kind);
    if (mine.length === 0) continue;
    const count = (s: StatusRow['status']) => mine.filter((r) => r.status === s).length;
    const times = mine.flatMap((r) => (r.status === 'sent' ? [r.sent_at] : r.status === 'failed' ? [r.claimed_at] : [])).filter((t): t is string => Boolean(t));
    const last = times.sort().at(-1);
    const round: BillMailRound = {
      kind,
      total: mine.length,
      sent: count('sent'),
      failed: count('failed'),
      skipped: count('skipped'),
      pending: count('pending'),
      ...(last ? { lastAt: vnIso(last) } : {}),
      failures: mine
        .filter((r) => r.status === 'failed')
        .map((r) => ({ memberId: String(r.member_id), memberName: r.full_name, error: r.error ?? '', willRetry: r.attempts < MAX_ATTEMPTS })),
      skips: mine.filter((r) => r.status === 'skipped').map((r) => ({ memberId: String(r.member_id), memberName: r.full_name, reason: r.error ?? '' })),
    };
    if (pausedUntil > nowMs && (round.pending > 0 || round.failures.some((f) => f.willRetry))) {
      round.paused = 'Đã chạm hạn mức gửi mail của tài khoản; hệ thống tự gửi tiếp sau ít phút.';
    }
    rounds.push(round);
  }
  return rounds;
}

/** A bill's mail as its creator, payer and approvers see it. */
/** The statement behind a bill's mail status, for a caller batching it with its own reads. */
export const billMailStatusQuery = (db: D1Database, billId: number): D1PreparedStatement =>
  db.prepare(
    `SELECT CASE q.kind WHEN 'bill_notice' THEN 'notice' ELSE 'remind' END AS kind, q.status, q.attempts, q.error, q.sent_at, q.claimed_at, q.member_id, m.full_name
     FROM mail_outbox q JOIN members m ON m.id = q.member_id WHERE q.kind IN ('bill_notice', 'bill_remind') AND q.ref_id = ? ORDER BY m.full_name`,
  ).bind(billId);

export async function billMailStatus(env: Env, billId: number): Promise<BillMailRound[]> {
  const [{ results }, pause] = await Promise.all([billMailStatusQuery(env.DB, billId).all<StatusRow>(), env.CACHE.get(MAIL_PAUSE_KEY)]);
  return summariseRounds(results, Number(pause ?? 0));
}

/** A creator's bills with mail that failed for good: how many each (Bill tôi tạo marks them). */
export async function failedMailCounts(env: Env, creatorId: number): Promise<Map<number, number>> {
  const { results } = await env.DB.prepare(
    `SELECT q.ref_id AS bill_id, COUNT(*) AS n FROM mail_outbox q JOIN bills b ON b.id = q.ref_id
     WHERE q.kind IN ('bill_notice', 'bill_remind') AND b.created_by = ? AND q.status = 'failed' AND q.attempts >= ${MAX_ATTEMPTS} GROUP BY q.ref_id`,
  )
    .bind(creatorId)
    .all<{ bill_id: number; n: number }>();
  return new Map(results.map((r) => [r.bill_id, Number(r.n)]));
}

/** Who sees and sends a bill's mail: its creator, its payer, approvers. */
export function mayHandleBillMail(actor: { memberId: string; permissions: readonly string[] }, bill: { created_by: number; paid_by_member_id: number }): boolean {
  const me = String(actor.memberId);
  return me === String(bill.created_by) || me === String(bill.paid_by_member_id) || actor.permissions.includes('bills.approve');
}

/** One round from a screen (sendBillMail): sends up to SCREEN_ROUND of this bill's queue, answers how it stands. */
export async function sendBillMailRound(env: Env, actor: { memberId: string; permissions: readonly string[] }, billId: number): Promise<BillMailRound[]> {
  const bill = await env.DB.prepare('SELECT created_by, paid_by_member_id FROM bills WHERE id = ?')
    .bind(billId)
    .first<{ created_by: number; paid_by_member_id: number }>();
  if (!bill) throw notFound(`Không tìm thấy Khoản #${billId}.`);
  if (!mayHandleBillMail(actor, bill)) throw forbidden(`mail của khoản #${billId}`);
  await drainBillMails(env, { billId, limit: SCREEN_ROUND });
  return billMailStatus(env, billId);
}
