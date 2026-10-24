import { getConfigValue } from '../db/config';
import type { Env } from '../env';
import { sendBatch } from '../mail/send';
import { templates } from '../mail/templates';

/**
 * Mail about a bill that is not a member's share: the rejection to its creator. A share's notice
 * and reminder go through the bill's mail queue (`bill-mail.ts`, Plan BM).
 *
 * Kept apart from the bill logic so that a change to what an email says never
 * risks changing who owes what.
 */

async function context(env: Env) {
  const [club, appUrl] = await Promise.all([
    getConfigValue(env.DB, 'CLUB_NAME', 'HBAC'),
    getConfigValue(env.DB, 'PUBLIC_APP_URL', ''),
  ]);
  return { club, appUrl };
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
  return sendBatch(env, [{ to: row.email, subject, html }]);
}
