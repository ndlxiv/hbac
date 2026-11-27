import { dueOf, vnDaysSince, vnIso, type BillMailKind, type BillMailRound } from '@hbac/contract';
import { getConfigValue } from '../db/config';
import { OWED_FROM } from '../db/owed';
import { logEvent } from '../db/log';
import type { Env } from '../env';
import { vietQrUrl } from '../lib/qr';
import { forbidden, notFound } from '../lib/errors';
import { openMailSession } from '../mail/send';
import { templates } from '../mail/templates';
import { MAIL_PAUSE_KEY } from './campaigns';
import { billMailFailed, debtReminded } from './events';

/**
 * Every mail about a bill, one row per member and kind (Plan BM, 24/10/2026).
 *
 * Bill #18 lost its notice because sending it was left to the creator's tab, which closed first.
 * Now the rows are written with the bill (or with the approval, the resend, the reminder), so what
 * is owed is known whatever happens to a browser: the screen that asked sends them in rounds and
 * shows the progress, the 5-minute job sends whatever is left a minute later and retries what
 * failed, and the bill shows who got it.
 */

/** A run holding a row this long has died (a Worker cut off mid-send): the row is taken again. */
const STALE_CLAIM = '-3 minutes';
/** A failed mail is tried again after this long, up to MAX_ATTEMPTS in all. */
const RETRY_AFTER = '-5 minutes';
export const MAX_ATTEMPTS = 3;
/** One round from a screen: short enough to answer in a few seconds, so the progress moves. */
export const SCREEN_ROUND = 8;

const NOW = "datetime('now', '+7 hours')";

/**
 * The statement that queues a bill's notice for everyone who owes on it (the payer owes nothing).
 * A statement, not a run, so creating a bill writes its splits and its mail in one batch.
 */
export function queueNoticeStatement(db: D1Database, billId: number): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO bill_mails (bill_id, member_id, kind)
       SELECT ?, s.member_id, 'notice' FROM splits s WHERE s.bill_id = ? AND s.paid_status = 'UNPAID'
       ON CONFLICT (bill_id, member_id, kind) DO UPDATE SET
         status = 'pending', attempts = 0, error = NULL, claimed_at = NULL, sent_at = NULL, queued_at = ${NOW}`,
    )
    .bind(billId, billId);
}

/** Queues the notice again for everyone still owing (approval, Gửi lại thông báo); returns how many. */
export async function queueNotice(env: Env, billId: number): Promise<number> {
  await queueNoticeStatement(env.DB, billId).run();
  const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM bill_mails WHERE bill_id = ? AND kind = 'notice' AND status = 'pending'")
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
    env.DB.prepare(
      `INSERT INTO bill_mails (bill_id, member_id, kind) VALUES ${due.map(() => "(?, ?, 'remind')").join(', ')}
       ON CONFLICT (bill_id, member_id, kind) DO UPDATE SET
         status = 'pending', attempts = 0, error = NULL, claimed_at = NULL, sent_at = NULL, queued_at = ${NOW}`,
    ).bind(...due.flatMap((r) => [billId, r.member_id])),
    env.DB.prepare(`UPDATE bills SET reminder_sent_at = ${NOW} WHERE id = ?`).bind(billId),
  ]);
  // "Quá hạn N ngày" counts from the due date, as Cá nhân says it (Plan CE A4).
  await debtReminded(env, billId, due.map((r) => ({ memberId: r.member_id, amount: r.amount, daysOverdue: dueOf(r.bill_date, threshold).daysPastDue })));
  return due.length;
}

/** Puts a bill's failed mails back in the queue (Gửi lại cho người lỗi); returns how many. */
export async function requeueFailed(env: Env, billId: number): Promise<number> {
  const res = await env.DB.prepare(
    "UPDATE bill_mails SET status = 'pending', attempts = 0, error = NULL, claimed_at = NULL WHERE bill_id = ? AND status = 'failed'",
  )
    .bind(billId)
    .run();
  return res.meta.changes ?? 0;
}

interface ClaimedRow {
  id: number;
  bill_id: number;
  member_id: number;
  kind: BillMailKind;
  attempts: number;
}

interface MailFacts {
  id: number;
  public_id: string;
  email: string | null;
  full_name: string;
  active: number;
  amount: number | null;
  transfer_content: string | null;
  paid_status: string | null;
  bill_status: string;
  description: string;
  bill_date: string;
  payer_name: string;
  payer_bank_code: string;
  payer_bank_number: string;
  payer_bank_owner: string;
}

/** Why a row has nothing to say any more, or null when it is still owed. */
export function skipReason(f: Pick<MailFacts, 'bill_status' | 'paid_status' | 'active' | 'email'>): string | null {
  if (f.bill_status !== 'OPEN') return 'Khoản không còn mở.';
  if (f.paid_status === null) return 'Không còn trên khoản.';
  if (f.paid_status !== 'UNPAID') return 'Đã trả hoặc đã báo chuyển khoản.';
  if (!f.active) return 'Tài khoản đang bị khoá.';
  if (!f.email) return 'Chưa có email.';
  return null;
}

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
 * Sends up to `limit` queued bill mails: one bill's (a screen's round) or anyone's (the 5-minute
 * job, which leaves rows younger than `minAgeSeconds` to the screen that queued them). Each row is
 * claimed by one UPDATE … RETURNING, so a screen and the job running together never mail anyone
 * twice. Every row is written as soon as its mail has gone or failed.
 */
export async function drainBillMails(env: Env, opts: { billId?: number; limit: number; minAgeSeconds?: number }): Promise<DrainResult> {
  const out: DrainResult = { sent: 0, failed: 0, skipped: 0, paused: false, bills: [] };
  if (Number((await env.CACHE.get(MAIL_PAUSE_KEY)) ?? 0) > Date.now()) return { ...out, paused: true };

  const filters: string[] = [];
  const binds: unknown[] = [];
  if (opts.billId) {
    filters.push('AND bill_id = ?');
    binds.push(opts.billId);
  }
  if (opts.minAgeSeconds) filters.push(`AND queued_at <= datetime('now', '+7 hours', '-${Math.floor(opts.minAgeSeconds)} seconds')`);
  const { results: rows } = await env.DB.prepare(
    `UPDATE bill_mails SET claimed_at = ${NOW}, attempts = attempts + 1
     WHERE id IN (
       SELECT id FROM bill_mails
       WHERE ((status = 'pending' AND (claimed_at IS NULL OR claimed_at <= datetime('now', '+7 hours', '${STALE_CLAIM}')))
           OR (status = 'failed' AND attempts < ${MAX_ATTEMPTS} AND claimed_at <= datetime('now', '+7 hours', '${RETRY_AFTER}')))
         ${filters.join(' ')}
       ORDER BY id LIMIT ?)
     RETURNING id, bill_id, member_id, kind, attempts`,
  )
    .bind(...binds, Math.max(1, Math.floor(opts.limit)))
    .all<ClaimedRow>();
  if (rows.length === 0) return out;
  rows.sort((a, b) => a.id - b.id);
  out.bills = [...new Set(rows.map((r) => r.bill_id))];

  const { results: factRows } = await env.DB.prepare(
    `SELECT q.id, b.public_id, m.email, m.full_name, m.active, s.amount, s.transfer_content, s.paid_status,
            b.status AS bill_status, b.description, ${OWED_FROM} AS bill_date,
            p.full_name AS payer_name, p.bank_code AS payer_bank_code, p.bank_number AS payer_bank_number, p.bank_owner AS payer_bank_owner
     FROM bill_mails q
     JOIN bills b ON b.id = q.bill_id
     JOIN members m ON m.id = q.member_id
     JOIN members p ON p.id = b.paid_by_member_id
     LEFT JOIN splits s ON s.bill_id = q.bill_id AND s.member_id = q.member_id
     WHERE q.id IN (${rows.map(() => '?').join(',')})`,
  )
    .bind(...rows.map((r) => r.id))
    .all<MailFacts>();
  const factsOf = new Map(factRows.map((f) => [f.id, f]));

  const [club, appUrl, threshold] = await Promise.all([
    getConfigValue(env.DB, 'CLUB_NAME', 'HBAC'),
    getConfigValue(env.DB, 'PUBLIC_APP_URL', ''),
    getConfigValue(env.DB, 'REMINDER_DAYS_THRESHOLD', '2').then(Number),
  ]);
  const finalFailures = new Map<number, number>();
  const session = await openMailSession(env);
  try {
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]!;
      const f = factsOf.get(row.id);
      const skip = f ? skipReason(f) : 'Khoản không còn.';
      if (skip || !f) {
        await env.DB.prepare("UPDATE bill_mails SET status = 'skipped', error = ?, claimed_at = NULL WHERE id = ?").bind(skip, row.id).run();
        out.skipped += 1;
        continue;
      }
      const vars = {
        memberName: f.full_name,
        billId: row.bill_id,
        publicId: f.public_id,
        description: f.description,
        amount: Number(f.amount),
        payerName: f.payer_name,
        transferContent: f.transfer_content ?? '',
        qrUrl: vietQrUrl({ bankCode: f.payer_bank_code, bankNumber: f.payer_bank_number, bankOwner: f.payer_bank_owner }, Number(f.amount), f.transfer_content ?? ''),
        appUrl,
      };
      const { subject, html } =
        row.kind === 'remind' ? templates.reminder({ ...vars, daysOverdue: dueOf(f.bill_date, threshold).daysPastDue }, club) : templates.billNotice(vars, club);
      const outcome = await session.send({ to: f.email!, subject, html });

      if (outcome.ok) {
        await env.DB.batch([
          env.DB.prepare(`UPDATE bill_mails SET status = 'sent', error = NULL, claimed_at = NULL, sent_at = ${NOW} WHERE id = ?`).bind(row.id),
          ...(row.kind === 'remind'
            ? [env.DB.prepare('UPDATE splits SET reminder_count = reminder_count + 1 WHERE bill_id = ? AND member_id = ?').bind(row.bill_id, row.member_id)]
            : []),
        ]);
        out.sent += 1;
        continue;
      }
      if (outcome.quotaExceeded) {
        // The account's limit, not this address: this row and the rest of the run go back untouched.
        const back = rows.slice(i).map((r) => r.id);
        await env.DB.prepare(
          `UPDATE bill_mails SET claimed_at = NULL, attempts = MAX(0, attempts - 1) WHERE id IN (${back.map(() => '?').join(',')})`,
        )
          .bind(...back)
          .run();
        await env.CACHE.put(MAIL_PAUSE_KEY, String(Date.now() + 3600_000), { expirationTtl: 7200 });
        out.paused = true;
        break;
      }
      // Failed: tried again by the 5-minute job, claimed_at being when it failed.
      await env.DB.prepare(`UPDATE bill_mails SET status = 'failed', error = ?, claimed_at = ${NOW} WHERE id = ?`)
        .bind(String(outcome.error ?? 'Lỗi không rõ').slice(0, 300), row.id)
        .run();
      out.failed += 1;
      if (row.attempts >= MAX_ATTEMPTS) finalFailures.set(row.bill_id, (finalFailures.get(row.bill_id) ?? 0) + 1);
    }
  } finally {
    await session.close();
  }

  await logEvent(
    env.DB,
    out.failed || out.paused ? 'WARN' : 'INFO',
    'BILL_MAIL',
    `${out.bills.map((b) => `#${b}`).join(' ')} sent=${out.sent} failed=${out.failed}${out.skipped ? ` skipped=${out.skipped}` : ''}${out.paused ? ' (quota)' : ''}`,
  );
  // A mail that failed for the last time: the bill's creator is told in the app (it also shows on the bill).
  for (const [billId, n] of finalFailures) await billMailFailed(env, billId, n);
  return out;
}

interface StatusRow {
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
export async function billMailStatus(env: Env, billId: number): Promise<BillMailRound[]> {
  const [{ results }, pause] = await Promise.all([
    env.DB.prepare(
      `SELECT q.kind, q.status, q.attempts, q.error, q.sent_at, q.claimed_at, q.member_id, m.full_name
       FROM bill_mails q JOIN members m ON m.id = q.member_id WHERE q.bill_id = ? ORDER BY m.full_name`,
    )
      .bind(billId)
      .all<StatusRow>(),
    env.CACHE.get(MAIL_PAUSE_KEY),
  ]);
  return summariseRounds(results, Number(pause ?? 0));
}

/** A creator's bills with mail that failed for good: how many each (Bill tôi tạo marks them). */
export async function failedMailCounts(env: Env, creatorId: number): Promise<Map<number, number>> {
  const { results } = await env.DB.prepare(
    `SELECT q.bill_id, COUNT(*) AS n FROM bill_mails q JOIN bills b ON b.id = q.bill_id
     WHERE b.created_by = ? AND q.status = 'failed' AND q.attempts >= ${MAX_ATTEMPTS} GROUP BY q.bill_id`,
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
