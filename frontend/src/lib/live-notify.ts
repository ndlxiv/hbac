import { LIVE_TOPICS, type AppLiveMessage, type BillLiveMessage, type LiveNotification, type LiveTopic, type StaleLiveMessage } from '@hbac/contract';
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
    const m = JSON.parse(data) as Partial<LiveNotification> | Partial<BillLiveMessage>;
    if ((m as { kind?: unknown })?.kind === 'stale') {
      const topics = (m as Partial<StaleLiveMessage>).topics;
      if (!Array.isArray(topics)) return null;
      const known = topics.filter((x): x is LiveTopic => (LIVE_TOPICS as readonly string[]).includes(x as string));
      return known.length ? { kind: 'stale', topics: [...new Set(known)] } : null;
    }
    if (m?.kind === 'bill') {
      const b = m as Partial<BillLiveMessage>;
      if (!Number.isInteger(b.billId) || Number(b.billId) <= 0 || (b.what !== 'money' && b.what !== 'mail')) return null;
      return { kind: 'bill', billId: Number(b.billId), what: b.what };
    }
    const n = m as Partial<LiveNotification>;
    if (n?.kind !== 'notification' || typeof n.title !== 'string' || typeof n.body !== 'string' || typeof n.notificationKind !== 'string') return null;
    // An in-app path only, as in the inbox: never somewhere else.
    const link = typeof n.link === 'string' && /^\/(?!\/)/.test(n.link) ? n.link : null;
    return { kind: 'notification', notificationKind: n.notificationKind, title: n.title.slice(0, 200), body: n.body.slice(0, 500), link };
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
    return [['approvals', 'bills'], ['approvals', 'reimbursements'], ['me', 'debts'], ['me', 'bills']];
  }
  if (/^(ROLE_|MEMBER_|GEN_)/.test(kind)) return [['me', 'profile'], ['app-data']];
  if (kind === 'ANNOUNCEMENT') return [['announcements'], ['me', 'home-activity']];
  return [];
}

/** A query key to read again, and whether only that exact key (a bill's detail, not its receipts' bytes). */
export interface StaleKey {
  key: readonly unknown[];
  exact?: boolean;
}

/**
 * Everything on screen that shows the club's money (Plan BM): one's own shares and bills, Duyệt,
 * the statistics (Quỹ, the members' table, the overview), a member's standing. Read again when a
 * bill moves, when the live channel comes back and when the tab is looked at again, so two people
 * never see two figures because one of them has not pressed F5.
 */
export const MONEY_KEYS: readonly StaleKey[] = [
  { key: ['me', 'debts'] },
  // Việc của bạn counts what is owed and what waits for approval (Plan CN 1).
  { key: ['me', 'actions'] },
  // One's khoản and, under it, Toàn CLB (qk.clubBills, Plan DK): a prefix, so both read again.
  { key: ['me', 'bills'] },
  { key: ['approvals'] },
  { key: ['dashboard'] },
  { key: ['reports'] },
  { key: ['activity'] },
  { key: ['members', 'standing'] },
];

/**
 * What each "read again" topic covers on screen (Plan LIVE). Only queries being shown are fetched again; the rest
 * are marked old and read when next opened.
 */
export const TOPIC_KEYS: Record<LiveTopic, readonly StaleKey[]> = {
  members: [{ key: ['me', 'home-projects'] }, { key: ['me', 'home-activity'] }, { key: ['me', 'calendar'] }, { key: ['app-data'] }, { key: ['roles'] }, { key: ['generations'] }, { key: ['members'] }],
  events: [{ key: ['me', 'home-activity'] }, { key: ['me', 'calendar'] }, { key: ['events'] }, { key: ['me', 'upcoming'] }, { key: ['me', 'attendance'] }, { key: ['activity'] }],
  docs: [{ key: ['me', 'home-activity'] }, { key: ['docs'] }],
  announcements: [{ key: ['me', 'home-activity'] }, { key: ['notifications'] }, { key: ['announcements'] }],
  mail: [{ key: ['mail'] }],
  posts: [{ key: ['posts'] }, { key: ['media'] }],
  settings: [{ key: ['settings'] }, { key: ['banks'] }, { key: ['app-data'] }],
  analytics: [{ key: ['analytics'] }],
};

export function topicStale(m: StaleLiveMessage): StaleKey[] {
  const seen = new Set<string>();
  return m.topics.flatMap((t) => TOPIC_KEYS[t]).filter((k) => {
    const id = JSON.stringify(k.key);
    return seen.has(id) ? false : (seen.add(id), true);
  });
}

/** What a bill signal makes stale: its detail always; the money lists unless only its mail moved. */
export function billStale(m: BillLiveMessage): StaleKey[] {
  const detail: StaleKey = { key: ['bills', m.billId], exact: true };
  return m.what === 'mail' ? [detail, { key: ['me', 'bills'] }] : [detail, ...MONEY_KEYS];
}
