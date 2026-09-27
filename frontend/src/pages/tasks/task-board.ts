import { vnNowString, type TaskCard, type TaskPriority, type TaskStatus } from '@hbac/contract';
import { fold } from '../members/directory-filter';

/** The board's pure logic: which cards show, in which column, in what order. */

/** Tất cả, Của tôi (assigned to me), Tôi giao (created by me). */
export type Scope = 'all' | 'mine' | 'created';

/** Finished tasks stay on the board this long; older ones are found by searching. */
export const DONE_VISIBLE_DAYS = 30;

const PRIORITY_RANK: Record<TaskPriority, number> = { high: 0, normal: 1, low: 2 };

/** Today in Vietnam, 'YYYY-MM-DD'. */
export const vnToday = (now = Date.now()) => vnNowString(now).slice(0, 10);

export type DueState = 'overdue' | 'today' | 'upcoming' | null;

/** A task is due by the end of its date; a finished task is never late. */
export function dueState(card: Pick<TaskCard, 'dueDate' | 'status'>, today: string): DueState {
  if (!card.dueDate || card.status === 'done') return null;
  if (card.dueDate < today) return 'overdue';
  return card.dueDate === today ? 'today' : 'upcoming';
}

/** '2026-10-05' as '05/10'. */
export function shortDate(date: string): string {
  const [, m, d] = date.split('-');
  return `${d}/${m}`;
}

export function filterCards(cards: readonly TaskCard[], opts: { scope: Scope; q: string; meId: string; now?: number }): TaskCard[] {
  const needle = fold(opts.q.trim());
  const cutoff = (opts.now ?? Date.now()) - DONE_VISIBLE_DAYS * 86_400_000;
  return cards.filter((c) => {
    if (opts.scope === 'mine' && !c.assignees.some((a) => a.memberId === opts.meId)) return false;
    if (opts.scope === 'created' && c.createdBy.memberId !== opts.meId) return false;
    if (needle) return fold(c.title).includes(needle) || c.assignees.some((a) => fold(a.fullName).includes(needle));
    return c.status !== 'done' || !c.doneAt || Date.parse(c.doneAt) >= cutoff;
  });
}

/**
 * Cards per column. Open work: earliest deadline first (none last), then
 * priority, then most recently touched. Finished work: most recently finished first.
 */
export function groupByStatus(cards: readonly TaskCard[]): Record<TaskStatus, TaskCard[]> {
  const out: Record<TaskStatus, TaskCard[]> = { todo: [], doing: [], review: [], done: [] };
  for (const c of cards) out[c.status].push(c);
  const open = (a: TaskCard, b: TaskCard) =>
    (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') ||
    PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
    b.updatedAt.localeCompare(a.updatedAt);
  out.todo.sort(open);
  out.doing.sort(open);
  out.review.sort(open);
  out.done.sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? ''));
  return out;
}

/** Initials for an avatar: the given name's first letter, Vietnamese order ("Lê Minh Cường" → "C"). */
export function initial(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  return (parts[parts.length - 1]?.[0] ?? '?').toUpperCase();
}
