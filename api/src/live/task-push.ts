import type { LiveNotification, TaskLiveMessage } from '@hbac/contract';
import type { Env } from '../env';

/**
 * The task board's live channel from the Worker's side (Plan AJ 3.1, 3.2).
 * Switched off with system_config TASKS_LIVE_ENABLED = 'false', no deploy:
 * no tickets are handed out and boards poll every 15 s as before.
 */
export const tasksLiveOn = (env: Env, setting: string | null | undefined) => Boolean(env.TASK_HUB) && setting !== 'false';

const hub = (env: Env) => env.TASK_HUB!.get(env.TASK_HUB!.idFromName('club'));

/**
 * Sends a change to every open board, after the response (env.defer). Never
 * throws: a board that misses it sees the gap in revisions at the next change
 * or its 2-minute check, and reads the board again.
 */
export function pushTasks(env: Env, message: TaskLiveMessage): void {
  if (!env.TASK_HUB) return;
  const work = hub(env)
    .fetch('https://hub/push', { method: 'POST', body: JSON.stringify(message) })
    .catch((e) => console.warn('task push failed:', e instanceof Error ? e.message : e));
  env.defer?.(work);
}

/** Closes the board sockets of members who can no longer read the board (locked, or left the club). */
export async function kickFromTasks(env: Env, memberIds: number[]): Promise<void> {
  if (!env.TASK_HUB || memberIds.length === 0) return;
  try {
    await hub(env).fetch(`https://hub/kick?members=${memberIds.join(',')}`, { method: 'POST' });
  } catch (e) {
    console.warn('task kick failed:', e instanceof Error ? e.message : e);
  }
}

/**
 * Pushes notifications to their recipients (Plan AM), one hub call for all:
 * `pairs` are [memberId, message]. Never throws; after the response when the
 * router provides `defer`, awaited otherwise (a cron run).
 */
export async function notifyLive(env: Env, pairs: Array<[number, LiveNotification]>): Promise<void> {
  if (!env.TASK_HUB || pairs.length === 0) return;
  const work = hub(env)
    .fetch('https://hub/notify', { method: 'POST', body: JSON.stringify(pairs.map(([m, msg]) => [m, JSON.stringify(msg)])) })
    .then(() => undefined)
    .catch((e) => console.warn('live notify failed:', e instanceof Error ? e.message : e));
  if (env.defer) env.defer(work);
  else await work;
}

/** Hands a member's upgrade to the hub, named for them and whether they are a current member. */
export function openTaskSocket(env: Env, request: Request, memberId: number, current: boolean): Promise<Response> {
  const headers = new Headers(request.headers);
  headers.set('X-Member', String(memberId));
  headers.set('X-Member-Current', current ? '1' : '0');
  return hub(env).fetch(new Request(request, { headers }));
}
