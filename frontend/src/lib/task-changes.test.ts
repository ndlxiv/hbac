import type { Task, TaskActivity, TaskBoard, TaskChange } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { applyToBoard, applyToDetail, cardOf, countsMayMove, parseTaskLive, refreshNeeded, type HeldDetail } from './task-changes';

const person = (memberId: string, fullName: string) => ({ memberId, fullName });
const task = (over: Partial<Task> = {}): Task => ({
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
  updatedAt: '2026-09-29T10:00:00+07:00',
  doneAt: null,
  commentCount: 0,
  linkCount: 0,
  description: 'Mô tả',
  links: [],
  createdAt: '2026-09-29T09:00:00+07:00',
  ...over,
});
const line = (id: number, over: Partial<TaskActivity> = {}): TaskActivity => ({
  id,
  kind: 'comment',
  by: person('2', 'Lê Minh Cường'),
  body: `Bình luận ${id}`,
  fromStatus: null,
  toStatus: null,
  at: '2026-09-29T10:00:00+07:00',
  ...over,
});
const saved = (rev: number, t: Task, activity: TaskActivity | null = null): TaskChange => ({ kind: 'task', rev, task: t, activity });
const board = (rev: number, cards = [cardOf(task())]): TaskBoard => ({ rev, cards, projects: [] });

describe('applyToBoard', () => {
  it('applies the next change and moves to its revision', () => {
    const r = applyToBoard(board(10), saved(11, task({ status: 'doing' })));
    expect(r.gap).toBe(false);
    expect(r.board.rev).toBe(11);
    expect(r.board.cards?.[0]?.status).toBe('doing');
  });

  it('keeps a card, not the whole task', () => {
    const r = applyToBoard(board(10), saved(11, task({ title: 'Mới' })));
    expect(r.board.cards?.[0]).toEqual(cardOf(task({ title: 'Mới' })));
    expect(r.board.cards?.[0]).not.toHaveProperty('description');
  });

  it('adds a new task on top, and removes a deleted one', () => {
    const added = applyToBoard(board(10), saved(11, task({ id: 2, title: 'Thêm' })));
    expect(added.board.cards?.map((c) => c.id)).toEqual([2, 1]);
    const gone = applyToBoard(added.board, { kind: 'deleted', rev: 12, taskId: 1, projectId: 1 });
    expect(gone.board.cards?.map((c) => c.id)).toEqual([2]);
    expect(gone.board.rev).toBe(12);
  });

  it('ignores a change the board already has (a reload got there first, or a push repeats an answer)', () => {
    const b = board(11);
    expect(applyToBoard(b, saved(11, task({ status: 'done' }))).board).toBe(b);
    expect(applyToBoard(b, saved(9, task({ status: 'done' }))).board).toBe(b);
  });

  it('shows a change past a gap but keeps the revision, and says so, so the board is read again', () => {
    const r = applyToBoard(board(10), saved(13, task({ status: 'review' })));
    expect(r.gap).toBe(true);
    expect(r.board.rev).toBe(10);
    expect(r.board.cards?.[0]?.status).toBe('review');
  });

  it('leaves a board with no cards yet alone', () => {
    const b: TaskBoard = { rev: 10, cards: null, projects: null };
    expect(applyToBoard(b, saved(11, task())).board).toBe(b);
  });
});

describe('applyToDetail', () => {
  const held = (over: Partial<HeldDetail> = {}): HeldDetail => ({ task: task(), activity: [line(1, { kind: 'created' })], rev: 10, ...over });

  it('takes the new state and appends the line the change wrote', () => {
    const d = applyToDetail(held(), saved(11, task({ commentCount: 1 }), line(5)));
    expect(d?.task.commentCount).toBe(1);
    expect(d?.activity.map((a) => a.id)).toEqual([1, 5]);
    expect(d?.rev).toBe(10);
  });

  it('replaces a comment edited in place and takes away one deleted (Plan DE B)', () => {
    const two = applyToDetail(held(), saved(11, task({ commentCount: 1 }), line(5)))!;
    const edited = applyToDetail(two, { kind: 'task', rev: 12, task: task({ commentCount: 1 }), activity: line(5, { body: 'Đã sửa', editedAt: '2026-09-29T10:02:00+07:00' }), replaced: true })!;
    expect(edited.activity.map((a) => a.body)).toEqual(['Bình luận 1', 'Đã sửa']);
    expect(edited.activity[1]!.editedAt).toBeTruthy();
    const gone = applyToDetail(edited, { kind: 'task', rev: 13, task: task({ commentCount: 0 }), activity: null, removedActivityId: 5 })!;
    expect(gone.activity.map((a) => a.id)).toEqual([1]);
    expect(gone.task.commentCount).toBe(0);
    // Pushed again after it was applied: nothing comes back.
    expect(applyToDetail(gone, { kind: 'task', rev: 13, task: task({ commentCount: 0 }), activity: null, removedActivityId: 5 })!.activity.map((a) => a.id)).toEqual([1]);
  });

  it('never doubles a line that was both answered and pushed', () => {
    const once = applyToDetail(held(), saved(11, task(), line(5)))!;
    expect(applyToDetail(once, saved(11, task(), line(5)))).toBe(once);
  });

  it('keeps lines in order when they arrive out of order, and never goes back to an older state', () => {
    const newer = applyToDetail(held(), saved(12, task({ status: 'doing' }), line(6, { kind: 'status', toStatus: 'doing' })))!;
    const late = applyToDetail(newer, saved(11, task({ status: 'todo', commentCount: 1 }), line(5)))!;
    expect(late.activity.map((a) => a.id)).toEqual([1, 5, 6]);
    expect(late.task.status).toBe('doing');
  });

  it('ignores other tasks, and turns null when this one is deleted', () => {
    const d = held();
    expect(applyToDetail(d, saved(11, task({ id: 2 })))).toBe(d);
    expect(applyToDetail(d, { kind: 'deleted', rev: 11, taskId: 2, projectId: 1 })).toBe(d);
    expect(applyToDetail(d, { kind: 'deleted', rev: 11, taskId: 1, projectId: 1 })).toBeNull();
  });
});

describe('parseTaskLive', () => {
  it('takes the three kinds the channel sends', () => {
    const c = saved(11, task(), line(5));
    expect(parseTaskLive(JSON.stringify(c))).toEqual(c);
    expect(parseTaskLive(JSON.stringify({ kind: 'deleted', rev: 12, taskId: 1, projectId: 1 }))).toEqual({ kind: 'deleted', rev: 12, taskId: 1, projectId: 1 });
    expect(parseTaskLive(JSON.stringify({ kind: 'refresh', rev: 13 }))).toEqual({ kind: 'refresh', rev: 13 });
  });

  it('drops pongs, broken JSON and anything malformed', () => {
    for (const bad of ['pong', '{bad', 'null', '1', JSON.stringify({ kind: 'task', rev: 'x' }), JSON.stringify({ kind: 'task', rev: 3, task: { id: 1 } }),
      JSON.stringify({ kind: 'task', rev: 3, task: { ...task(), status: 'lost' }, activity: null }), JSON.stringify({ kind: 'deleted', rev: 3 }),
      JSON.stringify({ kind: 'other', rev: 3 })]) {
      expect(parseTaskLive(bad), bad).toBeNull();
    }
    expect(parseTaskLive(42)).toBeNull();
  });
});

describe('refreshNeeded', () => {
  it('reads again only a board that is behind, or not loaded yet', () => {
    expect(refreshNeeded(board(10), 11)).toBe(true);
    expect(refreshNeeded(board(11), 11)).toBe(false);
    expect(refreshNeeded(undefined, 3)).toBe(true);
  });
});

describe('countsMayMove (Plan AU 3)', () => {
  const task = (status: string, ids: string[]) => ({ status, assignees: ids.map((memberId) => ({ memberId })) });
  const change = (status: string, ids: string[]) => ({ kind: 'task', rev: 2, task: task(status, ids), activity: null }) as unknown as TaskChange;
  it('stays quiet for a comment, a title or a priority: the same status and people', () => {
    expect(countsMayMove(change('doing', ['1', '2']), task('doing', ['2', '1']))).toBe(false);
  });
  it('reads again when the status or the people change, or the task comes or goes', () => {
    expect(countsMayMove(change('review', ['1']), task('doing', ['1']))).toBe(true);
    expect(countsMayMove(change('doing', ['1', '3']), task('doing', ['1']))).toBe(true);
    expect(countsMayMove(change('todo', ['1']), undefined)).toBe(true);
    expect(countsMayMove({ kind: 'deleted', rev: 3, taskId: 1, projectId: 1 } as unknown as TaskChange, task('todo', ['1']))).toBe(true);
  });
});
