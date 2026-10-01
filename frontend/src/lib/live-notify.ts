import type { AppLiveMessage, LiveNotification } from '@hbac/contract';
import { parseTaskLive } from './task-changes';

/**
 * The member's live channel, from the browser's side (Plan AM): what a frame
 * is, and what a notification makes the page read again. Pure, so tested.
 */

/** A frame from the channel, checked before it touches anything: a board change or one's own notification. */
export function parseAppLive(data: unknown): AppLiveMessage | null {
  const task = parseTaskLive(data);
  if (task) return task;
  if (typeof data !== 'string') return null;
  try {
    const m = JSON.parse(data) as Partial<LiveNotification>;
    if (m?.kind !== 'notification' || typeof m.title !== 'string' || typeof m.body !== 'string' || typeof m.notificationKind !== 'string') return null;
    // An in-app path only, as in the inbox: never somewhere else.
    const link = typeof m.link === 'string' && /^\/(?!\/)/.test(m.link) ? m.link : null;
    return { kind: 'notification', notificationKind: m.notificationKind, title: m.title.slice(0, 200), body: m.body.slice(0, 500), link };
  } catch {
    return null;
  }
}

/**
 * Whether a notification pops up top right (decided 30/09/2026). Only news
 * that comes with an action does: a task assigned, submitted, approved, sent
 * back, edited or coming due, a bill, an announcement. The back-and-forth of a
 * task's comments does not interrupt: it still reaches the inbox and the bell
 * at once, quietly.
 */
export function popsUp(kind: string): boolean {
  return kind !== 'TASK_COMMENT';
}

/**
 * Query keys a notification makes stale, beyond the inbox and the counts
 * (always, by the caller): the money lists for bill, payment and reimbursement
 * news, one's own profile and the app data for role and membership news. Only
 * queries on screen are read again.
 *
 * Narrow on purpose (Plan AU 3): not the counts again (read once already; two
 * invalidations in one tick sent two requests), not the profile for money news,
 * not ['bills'] (a receipt's bytes live under it and never change).
 */
export function staleAfter(kind: string): ReadonlyArray<readonly string[]> {
  if (/^(BILL_|PAYMENT_|DEBT_|REIMBURSE)/.test(kind)) {
    return [['approvals', 'bills'], ['approvals', 'payments'], ['approvals', 'reimbursements'], ['me', 'debts'], ['me', 'bills']];
  }
  if (/^(ROLE_|MEMBER_|GEN_)/.test(kind)) return [['me', 'profile'], ['app-data']];
  if (kind === 'ANNOUNCEMENT') return [['announcements']];
  return [];
}
