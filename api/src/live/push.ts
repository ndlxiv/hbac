import type { LiveMessage } from '@hbac/contract';
import { getConfigValue } from '../db/config';
import type { Env } from '../env';

/** Switched off with system_config LIVE_CHECKIN_ENABLED = 'false', no deploy: screens fall back to the keep-alive. */
export async function liveEnabled(env: Env): Promise<boolean> {
  return Boolean(env.EVENT_LIVE) && (await getConfigValue(env.DB, 'LIVE_CHECKIN_ENABLED', 'true')) !== 'false';
}

export const liveStub = (env: Env, eventId: number) => env.EVENT_LIVE!.get(env.EVENT_LIVE!.idFromName(`event-${eventId}`));

/**
 * Tells the event's presentation screens about a check-in, after it has been
 * written. Never throws: a failure here must not look like a failed check-in
 * (the screen catches up at its next keep-alive anyway). Runs after the
 * response when the router provides `defer`.
 */
export function pushLive(env: Env, eventId: number, message: LiveMessage): void {
  const work = (async () => {
    try {
      if (!(await liveEnabled(env))) return;
      await liveStub(env, eventId).fetch('https://live/push', { method: 'POST', body: JSON.stringify(message) });
    } catch (e) {
      console.warn('live push failed:', e instanceof Error ? e.message : e);
    }
  })();
  if (env.defer) env.defer(work);
}
