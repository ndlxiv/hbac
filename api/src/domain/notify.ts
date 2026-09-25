import { getConfigValue } from '../db/config';
import { logEvent } from '../db/log';
import type { Env } from '../env';
import type { MailMessage } from '../mail/provider';
import { sendBatch } from '../mail/send';
import { templates } from '../mail/templates';
import { vietQrUrl } from '../lib/qr';
import { debtReminded } from './events';

/**
 * Turning bills into emails.
 *
 * Kept apart from the bill logic so that a change to what an email says never
 * risks changing who owes what.
 */

interface RecipientRow {
  member_id: number;
  email: string;
  full_name: string;
  amount: number;
  transfer_content: string;
  reminder_count: number;
  description: string;
  bill_date: string;
  payer_name: string;
  payer_bank_code: string;
  payer_bank_number: string;
  payer_bank_owner: string;
}

const RECIPIENT_SELECT = `
  SELECT s.member_id, m.email, m.full_name, s.amount, s.transfer_content, s.reminder_count,
         b.description, b.bill_date,
         p.full_name   AS payer_name,
         p.bank_code   AS payer_bank_code,
         p.bank_number AS payer_bank_number,
         p.bank_owner  AS payer_bank_owner
  FROM splits s
  JOIN bills   b ON b.id = s.bill_id
  JOIN members m ON m.id = s.member_id
  JOIN members p ON p.id = b.paid_by_member_id
  WHERE s.bill_id = ? AND s.paid_status = 'UNPAID' AND m.email != '' AND m.active = 1`;

async function context(env: Env) {
  const [club, appUrl] = await Promise.all([
    getConfigValue(env.DB, 'CLUB_NAME', 'HBAC'),
    getConfigValue(env.DB, 'PUBLIC_APP_URL', ''),
  ]);
  return { club, appUrl };
}

function qrFor(r: RecipientRow): string {
  return vietQrUrl(
    { bankCode: r.payer_bank_code, bankNumber: r.payer_bank_number, bankOwner: r.payer_bank_owner },
    r.amount,
    r.transfer_content,
  );
}

/** Notifies everyone who still owes on a bill. */
export async function notifyBill(env: Env, billId: number) {
  const { club, appUrl } = await context(env);
  const { results } = await env.DB.prepare(RECIPIENT_SELECT).bind(billId).all<RecipientRow>();

  const messages: MailMessage[] = results.map((r) => {
    const { subject, html } = templates.billNotice(
      {
        memberName: r.full_name,
        billId,
        description: r.description,
        amount: r.amount,
        payerName: r.payer_name,
        transferContent: r.transfer_content,
        qrUrl: qrFor(r),
        appUrl,
      },
      club,
    );
    return { to: r.email, subject, html, fromName: `${club} Finance` };
  });

  const result = await sendBatch(env, messages);
  await logEvent(
    env.DB,
    result.failed > 0 ? 'WARN' : 'INFO',
    'NOTIFY_BILL',
    `#${billId} sent=${result.sent} failed=${result.failed}${result.stoppedOnQuota ? ' (quota)' : ''}`,
  );
  return result;
}

/**
 * Chases everyone overdue on one bill.
 *
 * `respectMaxReminders` is false for a manual admin action and true for the
 * scheduled sweep. Either way the counter is incremented, so the audit trail
 * reflects every reminder actually sent — the Apps Script version skipped the
 * increment on manual sends, which made the count meaningless.
 */
export async function remindBill(env: Env, billId: number, opts: { respectMaxReminders: boolean }) {
  const { club, appUrl } = await context(env);
  const [threshold, maxReminders] = await Promise.all([
    getConfigValue(env.DB, 'REMINDER_DAYS_THRESHOLD', '2').then(Number),
    getConfigValue(env.DB, 'MAX_REMINDERS', '3').then(Number),
  ]);

  const { results } = await env.DB.prepare(RECIPIENT_SELECT).bind(billId).all<RecipientRow>();

  const due = results.filter((r) => {
    const daysOverdue = Math.floor((Date.now() - new Date(r.bill_date).getTime()) / 86_400_000);
    if (daysOverdue <= threshold) return false;
    // 0 means unlimited.
    if (opts.respectMaxReminders && maxReminders > 0 && r.reminder_count >= maxReminders) return false;
    return true;
  });

  const messages: MailMessage[] = due.map((r) => {
    const daysOverdue = Math.floor((Date.now() - new Date(r.bill_date).getTime()) / 86_400_000);
    const { subject, html } = templates.reminder(
      {
        memberName: r.full_name,
        billId,
        description: r.description,
        amount: r.amount,
        payerName: r.payer_name,
        transferContent: r.transfer_content,
        qrUrl: qrFor(r),
        appUrl,
        daysOverdue,
      },
      club,
    );
    return { to: r.email, subject, html, fromName: `${club} Finance` };
  });

  const result = await sendBatch(env, messages);

  // In-app goes to everyone due, whatever happened to the email: a quota stop
  // or a bad address is exactly when the other channel matters.
  await debtReminded(
    env,
    billId,
    due.map((r) => ({
      memberId: r.member_id,
      amount: r.amount,
      daysOverdue: Math.floor((Date.now() - new Date(r.bill_date).getTime()) / 86_400_000),
    })),
  );

  // Only bump the counter for the ones actually attempted before any quota
  // stop, so a halted batch does not mark un-notified members as reminded.
  const attempted = due.slice(0, result.sent + result.failed);
  if (attempted.length > 0) {
    await env.DB.batch([
      ...attempted.map((r) =>
        env.DB.prepare('UPDATE splits SET reminder_count = reminder_count + 1 WHERE bill_id = ? AND member_id = ?').bind(
          billId,
          r.member_id,
        ),
      ),
      env.DB.prepare("UPDATE bills SET reminder_sent_at = datetime('now') WHERE id = ?").bind(billId),
    ]);
  }

  return result;
}

export async function notifyRejection(env: Env, billId: number, reason: string) {
  const { club } = await context(env);
  const row = await env.DB.prepare(`
    SELECT b.description, b.total_amount, c.email, c.full_name
    FROM bills b JOIN members c ON c.id = b.created_by
    WHERE b.id = ?`).bind(billId).first<{ description: string; total_amount: number; email: string; full_name: string }>();

  if (!row?.email) return { sent: 0, failed: 0, stoppedOnQuota: false };

  const { subject, html } = templates.rejection(
    { creatorName: row.full_name, billId, description: row.description, total: row.total_amount, reason },
    club,
  );
  return sendBatch(env, [{ to: row.email, subject, html, fromName: `${club} Finance` }]);
}
