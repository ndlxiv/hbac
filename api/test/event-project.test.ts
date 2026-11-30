import type { Me } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { createEvent, deleteEvent, listEvents, updateEvent } from '../src/domain/club-events';
import { createProject, listTasks, updateProject } from '../src/domain/tasks';
import type { Env } from '../src/env';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';

/** Plan DI D: an event and its project, linked or made together. */

function setup() {
  const db = sqliteD1();
  const env = { DB: db, CACHE: memoryKv() } as unknown as Env;
  const sql = (q: string) => db.raw.exec(q);
  const rows = <T>(q: string) => db.raw.prepare(q).all() as T[];
  sql(`INSERT INTO members (id, full_name, email, active, status) VALUES
    (1, 'Quản lý', 'q@x.vn', 1, 'active'), (2, 'An', 'an@x.vn', 1, 'active')`);
  sql(`INSERT INTO teams (id, name, sort_order) VALUES (101, 'Ban Một', 1), (102, 'Ban Hai', 2)`);
  return { env, sql, rows };
}
const who = (id: string, permissions: string[] = []) =>
  ({ memberId: id, fullName: `Người ${id}`, status: 'active', active: true, permissions, roles: [], teamId: null }) as unknown as Me;
const event = (over: Record<string, unknown> = {}) => ({
  title: 'Hội trại', kind: 'event', location: 'D9', startsAt: '2030-03-02T08:00', lateMinutes: 15, audience: { kind: 'all' }, ...over,
});
const proj = (name: string, managerId: string, over: Record<string, unknown> = {}) =>
  ({ name, description: '', kind: 'event', startsOn: null, endsOn: null, members: [{ memberId: managerId, role: 'manager' }], ...over });
const rev = (rows: <T>(q: string) => T[]) => rows<{ rev: number }>('SELECT rev FROM task_board WHERE id = 1')[0]!.rev;

describe('an event made with a new project', () => {
  it('makes both in one batch, from the event, with its caller as manager and no tasks', async () => {
    const { env, rows } = setup();
    const before = rev(rows);
    const e = await createEvent(env, who('1', ['projects.create']), event({ teamId: 101, partnerTeamIds: [102], endsAt: '2030-03-04T17:00', project: { mode: 'new' } }));
    expect(e.projectName).toBe('Hội trại');
    const p = rows<{ id: number; kind: string; starts_on: string; ends_on: string; team_id: number; event_id: number; created_by: number }>('SELECT * FROM projects')[0]!;
    expect(p).toMatchObject({ kind: 'event', starts_on: '2030-03-02', ends_on: '2030-03-04', team_id: 101, event_id: e.id, created_by: 1 });
    expect(rows('SELECT team_id FROM project_partner_teams WHERE project_id = ' + p.id)).toEqual([{ team_id: 102 }]);
    expect(rows('SELECT role FROM project_members WHERE member_id = 1')).toEqual([{ role: 'manager' }]);
    expect(rows('SELECT id FROM tasks')).toEqual([]);
    expect(rev(rows)).toBeGreaterThan(before);
  });

  it('is refused without projects.create, and writes no event', async () => {
    const { env, rows } = setup();
    await expect(createEvent(env, who('1'), event({ project: { mode: 'new' } }))).rejects.toThrow('không có quyền tạo dự án');
    expect(rows('SELECT id FROM events')).toEqual([]);
  });

  it('is refused when a project of that name exists', async () => {
    const { env, rows } = setup();
    await createProject(env, who('1', ['projects.create']), proj('Hội trại', '1'));
    await expect(createEvent(env, who('1', ['projects.create']), event({ project: { mode: 'new' } }))).rejects.toThrow('Đã có dự án tên');
    expect(rows('SELECT id FROM events')).toEqual([]);
  });
});

describe('an event linked to an existing project', () => {
  it('links one the caller manages, once, and the project says which event', async () => {
    const { env, rows } = setup();
    const p = await createProject(env, who('1', ['projects.create']), proj('Việc hội trại', '1'));
    const e = await createEvent(env, who('1'), event({ project: { mode: 'link', projectId: p.id } }));
    expect(e.projectId).toBe(p.id);
    const board = await listTasks(env, who('1'), undefined);
    expect(board.projects?.[0]).toMatchObject({ eventId: e.id, eventTitle: 'Hội trại' });
    await expect(createEvent(env, who('1'), event({ title: 'Khác', project: { mode: 'link', projectId: p.id } }))).rejects.toThrow('đã gắn với sự kiện khác');
    expect(rows('SELECT id FROM events')).toHaveLength(1);
  });

  it('refuses a project the caller does not manage, a team project and an archived one', async () => {
    const { env, sql } = setup();
    const theirs = await createProject(env, who('2', ['projects.create']), proj('Của An', '2'));
    await expect(createEvent(env, who('1'), event({ project: { mode: 'link', projectId: theirs.id } }))).rejects.toThrow('không quản lý');
    // tasks.manage manages every project
    await expect(createEvent(env, who('1', ['tasks.manage']), event({ project: { mode: 'link', projectId: theirs.id } }))).resolves.toBeTruthy();
    const team = await createProject(env, who('1', ['projects.create']), proj('Ban', '1', { kind: 'team' }));
    await expect(createEvent(env, who('1'), event({ title: 'B', project: { mode: 'link', projectId: team.id } }))).rejects.toThrow('loại sự kiện');
    const old = await createProject(env, who('1', ['projects.create']), proj('Cũ', '1'));
    sql(`UPDATE projects SET archived_at = '2026-01-01 00:00:00' WHERE id = ${old.id}`);
    await expect(createEvent(env, who('1'), event({ title: 'C', project: { mode: 'link', projectId: old.id } }))).rejects.toThrow('lưu trữ');
  });

  it('an edit changes the link, frees it with none, and leaves it when project is left out', async () => {
    const { env, rows } = setup();
    const a = await createProject(env, who('1', ['projects.create']), proj('A', '1'));
    const b = await createProject(env, who('1', ['projects.create']), proj('B', '1'));
    const e = await createEvent(env, who('1'), event({ project: { mode: 'link', projectId: a.id } }));
    const kept = await updateEvent(env, who('1'), e.id, event({ title: 'Đổi tên' }));
    expect(kept.projectId).toBe(a.id);
    const swapped = await updateEvent(env, who('1'), e.id, event({ project: { mode: 'link', projectId: b.id } }));
    expect(swapped.projectId).toBe(b.id);
    expect(rows<{ event_id: number | null }>(`SELECT event_id FROM projects WHERE id = ${a.id}`)[0]!.event_id).toBeNull();
    const before = rev(rows);
    const freed = await updateEvent(env, who('1'), e.id, event({ project: { mode: 'none' } }));
    expect(freed.projectId).toBeNull();
    expect(rows('SELECT id FROM projects')).toHaveLength(2);
    expect(rev(rows)).toBeGreaterThan(before);
  });

  it('deleting the event frees its project, never deleting it', async () => {
    const { env, rows } = setup();
    const a = await createProject(env, who('1', ['projects.create']), proj('A', '1'));
    const e = await createEvent(env, who('1'), event({ project: { mode: 'link', projectId: a.id } }));
    await deleteEvent(env, who('1'), e.id);
    expect(rows<{ event_id: number | null }>('SELECT event_id FROM projects')).toEqual([{ event_id: null }]);
    expect(await listEvents(env)).toEqual([]);
  });
});

describe('from the project side', () => {
  it('a project takes an event with no project, and an event already taken is refused', async () => {
    const { env } = setup();
    const e = await createEvent(env, who('1'), event());
    await expect(createProject(env, who('1', ['projects.create']), proj('X', '1', { eventId: e.id }))).rejects.toThrow('không có quyền gắn sự kiện');
    const p = await createProject(env, who('1', ['projects.create', 'events.manage']), proj('P', '1', { eventId: e.id }));
    expect(p.eventId).toBe(e.id);
    const q = await createProject(env, who('1', ['projects.create']), proj('Q', '1'));
    await expect(updateProject(env, who('1', ['events.manage']), q.id, proj('Q', '1', { eventId: e.id }))).rejects.toThrow('đã có dự án khác');
    const kept = await updateProject(env, who('1'), p.id, proj('P', '1', { eventId: e.id }));
    expect(kept.eventId).toBe(e.id);
    const freed = await updateProject(env, who('1'), p.id, proj('P', '1', { eventId: null }));
    expect(freed.eventId).toBeNull();
  });
});
