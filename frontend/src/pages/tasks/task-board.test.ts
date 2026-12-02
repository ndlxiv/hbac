import type { Project, TaskCard } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { archiveHint, dueState, filterCards, groupByStatus, projectMeta, shortDate, vnToday, withHistory, dueLabel, refineCards, NO_FILTER } from './task-board';

const person = (memberId: string, fullName: string) => ({ memberId, fullName });
const card = (over: Partial<TaskCard>): TaskCard => ({
  id: 1,
  publicId: '00000000-0000-4000-8000-000000000001',
  projectId: 1,
  title: 'Việc',
  status: 'todo',
  priority: 'normal',
  dueDate: null,
  dueTime: null,
  assignees: [person('2', 'Lê Minh Cường')],
  createdBy: person('1', 'Nguyễn Văn An'),
  updatedAt: '2026-09-20T00:00:00Z',
  doneAt: null,
  commentCount: 0,
  linkCount: 0,
  ...over,
});

const NOW = Date.parse('2026-09-27T05:00:00Z');

describe('filterCards', () => {
  const cards = [
    card({ id: 1, title: 'Poster HBAAC' }),
    card({ id: 2, projectId: 2, title: 'Báo cáo quỹ', assignees: [person('1', 'Nguyễn Văn An')], createdBy: person('3', 'Phạm Thu Dung') }),
    card({ id: 3, title: 'Việc cũ', status: 'done', doneAt: '2026-07-01T00:00:00Z' }),
    card({ id: 4, title: 'Việc mới xong', status: 'done', doneAt: '2026-09-20T00:00:00Z' }),
  ];
  const ids = (cs: TaskCard[]) => cs.map((c) => c.id);

  it('shows one project, hiding work finished more than 30 days ago unless searched for', () => {
    expect(ids(filterCards(cards, { view: 1, q: '', meId: '1', now: NOW }))).toEqual([1, 4]);
    expect(ids(filterCards(cards, { view: 1, q: 'viec cu', meId: '1', now: NOW }))).toEqual([3]);
  });

  it('searches titles and assignees without accents', () => {
    expect(ids(filterCards(cards, { view: 2, q: 'bao cao', meId: '1', now: NOW }))).toEqual([2]);
    expect(ids(filterCards(cards, { view: 1, q: 'cuong', meId: '1', now: NOW }))).toEqual([1, 3, 4]);
  });

  it('"Việc của tôi" gathers what is assigned to me across projects', () => {
    expect(ids(filterCards(cards, { view: 'mine', q: '', meId: '1', now: NOW }))).toEqual([2]);
    expect(ids(filterCards(cards, { view: 'mine', q: '', meId: '2', now: NOW }))).toEqual([1, 4]);
  });

  it('leaves archived projects out of "Việc của tôi" but not off their own board', () => {
    const archived = new Set([1]);
    expect(ids(filterCards(cards, { view: 'mine', q: '', meId: '2', archived, now: NOW }))).toEqual([]);
    expect(ids(filterCards(cards, { view: 1, q: '', meId: '2', archived, now: NOW }))).toEqual([1, 4]);
  });
});

describe('project kinds and archiving', () => {
  const p = (over: Partial<Project>): Project => ({
    id: 1, publicId: '00000000-0000-4000-8000-000000000001', name: 'P', description: '', kind: 'event', genName: null, genCurrent: true, startsOn: null, endsOn: null,
    archivedAt: null, members: [], createdBy: person('1', 'An'), teamId: null, partnerTeamIds: [], eventId: null, eventPublicId: null, eventTitle: null, ...over,
  });

  it('describes a team project by its gen and an event by its dates', () => {
    expect(projectMeta(p({ kind: 'team', genName: 'Gen 8' }))).toBe('Dự án ban, Gen 8');
    expect(projectMeta(p({ startsOn: '2026-10-01', endsOn: '2026-11-30' }))).toBe('01/10/2026 → 30/11/2026');
    expect(projectMeta(p({ startsOn: '2026-10-15', endsOn: '2026-10-15' }))).toBe('15/10/2026');
    expect(projectMeta(p({ endsOn: '2026-11-30' }))).toBe('Đến 30/11/2026');
    expect(projectMeta(p({}))).toBe('');
  });

  it('suggests archiving a past gen\'s team project and an event past its end, once', () => {
    const today = '2026-12-01';
    expect(archiveHint(p({ kind: 'team', genCurrent: false }), today)).toBe('Dự án của gen trước.');
    expect(archiveHint(p({ kind: 'team', genCurrent: true }), today)).toBeNull();
    expect(archiveHint(p({ endsOn: '2026-11-30' }), today)).toBe('Sự kiện đã kết thúc ngày 30/11/2026.');
    expect(archiveHint(p({ endsOn: '2026-12-01' }), today)).toBeNull();
    expect(archiveHint(p({ endsOn: '2026-11-30', archivedAt: '2026-12-01T00:00:00Z' }), today)).toBeNull();
  });
});

describe('groupByStatus', () => {
  it('puts the nearest deadline first, then priority, and the latest finished first', () => {
    const g = groupByStatus([
      card({ id: 1, dueDate: null, priority: 'high' }),
      card({ id: 2, dueDate: '2026-10-01', priority: 'low' }),
      card({ id: 3, dueDate: '2026-10-01', priority: 'high' }),
      card({ id: 4, dueDate: '2026-09-28' }),
      card({ id: 5, status: 'done', doneAt: '2026-09-01T00:00:00Z' }),
      card({ id: 6, status: 'done', doneAt: '2026-09-10T00:00:00Z' }),
    ]);
    expect(g.todo.map((c) => c.id)).toEqual([4, 3, 2, 1]);
    expect(g.done.map((c) => c.id)).toEqual([6, 5]);
    expect(g.doing).toEqual([]);
  });
});

describe('dates', () => {
  it('knows overdue, today and upcoming, and never flags finished work', () => {
    expect(dueState({ dueDate: '2026-09-26', status: 'doing' }, '2026-09-27')).toBe('overdue');
    expect(dueState({ dueDate: '2026-09-27', status: 'todo' }, '2026-09-27')).toBe('today');
    expect(dueState({ dueDate: '2026-09-30', status: 'review' }, '2026-09-27')).toBe('upcoming');
    expect(dueState({ dueDate: '2026-09-01', status: 'done' }, '2026-09-27')).toBeNull();
    expect(dueState({ dueDate: null, status: 'todo' }, '2026-09-27')).toBeNull();
  });

  it('reads today in Vietnam time and formats short dates', () => {
    expect(vnToday(Date.parse('2026-09-27T18:00:00Z'))).toBe('2026-09-28');
    expect(shortDate('2026-10-05')).toBe('05/10');
  });
});

describe('older work read on request (Plan AV)', () => {
  const card = (id: number, status: TaskCard['status'], doneAt: string | null = null) =>
    ({ id, publicId: `00000000-0000-4000-8000-${String(id).padStart(12, '0')}`, projectId: 1, title: `t${id}`, status, priority: 'normal', dueDate: null, dueTime: null, assignees: [], createdBy: { memberId: '1', fullName: 'A' }, updatedAt: '2026-10-01T10:00:00+07:00', doneAt, commentCount: 0, linkCount: 0 }) as TaskCard;
  const now = Date.parse('2026-10-01T12:00:00+07:00');
  const old = card(3, 'done', '2026-07-01T10:00:00+07:00');

  it('hides finished work older than the window, unless it was asked for', () => {
    const cards = [card(1, 'todo'), card(2, 'done', '2026-09-25T10:00:00+07:00'), old];
    expect(filterCards(cards, { view: 1, q: '', meId: '1', now }).map((c) => c.id)).toEqual([1, 2]);
    expect(filterCards(cards, { view: 1, q: '', meId: '1', now, oldDone: true }).map((c) => c.id)).toEqual([1, 2, 3]);
  });

  it('merges the pages read on request, each task once, the board copy winning', () => {
    const reopened = card(3, 'doing');
    expect(withHistory([card(1, 'todo'), reopened], [old, card(4, 'done', '2026-06-01T10:00:00+07:00')]).map((c) => `${c.id}:${c.status}`)).toEqual(['1:todo', '3:doing', '4:done']);
    const board = [card(1, 'todo')];
    expect(withHistory(board, [])).toBe(board);
  });
});

describe('dueLabel', () => {
  const today = '2026-10-17';
  it('says how late, today, tomorrow, or the day', () => {
    expect(dueLabel('2026-10-16', today)).toEqual({ text: 'Quá hạn 1 ngày', tone: 'late' });
    expect(dueLabel('2026-10-17', today)).toEqual({ text: 'Hôm nay', tone: 'soon' });
    expect(dueLabel('2026-10-18', today)).toEqual({ text: 'Mai', tone: 'soon' });
    expect(dueLabel('2026-10-25', today)).toEqual({ text: '25/10', tone: 'later' });
  });
  it('counts days across a month', () => {
    expect(dueLabel('2026-09-30', today).text).toBe('Quá hạn 17 ngày');
  });
});

describe('refineCards', () => {
  const today = '2026-10-17';
  const c = (id: number, extra: object) => ({ id, projectId: 1, title: `T${id}`, status: 'todo', priority: 'normal', dueDate: null, assignees: [], ...extra }) as never;
  const cards = [
    c(1, { assignees: [{ memberId: '7', fullName: 'A' }] }),
    c(2, { priority: 'high' }),
    c(3, { dueDate: '2026-10-24' }),
    c(4, { dueDate: '2026-10-25' }),
    c(5, { dueDate: '2026-10-01', status: 'done' }),
    c(6, { dueDate: '2026-10-01' }),
  ];
  const ids = (f: object) => refineCards(cards, { ...NO_FILTER, ...f }, '7', today).map((x: { id: number }) => x.id);
  it('keeps everything without a filter', () => expect(ids({})).toEqual([1, 2, 3, 4, 5, 6]));
  it('mine', () => expect(ids({ mine: true })).toEqual([1]));
  it('nobody assigned yet (Plan DE A)', () => expect(ids({ unassigned: true })).toEqual([2, 3, 4, 5, 6]));
  it('high priority', () => expect(ids({ high: true })).toEqual([2]));
  it('due within a week or late, not finished', () => expect(ids({ dueSoon: true })).toEqual([3, 6]));
  it('filters add up', () => expect(ids({ high: true, dueSoon: true })).toEqual([]));
});
