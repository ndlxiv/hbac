import type { Task, TaskBoard } from '@hbac/contract';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HeldDetail } from './task-changes';
import { DETAILS_KEPT, KEPT_VERSION, findDetail, forgetTasks, keepBoard, packBoard, readKeptBoard, rememberDetail, unpackBoard } from './task-store';

const person = (memberId: string, fullName: string) => ({ memberId, fullName });
const task = (id: number): Task => ({
  id, publicId: `00000000-0000-4000-8000-${String(id).padStart(12, '0')}`, projectId: 1, title: `Việc ${id}`, status: 'todo', priority: 'normal', dueTime: null, dueDate: null,
  assignees: [person('2', 'Lê Minh Cường')], createdBy: person('1', 'Nguyễn Văn An'),
  updatedAt: '2026-09-29T10:00:00+07:00', doneAt: null, commentCount: 0, linkCount: 0,
  description: 'Mô tả', links: [], createdAt: '2026-09-29T09:00:00+07:00',
});
const detail = (id: number, over: Partial<HeldDetail> = {}): HeldDetail => ({ task: task(id), activity: [], rev: 10, ...over });
const board: TaskBoard = { rev: 7, cards: [task(1)], projects: [], liveTicket: 'secret-ticket' };

describe('the kept board', () => {
  it('keeps cards, projects and revision, never the live ticket', () => {
    const raw = packBoard(board, 1000)!;
    expect(raw).not.toContain('secret-ticket');
    expect(unpackBoard(raw)).toEqual({ at: 1000, data: { rev: 7, cards: board.cards, projects: [], liveTicket: null } });
  });

  it('keeps nothing of a board not loaded yet', () => {
    expect(packBoard({ rev: 7, cards: null, projects: null })).toBeNull();
    expect(packBoard(undefined)).toBeNull();
  });

  it('treats an old version, a broken entry or a wrong shape as nothing kept', () => {
    expect(unpackBoard(JSON.stringify({ v: 0, at: 1, rev: 1, cards: [], projects: [] }))).toBeNull();
    // Kept before UUIDs (Plan CK): its cards carry no publicId, so it is dropped and the board read whole.
    expect(unpackBoard(JSON.stringify({ v: 1, at: 1, rev: 1, cards: [], projects: [] }))).toBeNull();
    expect(unpackBoard('{broken')).toBeNull();
    expect(unpackBoard(JSON.stringify({ v: KEPT_VERSION, at: 1, rev: 1, cards: 'x', projects: [] }))).toBeNull();
    expect(unpackBoard(null)).toBeNull();
  });
});

describe('the kept tasks', () => {
  it('finds a task kept, newest first, and keeps only the last DETAILS_KEPT', () => {
    let raw: string | null = null;
    for (let id = 1; id <= DETAILS_KEPT + 5; id++) raw = rememberDetail(raw, detail(id), id);
    expect(findDetail(raw, DETAILS_KEPT + 5)?.data.task.id).toBe(DETAILS_KEPT + 5);
    expect(findDetail(raw, 1)).toBeNull();
    expect((JSON.parse(raw!).items as unknown[]).length).toBe(DETAILS_KEPT);
  });

  it('moves a task opened again to the front, without doubling it', () => {
    let raw = rememberDetail(null, detail(1), 1);
    raw = rememberDetail(raw, detail(2), 2);
    raw = rememberDetail(raw, detail(1, { rev: 11 }), 3);
    const items = JSON.parse(raw!).items as Array<{ detail: HeldDetail }>;
    expect(items.map((i) => i.detail.task.id)).toEqual([1, 2]);
    expect(findDetail(raw, 1)?.data.rev).toBe(11);
  });

  it('keeps no card-only placeholder, and forgets a deleted task', () => {
    const raw = rememberDetail(null, detail(1), 1);
    expect(rememberDetail(raw, detail(2, { partial: true }), 2)).toBeNull();
    expect(findDetail(rememberDetail(raw, detail(1, { deleted: true }), 3), 1)).toBeNull();
  });

  it('drops the flags that only mean something on screen', () => {
    const raw = rememberDetail(null, detail(1, { applied: 12 }), 1);
    expect(findDetail(raw, 1)?.data).toEqual({ task: task(1), activity: [], rev: 10 });
    // A list kept before UUIDs (Plan CK) is not read back.
    expect(findDetail(raw!.replace(`"v":${KEPT_VERSION}`, '"v":1'), 1)).toBeNull();
  });
});

describe('forgetting', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('forgets every member but the one kept, and everyone on sign-out, leaving other keys alone', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      get length() { return store.size; },
      key: (i: number) => [...store.keys()][i] ?? null,
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
    keepBoard('1', board);
    keepBoard('2', board);
    store.set('hbac-task-details:2', '{}');
    store.set('hbac-auth', 'x');
    forgetTasks('1');
    expect(readKeptBoard('1')).not.toBeNull();
    expect([...store.keys()].sort()).toEqual(['hbac-auth', 'hbac-tasks:1']);
    forgetTasks();
    expect([...store.keys()]).toEqual(['hbac-auth']);
  });
});
