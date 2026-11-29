import { TASK_BOARD_DONE_DAYS, vnNowString, type Project, type TaskCard, type TaskPriority, type TaskStatus } from '@hbac/contract';
import { fold } from '../members/directory-filter';

/** The board's pure logic: which cards show, in which column, in what order. */

/** What the board shows: one project, or "Việc của tôi" (assigned to me, across projects). */
export type View = number | 'mine';

/** Finished tasks stay on the board this long; older ones are found by searching. */
/** Finished tasks stay on the board this long; the server sends no older ones (Plan AV). */
export const DONE_VISIBLE_DAYS = TASK_BOARD_DONE_DAYS;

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

/**
 * What a card's deadline says, as drawn (Plan BF): "Quá hạn 3 ngày", "Hôm nay", "Mai", or the
 * day ("25/10"); and how it is coloured: late red, today and tomorrow amber, later grey.
 */
export function dueLabel(date: string, today: string): { text: string; tone: 'late' | 'soon' | 'later' } {
  const days = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  if (days < 0) return { text: `Quá hạn ${-days} ngày`, tone: 'late' };
  if (days === 0) return { text: 'Hôm nay', tone: 'soon' };
  if (days === 1) return { text: 'Mai', tone: 'soon' };
  return { text: shortDate(date), tone: 'later' };
}

/** What Lọc narrows the board to (Plan BF): mine only, nobody's yet (Plan DE A), high priority only, due within a week or late. */
export interface CardFilter {
  mine: boolean;
  unassigned: boolean;
  high: boolean;
  dueSoon: boolean;
}
export const NO_FILTER: CardFilter = { mine: false, unassigned: false, high: false, dueSoon: false };
export const filterCount = (f: CardFilter) => Number(f.mine) + Number(f.unassigned) + Number(f.high) + Number(f.dueSoon);

export function refineCards(cards: readonly TaskCard[], f: CardFilter, meId: string, today: string): TaskCard[] {
  if (!filterCount(f)) return [...cards];
  const week = new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
  return cards.filter(
    (c) =>
      (!f.mine || c.assignees.some((a) => a.memberId === meId)) &&
      (!f.unassigned || c.assignees.length === 0) &&
      (!f.high || c.priority === 'high') &&
      (!f.dueSoon || (c.status !== 'done' && c.dueDate !== null && c.dueDate <= week)),
  );
}

/** '2026-10-05' as '05/10/2026'. */
export const fullDate = (date: string) => date.split('-').reverse().join('/');

/**
 * `archived`: projects whose cards stay out of "Việc của tôi" (they are
 * finished business); they still show on their own board.
 */
export function filterCards(
  cards: readonly TaskCard[],
  opts: { view: View; q: string; meId: string; archived?: ReadonlySet<number>; now?: number; oldDone?: boolean },
): TaskCard[] {
  const needle = fold(opts.q.trim());
  const cutoff = (opts.now ?? Date.now()) - DONE_VISIBLE_DAYS * 86_400_000;
  return cards.filter((c) => {
    if (opts.view === 'mine') {
      if (!c.assignees.some((a) => a.memberId === opts.meId) || opts.archived?.has(c.projectId)) return false;
    } else if (c.projectId !== opts.view) return false;
    if (needle) return fold(c.title).includes(needle) || c.assignees.some((a) => fold(a.fullName).includes(needle));
    // Older finished work shows once it was asked for (Plan AV), never otherwise.
    return opts.oldDone || c.status !== 'done' || !c.doneAt || Date.parse(c.doneAt) >= cutoff;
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

/** One line under a project's name: which gen a team project is, or when an event runs. */
export function projectMeta(p: Pick<Project, 'kind' | 'genName' | 'startsOn' | 'endsOn'>): string {
  if (p.kind === 'team') return p.genName ? `Dự án ban, ${p.genName}` : 'Dự án ban';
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

/**
 * The board's cards and a project's older ones read on request (Plan AV): one
 * list, each task once. The board's copy wins, as it is the one kept current by
 * the live channel (an old task reopened comes back onto the board).
 */
export function withHistory(board: readonly TaskCard[], history: readonly TaskCard[]): TaskCard[] {
  if (history.length === 0) return board as TaskCard[];
  const onBoard = new Set(board.map((c) => c.id));
  return [...board, ...history.filter((c) => !onBoard.has(c.id))];
}
