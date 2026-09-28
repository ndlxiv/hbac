import { getConfigValue } from './db/config';
import { logEvent } from './db/log';
import { remindBill } from './domain/notify';
import { remindTasksDue } from './domain/tasks';
import type { Env } from './env';
import { sendBatch } from './mail/send';
import { templates } from './mail/templates';

/**
 * Cron Triggers. Replaces the Apps Script time-based triggers.
 *
 * Cron expressions are UTC:
 *   "0 2 * * *"  = 09:00 Asia/Ho_Chi_Minh — overdue reminders, tasks due tomorrow
 *   "0 13 * * *" = 20:00 Asia/Ho_Chi_Minh — pending-approval digest
 *
 * Both are gated on a config flag, so an operator turns them off from the
 * Settings screen without touching the deployment — the same behaviour the old
 * trigger toggles had, minus the trigger-management API calls.
 */
export async function runScheduled(cron: string, env: Env): Promise<void> {
  // No notification cleanup: nothing deletes notifications (decided 27/09/2026).
  if (cron === '0 2 * * *') {
    // In-app only and never throws, so it runs whatever the email reminder flag says.
    await remindTasksDue(env);
    return sendOverdueReminders(env);
  }
  if (cron === '0 13 * * *') return sendApprovalDigest(env);
  console.warn('unrecognised cron schedule:', cron);
}

export async function sendOverdueReminders(env: Env): Promise<void> {
  if ((await getConfigValue(env.DB, 'AUTO_REMINDER_ENABLED', 'false')) !== 'true') return;

  // Only bills that still have something outstanding. Selecting the bills
  // first keeps the per-bill work bounded, which matters under the Worker CPU
  // budget in a way it did not in Apps Script.
  const { results } = await env.DB.prepare(`
    SELECT DISTINCT b.id
    FROM bills b
    JOIN splits s ON s.bill_id = b.id
    WHERE b.status = 'OPEN' AND s.paid_status = 'UNPAID'
      -- A cron run is not exactly-once (retries, a manual run): a bill reminded
      -- in the last 20 hours waits for tomorrow instead of using up another of
      -- its MAX_REMINDERS. The manual "nhắc nợ" button is not held back.
      AND (b.reminder_sent_at IS NULL OR b.reminder_sent_at <= datetime('now', '+7 hours', '-20 hours'))
    ORDER BY b.id`).all<{ id: number }>();

  let sent = 0;
  let failed = 0;

  for (const { id } of results) {
    const r = await remindBill(env, id, { respectMaxReminders: true });
    sent += r.sent;
    failed += r.failed;
    // A quota stop applies account-wide; carrying on would only pile up more
    // failures against a limit that is already exhausted.
    if (r.stoppedOnQuota) {
      await logEvent(env.DB, 'ERROR', 'CRON_REMINDERS_HALTED', `sent=${sent} failed=${failed}`);
      return;
    }
  }

  await logEvent(
    env.DB,
    failed > 0 ? 'WARN' : 'INFO',
    'CRON_REMINDERS',
    `bills=${results.length} sent=${sent} failed=${failed}`,
  );
}

export async function sendApprovalDigest(env: Env): Promise<void> {
  if ((await getConfigValue(env.DB, 'ADMIN_REPORT_ENABLED', 'false')) !== 'true') return;

  const [club, appUrl] = await Promise.all([
    getConfigValue(env.DB, 'CLUB_NAME', 'HBAC'),
    getConfigValue(env.DB, 'PUBLIC_APP_URL', ''),
  ]);

  // One query for every pending payment with its bill owner, grouped in
  // memory — rather than a query per owner.
  const { results } = await env.DB.prepare(`
    SELECT b.paid_by_member_id AS owner_id, o.email AS owner_email, o.full_name AS owner_name,
           m.full_name AS member_name, b.description, s.amount
    FROM splits s
    JOIN bills   b ON b.id = s.bill_id
    JOIN members o ON o.id = b.paid_by_member_id
    JOIN members m ON m.id = s.member_id
    WHERE s.paid_status = 'PENDING' AND b.status IN ('OPEN', 'DONE')
      AND o.email != '' AND o.active = 1
    ORDER BY b.paid_by_member_id`).all<{
    owner_id: number;
    owner_email: string;
    owner_name: string;
    member_name: string;
    description: string;
    amount: number;
  }>();

  const byOwner = new Map<number, { email: string; name: string; items: Array<{ memberName: string; description: string; amount: number }> }>();
  for (const r of results) {
    const entry = byOwner.get(r.owner_id) ?? { email: r.owner_email, name: r.owner_name, items: [] };
    entry.items.push({ memberName: r.member_name, description: r.description, amount: Number(r.amount) });
    byOwner.set(r.owner_id, entry);
  }

  const messages = [...byOwner.values()].map((owner) => {
    const { subject, html } = templates.approvalDigest(
      { ownerName: owner.name, items: owner.items, appUrl },
      club,
    );
    return { to: owner.email, subject, html };
  });

  if (messages.length === 0) return;

  const result = await sendBatch(env, messages);
  await logEvent(
    env.DB,
    result.failed > 0 ? 'WARN' : 'INFO',
    'CRON_DIGEST',
    `owners=${messages.length} sent=${result.sent} failed=${result.failed}`,
  );
}
