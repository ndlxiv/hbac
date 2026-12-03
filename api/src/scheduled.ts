import { buildExport } from './domain/export';
import { loadConfig, getConfigValue } from './db/config';
import { logEvent } from './db/log';
import { drainBillMails, queueReminder } from './domain/bill-mail';
import { drainOutbox } from './domain/outbox';
import { WEBHOOKS_PER_TICK, drainWebhooks, purgeWebhooks } from './domain/webhooks';
import { pushBillChanged } from './live/bill-push';
import { HOURLY_CRON, MAIL_CRON, jobsDue, remindGapHours, vnHour } from './domain/schedule';
import { CRON_ROUND, drainQueue, purgeOldRecipients, releaseDueCampaigns } from './domain/campaigns';
import { checkForms, formComposer } from './domain/mail-forms';
import { remindTasksDue } from './domain/tasks';
import { remindEventsDue } from './domain/event-reminders';
import { remindTimedTasksDue } from './domain/task-reminders';
import { publishDuePosts } from './domain/posts';
import { snapshotStartedEvents } from './domain/club-events';
import type { Env } from './env';
import type { ScheduleJob } from '@hbac/contract';
import { vnDate } from '@hbac/contract';

/** What a job did, for the log and the settings screen. */
export interface JobResult {
  ok: boolean;
  summary: string;
}

/**
 * Cron Triggers (Plan X1). One cron fires every hour (UTC); each job runs at
 * the hour set for it in Cài đặt, Vietnam time, if it is switched on
 * (domain/schedule.ts decides). A cron run is not exactly-once, so each job
 * claims the day in KV before it starts: a retry or an overlapping run the same
 * day does nothing. Every run leaves one CRON_RUN line (counts only), which is
 * what Cài đặt shows as the last run.
 */
export async function runScheduled(cron: string, env: Env, nowMs = Date.now()): Promise<void> {
  if (cron === MAIL_CRON) {
    // The analysis tables are built once a night, in the first tick after midnight, on a tick of their own (Plan U).
    if (vnHour(nowMs) === 0 && (await env.CACHE.get('job:export')) !== vnDate(nowMs)) {
      await env.CACHE.put('job:export', vnDate(nowMs), { expirationTtl: 36 * 60 * 60 });
      try {
        const s = await buildExport(env, nowMs);
        await logEvent(env.DB, 'INFO', 'CRON_RUN', `export: ${s.tables.reduce((n, t) => n + t.rows, 0)} dòng`);
      } catch (e) {
        await logEvent(env.DB, 'WARN', 'CRON_RUN', `export: lỗi: ${String(e).slice(0, 200)}`).catch(() => undefined);
      }
      return;
    }
    return mailTick(env);
  }
  if (cron !== HOURLY_CRON) {
    console.warn('unrecognised cron schedule:', cron);
    return;
  }
  // People outside the club in the mail queue are kept 90 days.
  try {
    await purgeOldRecipients(env);
    await (await import('./domain/mail-replies')).purgeOldThreads(env);
  } catch (e) {
    console.warn('mail purge failed:', e);
  }
  // Plan DV: sent and failed messages for outside channels are kept 14 days.
  try {
    await purgeWebhooks(env);
  } catch (e) {
    console.warn('webhook purge failed:', e);
  }
  // Articles scheduled for this hour go public whatever the jobs' switches say (Plan Z).
  try {
    await publishDuePosts(env);
  } catch (e) {
    console.warn('scheduled posts failed:', e);
  }
  // Events that started this hour keep who was invited (Plan U), whatever happens to the audience later.
  try {
    await snapshotStartedEvents(env, nowMs);
  } catch (e) {
    console.warn('event invitees failed:', e);
  }
  const cfg = await loadConfig(env.DB);
  const today = vnDate(nowMs);
  for (const job of jobsDue(vnHour(nowMs), cfg)) {
    const key = `job:${job}`;
    if ((await env.CACHE.get(key)) === today) continue;
    await env.CACHE.put(key, today, { expirationTtl: 36 * 60 * 60 });
    await runJob(env, job, nowMs);
  }
}

/** Runs one job now and logs the outcome; never throws, so one failing job does not stop the next. */
export async function runJob(env: Env, job: ScheduleJob, nowMs = Date.now()): Promise<JobResult> {
  let result: JobResult;
  try {
    result =
      job === 'reminder' ? await sendOverdueReminders(env)
      : await remindTasksDue(env, nowMs);
  } catch (e) {
    result = { ok: false, summary: `lỗi: ${String(e).slice(0, 200)}` };
  }
  try {
    await logEvent(env.DB, result.ok ? 'INFO' : 'WARN', 'CRON_RUN', `${job}: ${result.summary}`);
  } catch {
    // The log is best effort here.
  }
  return result;
}

export async function sendOverdueReminders(env: Env): Promise<JobResult> {
  const everyDays = Number(await getConfigValue(env.DB, 'REMINDER_REPEAT_DAYS', '1'));

  // Only bills that still have something outstanding. Selecting the bills
  // first keeps the per-bill work bounded, which matters under the Worker CPU
  // budget in a way it did not in Apps Script.
  const { results } = await env.DB.prepare(`
    SELECT DISTINCT b.id
    FROM bills b
    JOIN splits s ON s.bill_id = b.id
    WHERE b.status = 'OPEN' AND s.paid_status = 'UNPAID'
      -- A bill reminded less than REMINDER_REPEAT_DAYS ago waits (less 4 hours, so
      -- a run a little early still counts) instead of using up another of its
      -- MAX_REMINDERS. The manual "nhắc thanh toán" button is not held back.
      AND (b.reminder_sent_at IS NULL OR b.reminder_sent_at <= datetime('now', '+7 hours', ?))
    ORDER BY b.id`).bind(`-${remindGapHours(everyDays)} hours`).all<{ id: number }>();

  // Plan BM: each bill's reminders are queued (in-app at once), then sent from the queue; whatever
  // a quota or a failure leaves is sent and retried by the 5-minute job.
  let queued = 0;
  for (const { id } of results) queued += await queueReminder(env, id, { respectMaxReminders: true });
  const r = queued > 0 ? await drainBillMails(env, { limit: CRON_ROUND }) : { sent: 0, failed: 0, paused: false, bills: [] as number[] };
  for (const billId of r.bills) await pushBillChanged(env, billId);
  if (r.paused) {
    await logEvent(env.DB, 'ERROR', 'CRON_REMINDERS_HALTED', `queued=${queued} sent=${r.sent} failed=${r.failed}`);
    return { ok: false, summary: `dừng vì hết hạn mức gửi mail: xếp ${queued}, gửi ${r.sent}, lỗi ${r.failed}; phần còn lại gửi sau` };
  }
  const left = queued - r.sent - r.failed;
  return {
    ok: r.failed === 0,
    summary: `${results.length} khoản, xếp ${queued} mail, gửi ${r.sent}${r.failed ? `, lỗi ${r.failed}` : ''}${left > 0 ? `, còn ${left} gửi ở lượt sau` : ''}`,
  };
}

/** The reminders a fixed time before an event, every minute while switched on; a run that reminded nobody leaves no line. */
async function remindEvents(env: Env): Promise<void> {
  try {
    if ((await getConfigValue(env.DB, 'EVENT_REMINDER_ENABLED', 'true')) !== 'true') return;
    const r = await remindEventsDue(env);
    if (r.people > 0) await logEvent(env.DB, r.ok ? 'INFO' : 'WARN', 'CRON_RUN', `events: ${r.summary}`);
  } catch (e) {
    await logEvent(env.DB, 'WARN', 'CRON_RUN', `events: lỗi: ${String(e).slice(0, 200)}`).catch(() => undefined);
  }
}

const TIMED_JOB: ScheduleJob = 'tasks';

/** The same for a task with a time (`due_time`), under the tasks switch; a task with only a day keeps the daily job. */
async function remindTimedTasks(env: Env): Promise<void> {
  try {
    if ((await getConfigValue(env.DB, 'TASK_REMINDER_ENABLED', 'true')) !== 'true') return;
    const r = await remindTimedTasksDue(env);
    if (r.people > 0) await logEvent(env.DB, r.ok ? 'INFO' : 'WARN', 'CRON_RUN', `${TIMED_JOB}: ${r.summary}`);
  } catch (e) {
    await logEvent(env.DB, 'WARN', 'CRON_RUN', `${TIMED_JOB}: lỗi: ${String(e).slice(0, 200)}`).catch(() => undefined);
  }
}

/** Every minute: send what is queued (Plan AB). Never throws: the next tick tries again. */
export async function mailTick(env: Env): Promise<void> {
  const queueEnv = { ...env, queueWebhooksOnly: true };
  try {
    // Campaigns whose time has come join the queue (Plan CA, part 4), then new answers to watched forms (Plan AB part 2).
    await releaseDueCampaigns(queueEnv);
    await checkForms(queueEnv);
    await remindEvents(queueEnv);
    await remindTimedTasks(queueEnv);
    const r = await drainQueue(env, CRON_ROUND, undefined, formComposer(env));
    if (r.sent || r.failed) await logEvent(env.DB, r.failed ? 'WARN' : 'INFO', 'MAIL_QUEUE', `sent=${r.sent} failed=${r.failed}${r.paused ? ' paused' : ''}`);
    // A bill's mail a screen did not send (closed tab) and failed mail to retry (Plan BM). Rows
    // younger than a minute are left to the screen that queued them.
    // Since Plan CL 3 every system mail (a khoản's notice and reminders, notifications) is in the one outbox.
    const b = await drainOutbox(env, { limit: CRON_ROUND, minAgeSeconds: 60 });
    for (const t of b.touched) if (t.kind !== 'notification') await pushBillChanged(env, t.refId);
  } catch (e) {
    console.warn('mail queue failed:', e);
  }
  // Plan DV: messages for the club's outside channels a write did not send, and the ones to try again. Never throws.
  await drainWebhooks(env, { limit: WEBHOOKS_PER_TICK, minAgeSeconds: 60 });
}

