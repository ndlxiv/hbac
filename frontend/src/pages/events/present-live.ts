import type { LiveMessage, PresentState } from '@hbac/contract';

/**
 * The presentation screen's live list (Plan T), as pure functions so the
 * merging rules are tested without a socket.
 */

/** Applies one pushed message. Idempotent: the same check-in twice changes nothing. */
export function applyLive(state: PresentState, msg: LiveMessage): PresentState {
  if (msg.type === 'refresh') return state;
  const has = state.recent.some((r) => r.memberId === msg.memberId);
  if (msg.type === 'checkin') {
    if (has) return state;
    const { type: _type, ...line } = msg;
    return { ...state, recent: [line, ...state.recent], checkedInCount: state.checkedInCount + 1 };
  }
  if (!has) return state;
  return { ...state, recent: state.recent.filter((r) => r.memberId !== msg.memberId), checkedInCount: Math.max(0, state.checkedInCount - 1) };
}

/**
 * A keep-alive answer, plus whatever was pushed while it was on its way: the
 * answer may have been read before those check-ins were written, and replacing
 * the list with it would make a name blink out until the next keep-alive.
 */
export function mergeSnapshot(snapshot: PresentState, pushedMeanwhile: readonly LiveMessage[]): PresentState {
  return pushedMeanwhile.reduce(applyLive, snapshot);
}

/** Wait before reconnecting: 1, 2, 4, 8, 16, then 30 s. */
export const reconnectDelay = (attempt: number) => Math.min(30_000, 1000 * 2 ** attempt);

/** Keep-alive rhythm: sparse while pushes arrive, as before when they do not. Always well under the code's 30 s life. */
export const keepAliveMs = (live: boolean) => (live ? 15_000 : 5_000);

/** Parses a frame from the channel; anything unexpected is ignored rather than trusted. */
export function parseLive(data: unknown): LiveMessage | null {
  if (typeof data !== 'string' || data === 'pong') return null;
  try {
    const m = JSON.parse(data) as Partial<LiveMessage> & Record<string, unknown>;
    if (m.type === 'refresh') return { type: 'refresh' };
    if (m.type === 'undo' && typeof m.memberId === 'string') return { type: 'undo', memberId: m.memberId };
    if (m.type === 'checkin' && typeof m.memberId === 'string' && typeof m.fullName === 'string' && typeof m.checkedInAt === 'string') {
      return { type: 'checkin', memberId: m.memberId, fullName: m.fullName, checkedInAt: m.checkedInAt, late: m.late === true };
    }
  } catch {
    // Not JSON.
  }
  return null;
}
