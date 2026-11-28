import { logEvent } from '../db/log';
import type { Env } from '../env';
import { openMailSession } from '../mail/send';
import { MAIL_PAUSE_KEY } from './campaigns';
import { KIND_HANDLERS, type Composed, type OutboxKind, type OutboxRow } from './outbox-kinds';

/**
 * The outbox for the system's own mail (Plan CL 3, option A, docs/mail-architecture.md): one table, one way to claim,
 * send, retry and stop at a limit, for what used to be three queues each with its own copy of that logic.
 *
 * - `enqueue…` writes rows, in the batch of the change itself where it can (a khoản's notice goes with its splits).
 * - `sendNow` sends them at once in the background (`env.defer`): nobody waits on Gmail, and a failed mail never
 *   looks like a failed change.
 * - `drainOutbox` is what both use; the minute job calls it for rows a run left behind and failed ones due a retry.
 *
 * What a mail says is written when it is sent, by its kind (outbox-kinds.ts): a khoản paid before its turn, a member
 * who has left, is skipped rather than mailed something no longer true.
 */
export const MAX_ATTEMPTS = 3;
export const NOW = "datetime('now', '+7 hours')";
/** A claim this old was cut off mid-send (the platform's limit, a crash): taken again. */
const STALE_CLAIM = '-3 minutes';
/** A failed mail is tried again this long after it failed. */
const RETRY_AFTER = '-5 minutes';
/** A run stops sending after this long and hands the rest back (inside waitUntil it has about 30 s). */
const RUN_MS = 20_000;
/** Rows per INSERT: D1 binds at most 100 parameters, a row binds 3. */
const ROWS_PER_INSERT = 30;

export interface OutboxItem {
  kind: OutboxKind;
  refId: number;
  memberId: number;
}

/**
 * Statements queueing these mails. A row already there for the same kind, record and person is put back to pending
 * (a notice sent again, a reminder repeated), its tries counted from zero.
 */
export function enqueueStatements(db: D1Database, items: readonly OutboxItem[]): D1PreparedStatement[] {
  const seen = new Set<string>();
  const unique = items.filter((i) => {
    const key = `${i.kind}:${i.refId}:${i.memberId}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const out: D1PreparedStatement[] = [];
  for (let i = 0; i < unique.length; i += ROWS_PER_INSERT) {
    const part = unique.slice(i, i + ROWS_PER_INSERT);
    out.push(
      db
        .prepare(
          `INSERT INTO mail_outbox (kind, ref_id, member_id) VALUES ${part.map(() => '(?, ?, ?)').join(', ')}
           ON CONFLICT (kind, ref_id, member_id) DO UPDATE SET
             status = 'pending', attempts = 0, error = NULL, claimed_at = NULL, sent_at = NULL, queued_at = ${NOW}`,
        )
        .bind(...part.flatMap((x) => [x.kind, x.refId, x.memberId])),
    );
  }
  return out;
}

/** Queues and returns how many rows wait; for callers outside a batch. */
export async function enqueue(env: Env, items: readonly OutboxItem[]): Promise<void> {
  const statements = enqueueStatements(env.DB, items);
  if (statements.length) await env.DB.batch(statements);
}

export interface OutboxScope {
  kind?: OutboxKind;
  /** Several kinds at once (a khoản's notice and reminders). */
  kinds?: OutboxKind[];
  refId?: number;
  /** Several records of the kind (the inbox rows a notification just wrote). */
  refIds?: number[];
  /** The inbox rows of one announcement (Gửi kèm email), however many: read by a subquery, not a list of ids. */
  announcementId?: number;
  /** Only these members' rows (with kind and refId). */
  memberIds?: number[];
}

/**
 * Sends what was just queued, in the background (a request's answer does not wait) or right away where nothing would
 * outlive the call (the cron, a test). Never throws.
 */
export async function sendNow(env: Env, scope: OutboxScope, limit = 50): Promise<void> {
  const run = drainOutbox(env, { ...scope, limit }).then(
    () => undefined,
    (e) => logEvent(env.DB, 'WARN', 'OUTBOX_FAILED', String(e).slice(0, 200)).catch(() => undefined),
  );
  if (env.defer) env.defer(run);
  else await run;
}

export interface OutboxDrain {
  sent: number;
  failed: number;
  skipped: number;
  paused: boolean;
  /** Records whose mail moved, per kind: screens showing them are told (a khoản's mail status). */
  touched: Array<{ kind: OutboxKind; refId: number }>;
}

/**
 * Claims and sends: the rows in scope that are pending (or whose claim went stale) and the failed ones due another try.
 * `minAgeSeconds` leaves rows younger than that to the run that queued them (the minute job). A quota answer puts this
 * row and the rest of the run back and holds every queue an hour, as before.
 */
export async function drainOutbox(env: Env, opts: OutboxScope & { limit: number; minAgeSeconds?: number }): Promise<OutboxDrain> {
  const out: OutboxDrain = { sent: 0, failed: 0, skipped: 0, paused: false, touched: [] };
  if (Number((await env.CACHE.get(MAIL_PAUSE_KEY)) ?? 0) > Date.now()) return { ...out, paused: true };

  const filters: string[] = [];
  const binds: unknown[] = [];
  if (opts.kind) {
    filters.push('AND kind = ?');
    binds.push(opts.kind);
  }
  if (opts.kinds?.length) {
    filters.push(`AND kind IN (${opts.kinds.map(() => '?').join(',')})`);
    binds.push(...opts.kinds);
  }
  if (opts.refId !== undefined) {
    filters.push('AND ref_id = ?');
    binds.push(opts.refId);
  }
  if (opts.refIds?.length) {
    filters.push(`AND ref_id IN (${opts.refIds.map(() => '?').join(',')})`);
    binds.push(...opts.refIds);
  }
  if (opts.announcementId !== undefined) {
    filters.push("AND kind = 'notification' AND ref_id IN (SELECT id FROM notifications WHERE announcement_id = ?)");
    binds.push(opts.announcementId);
  }
  if (opts.memberIds?.length) {
    filters.push(`AND member_id IN (${opts.memberIds.map(() => '?').join(',')})`);
    binds.push(...opts.memberIds);
  }
  if (opts.minAgeSeconds) filters.push(`AND queued_at <= datetime('now', '+7 hours', '-${Math.floor(opts.minAgeSeconds)} seconds')`);
  const { results: claimed } = await env.DB.prepare(
    `UPDATE mail_outbox SET claimed_at = ${NOW}, attempts = attempts + 1
     WHERE id IN (
       SELECT id FROM mail_outbox
       WHERE ((status = 'pending' AND (claimed_at IS NULL OR claimed_at <= datetime('now', '+7 hours', '${STALE_CLAIM}')))
           OR (status = 'failed' AND attempts < ${MAX_ATTEMPTS} AND claimed_at <= datetime('now', '+7 hours', '${RETRY_AFTER}')))
         ${filters.join(' ')}
       ORDER BY id LIMIT ?)
     RETURNING id, kind, ref_id, member_id, attempts`,
  )
    .bind(...binds, Math.max(1, Math.floor(opts.limit)))
    .all<OutboxRow>();
  if (claimed.length === 0) return out;
  const rows = [...claimed].sort((a, b) => a.id - b.id);
  const touched = new Map<string, { kind: OutboxKind; refId: number }>();
  for (const r of rows) touched.set(`${r.kind}:${r.ref_id}`, { kind: r.kind, refId: r.ref_id });
  out.touched = [...touched.values()];

  // Each kind writes its rows' mail from what is true now, in one read per kind.
  const composed = new Map<number, Composed>();
  for (const kind of new Set(rows.map((r) => r.kind))) {
    const mine = rows.filter((r) => r.kind === kind);
    for (const [id, c] of await KIND_HANDLERS[kind].compose(env, mine)) composed.set(id, c);
  }

  const sentRows: OutboxRow[] = [];
  const skippedRows: OutboxRow[] = [];
  const failedRows: OutboxRow[] = [];
  const finalFailures: OutboxRow[] = [];
  // Rows not reached before the time is up, or after a limit, go back to the queue as they were (below).
  const putBackRows = async (list: OutboxRow[]) => {
    const back = list.map((r) => r.id);
    for (let k = 0; k < back.length; k += 90) {
      const part = back.slice(k, k + 90);
      // A retried row ('failed') keeps a time, so the job tries it again in 5 minutes; NULL would never match.
      await env.DB.prepare(
        `UPDATE mail_outbox SET claimed_at = CASE WHEN status = 'failed' THEN ${NOW} ELSE NULL END, attempts = MAX(0, attempts - 1) WHERE id IN (${part.map(() => '?').join(',')})`,
      ).bind(...part).run();
    }
  };
  const startedAt = Date.now();
  const session = await openMailSession(env);
  try {
    // Plan CV: a Cloudflare account sends several at once; an SMTP one, one at a time (a group of one, as before).
    const width = await session.parallel({ system: true });
    for (let i = 0; i < rows.length; i += width) {
      // Inside waitUntil the platform stops a run about 30 s after the answer: stop sending first and hand the rest
      // back, so a mail is never sent and left unmarked (it would go twice) and the session closes.
      if (Date.now() - startedAt > RUN_MS) {
        await putBackRows(rows.slice(i));
        break;
      }
      const group: Array<{ row: OutboxRow; mail: Exclude<Composed, { skip: string }> }> = [];
      for (const row of rows.slice(i, i + width)) {
        const mail = composed.get(row.id) ?? { skip: 'Không còn gì để báo.' };
        if ('skip' in mail) {
          await env.DB.prepare(`UPDATE mail_outbox SET status = 'skipped', error = ?, claimed_at = NULL WHERE id = ?`).bind(mail.skip, row.id).run();
          skippedRows.push(row);
          out.skipped += 1;
          continue;
        }
        group.push({ row, mail });
      }
      const outcomes = await Promise.all(group.map(({ mail }) => session.send({ to: mail.to, subject: mail.subject, html: mail.html, ...(mail.text ? { text: mail.text } : {}) }, { system: true })));
      // Every mail that went is marked sent, even beside one that met the limit, so nobody gets it twice.
      const limited: OutboxRow[] = [];
      for (let k = 0; k < group.length; k++) {
        const { row } = group[k]!;
        const outcome = outcomes[k]!;
        if (outcome.ok) {
          await env.DB.batch([
            env.DB.prepare(`UPDATE mail_outbox SET status = 'sent', error = NULL, claimed_at = NULL, sent_at = ${NOW} WHERE id = ?`).bind(row.id),
            ...(KIND_HANDLERS[row.kind].afterSent?.(env.DB, row) ?? []),
          ]);
          sentRows.push(row);
          out.sent += 1;
        } else if (outcome.quotaExceeded) {
          // The account's limit, not this address: the row goes back untouched.
          limited.push(row);
        } else {
          // Failed: tried again by the minute job, claimed_at being when it failed.
          await env.DB.prepare(`UPDATE mail_outbox SET status = 'failed', error = ?, claimed_at = ${NOW} WHERE id = ?`)
            .bind(String(outcome.error ?? 'Lỗi không rõ').slice(0, 300), row.id)
            .run();
          failedRows.push(row);
          out.failed += 1;
          if (row.attempts >= MAX_ATTEMPTS) finalFailures.push(row);
        }
      }
      if (limited.length) {
        // The rest of the run goes back with them, and everything waits an hour.
        await putBackRows([...limited, ...rows.slice(i + width)]);
        await env.CACHE.put(MAIL_PAUSE_KEY, String(Date.now() + 3600_000), { expirationTtl: 7200 });
        out.paused = true;
        break;
      }
    }
  } finally {
    await session.close();
  }

  for (const kind of new Set([...sentRows, ...failedRows, ...skippedRows].map((r) => r.kind))) {
    await KIND_HANDLERS[kind].afterRun?.(env, {
      sent: sentRows.filter((r) => r.kind === kind),
      skipped: skippedRows.filter((r) => r.kind === kind),
      failed: failedRows.filter((r) => r.kind === kind),
      finalFailures: finalFailures.filter((r) => r.kind === kind),
    });
  }
  await logEvent(
    env.DB,
    out.failed || out.paused ? 'WARN' : 'INFO',
    'OUTBOX',
    `${out.touched.map((t) => `${t.kind}#${t.refId}`).slice(0, 10).join(' ')} sent=${out.sent} failed=${out.failed}${out.skipped ? ` skipped=${out.skipped}` : ''}${out.paused ? ' (quota)' : ''}`,
  );
  return out;
}
