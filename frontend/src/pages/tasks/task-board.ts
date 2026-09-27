import { vnNowString, type Project, type TaskCard, type TaskPriority, type TaskStatus } from '@hbac/contract';
import { fold } from '../members/directory-filter';

/** The board's pure logic: which cards show, in which column, in what order. */

/** What the board shows: one project, or "Việc của tôi" (assigned to me, across projects). */
export type View = number | 'mine';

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

/** '2026-10-05' as '05/10/2026'. */
export const fullDate = (date: string) => date.split('-').reverse().join('/');

/**
 * `archived`: projects whose cards stay out of "Việc của tôi" (they are
 * finished business); they still show on their own board.
 */
export function filterCards(
  cards: readonly TaskCard[],
  opts: { view: View; q: string; meId: string; archived?: ReadonlySet<number>; now?: number },
): TaskCard[] {
  const needle = fold(opts.q.trim());
  const cutoff = (opts.now ?? Date.now()) - DONE_VISIBLE_DAYS * 86_400_000;
  return cards.filter((c) => {
    if (opts.view === 'mine') {
      if (!c.assignees.some((a) => a.memberId === opts.meId) || opts.archived?.has(c.projectId)) return false;
    } else if (c.projectId !== opts.view) return false;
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

/** One line under a project's name: which gen a team project is, or when an event runs. */
export function projectMeta(p: Pick<Project, 'kind' | 'genName' | 'startsOn' | 'endsOn'>): string {
  if (p.kind === 'team') return p.genName ? `Dự án ban · ${p.genName}` : 'Dự án ban';
  if (p.startsOn && p.endsOn) return p.startsOn === p.endsOn ? fullDate(p.startsOn) : `${fullDate(p.startsOn)} → ${fullDate(p.endsOn)}`;
  if (p.startsOn) return `Từ ${fullDate(p.startsOn)}`;
  if (p.endsOn) return `Đến ${fullDate(p.endsOn)}`;
  return '';
}

/** Why an open project looks finished (a team project of a past gen, an event past its end), or null. */
export function archiveHint(p: Pick<Project, 'kind' | 'genCurrent' | 'endsOn' | 'archivedAt'>, today: string): string | null {
  if (p.archivedAt) return null;
  if (p.kind === 'team' && !p.genCurrent) return 'Dự án của gen trước.';
  if (p.kind === 'event' && p.endsOn && p.endsOn < today) return `Sự kiện đã kết thúc ngày ${fullDate(p.endsOn)}.`;
  return null;
}
