import { errorCodeOf, type ErrorCode } from '@hbac/contract';

/**
 * One place that hears "this session is gone" from any request (Plan CE 1).
 *
 * Before, only screens calling `useAuthGuard` signed the member out; every other query that met an expired
 * token, a password changed on another device or a locked account just failed, and the screen sat on old or
 * empty data until F5. The query and mutation caches report every error here; the auth provider listens and
 * signs out once, which sends the member to /login carrying the page they were on.
 */
export type SessionLostCode = Extract<ErrorCode, 'AUTH_EXPIRED' | 'AUTH_INVALID' | 'ACCOUNT_INACTIVE'>;

const LOST: ReadonlySet<string> = new Set(['AUTH_EXPIRED', 'AUTH_INVALID', 'ACCOUNT_INACTIVE']);

export function sessionLostCode(e: unknown): SessionLostCode | null {
  const code = errorCodeOf(e);
  return code && LOST.has(code) ? (code as SessionLostCode) : null;
}

type Listener = (code: SessionLostCode) => void;
const listeners = new Set<Listener>();

/** Several requests fail together when a session ends: one signal for them all within this window. */
export const SESSION_LOST_QUIET_MS = 3_000;
let lastAt = -Infinity;

/** Returns true when `e` meant the session is gone (and the listeners were told, at most once per burst). */
export function reportSessionLost(e: unknown, now = Date.now()): boolean {
  const code = sessionLostCode(e);
  if (!code) return false;
  if (now - lastAt < SESSION_LOST_QUIET_MS) return true;
  lastAt = now;
  for (const l of listeners) l(code);
  return true;
}

export function onSessionLost(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** For tests: forget the last signal. */
export function resetSessionLost(): void {
  lastAt = -Infinity;
}
