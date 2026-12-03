import type { Me } from '@hbac/contract';
import type { Env } from '../env';
import { tooManyRequests } from './errors';

/**
 * At most `max` of one costly action per member in a window (Plan CO 2.3, 28/11/2026): a test mail goes out through
 * the club's account and counts against its day, a Sheet check calls Google, a rebuild of the analytics reads every
 * table. A held-down button or a script must not spend them. Counted in KV per member, so the window is approximate
 * (KV is eventually consistent, and its shortest life is 60 s), which is all a brake needs.
 */
export async function limitPerMember(env: Env, what: string, me: Pick<Me, 'memberId'>, max: number, windowSeconds = 600): Promise<void> {
  const key = `limit:${what}:${me.memberId}`;
  const used = Number((await env.CACHE.get(key)) ?? 0);
  if (used >= max) throw tooManyRequests('TOO_SOON', what);
  await env.CACHE.put(key, String(used + 1), { expirationTtl: Math.max(60, windowSeconds) });
}

/** The brakes, per action: how many in ten minutes. */
export const LIMITS = {
  sendTestEmail: 5,
  sendCampaignTest: 10,
  testGoogleSheet: 10,
  // Plan DV: a test message and a Telegram search each call an outside service.
  testWebhookChannel: 10,
  findTelegramChats: 10,
  buildExportNow: 3,
} as const;
