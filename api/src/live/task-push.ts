import type { TaskLiveMessage } from '@hbac/contract';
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

/** Hands a board's upgrade to the hub, named for its member. */
export function openTaskSocket(env: Env, request: Request, memberId: number): Promise<Response> {
  const headers = new Headers(request.headers);
  headers.set('X-Member', String(memberId));
  return hub(env).fetch(new Request(request, { headers }));
}
