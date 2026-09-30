import type { Me } from '@hbac/contract';
import { getConfigValue } from '../db/config';
import type { Env } from '../env';
import { signTasksTicket } from '../lib/crypto';
import { tasksLiveOn } from '../live/task-push';

/**
 * The member's own live channel (Plan AM): a ticket for whoever is signed in,
 * alumni included (they hear only their own notifications). None while the
 * channel is switched off (TASKS_LIVE_ENABLED = 'false'): the app polls.
 */
export async function getLiveTicket(env: Env, me: Me): Promise<{ ticket: string | null }> {
  const setting = await getConfigValue(env.DB, 'TASKS_LIVE_ENABLED', 'true');
  return { ticket: tasksLiveOn(env, setting) ? await signTasksTicket(env.AUTH_SECRET, Number(me.memberId)) : null };
}
