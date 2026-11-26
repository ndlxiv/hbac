import type { Me } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { createEvent, deleteEvent, getEvent, setAttendance, snapshotStartedEvents, updateEvent } from '../src/domain/club-events';
import { markNotificationsRead } from '../src/domain/inbox';
import { createProject, deleteTask, updateProject } from '../src/domain/tasks';
import { getMemberActivity } from '../src/domain/activity';
import type { Env } from '../src/env';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';

/** Plan U, part 1: what the club's analysis needs kept, on a real SQLite. */

function setup() {
  const db = sqliteD1();
  const env = { DB: db, CACHE: memoryKv() } as unknown as Env;
  const sql = (q: string) => db.raw.exec(q);
  const rows = <T>(q: string) => db.raw.prepare(q).all() as T[];
  sql(`INSERT INTO members (id, full_name, email, active, status) VALUES
    (1, 'Quản lý', 'q@x.vn', 1, 'active'), (2, 'An', 'an@x.vn', 1, 'active'), (3, 'Bình', 'binh@x.vn', 1, 'active')`);
  sql(`INSERT INTO teams (id, name, sort_order) VALUES (101, 'Ban Một', 1), (102, 'Ban Hai', 2)`);
  sql(`INSERT INTO teams (id, name, sort_order, archived_at) VALUES (103, 'Ban Cũ', 3, '2026-01-01 00:00:00')`);
  return { env, sql, rows };
}
const who = (id: string, permissions: string[] = []) =>
  ({ memberId: id, fullName: `Người ${id}`, status: 'active', active: true, permissions, roles: [], teamId: null }) as unknown as Me;
const wall = (offsetMs: number) => new Date(Date.now() + 7 * 3_600_000 + offsetMs).toISOString().slice(0, 16);
const event = (over: Record<string, unknown> = {}) => ({
  title: 'Họp CLB', kind: 'meeting', location: 'D9', startsAt: wall(-3_600_000), lateMinutes: 15, audience: { kind: 'all' }, ...over,
});
const invitees = (rows: <T>(q: string) => T[], id: number) =>
  rows<{ member_id: number }>(`SELECT member_id FROM event_invitees WHERE event_id = ${id} ORDER BY member_id`).map((r) => r.member_id);

describe('the Ban leading an event or a project, and those taking part', () => {
  it('an event keeps them, the lead never also a partner; an archived Ban is refused', async () => {
    const { env } = setup();
    const e = await createEvent(env, who('1'), event({ teamId: 101, partnerTeamIds: [102, 101], endsAt: wall(3_600_000) }));
    expect(e.teamId).toBe(101);
    expect(e.partnerTeamIds).toEqual([102]);
    expect(e.endsAt).toBe(wall(3_600_000));
    await expect(createEvent(env, who('1'), event({ teamId: 103 }))).rejects.toThrow('đã lưu trữ');
    await expect(createEvent(env, who('1'), event({ partnerTeamIds: [999] }))).rejects.toThrow('Không tìm thấy ban');
  });

  it('an edit keeps a Ban archived since, and changes the partners', async () => {
    const { env, sql } = setup();
    const e = await createEvent(env, who('1'), event({ teamId: 101, partnerTeamIds: [102] }));
    sql(`UPDATE teams SET archived_at = '2026-11-01 00:00:00' WHERE id = 101`);
    const edited = await updateEvent(env, who('1'), e.id, event({ teamId: 101, partnerTeamIds: [] }));
    expect(edited.teamId).toBe(101);
    expect(edited.partnerTeamIds).toEqual([]);
  });

  it('a project keeps them too', async () => {
    const { env } = setup();
    const p = await createProject(env, who('1', ['projects.create']), { name: 'Truyền thông', description: '', kind: 'event', startsOn: null, endsOn: null, members: [], teamId: 102, partnerTeamIds: [101] });
    expect(p.teamId).toBe(102);
    expect(p.partnerTeamIds).toEqual([101]);
    const q = await updateProject(env, who('1'), p.id, { name: 'Truyền thông', description: '', kind: 'event', startsOn: null, endsOn: null, members: [{ memberId: '1', role: 'manager' }], teamId: null, partnerTeamIds: [101, 102] });
    expect(q.teamId).toBeNull();
    expect(q.partnerTeamIds).toEqual([101, 102]);
  });
});

describe('who was invited is taken once the event starts', () => {
  it("takes the whole club however large it is: 150 people never go over D1's 100 parameters", async () => {
    // Production, 27/11/2026: an event for the whole club failed to open, its list bound 180 parameters.
    const { env, sql, rows } = setup();
    const more = Array.from({ length: 147 }, (_, i) => `(${i + 10}, 'Người ${i}', 'n${i}@x.vn', 1, 'active')`).join(', ');
    sql(`INSERT INTO members (id, full_name, email, active, status) VALUES ${more}`);
    const e = await createEvent(env, who('1'), event());
    const detail = await getEvent(env, e.id);
    expect(detail.event.invitedCount).toBe(150);
    expect(invitees(rows, e.id)).toHaveLength(150);
    expect(await snapshotStartedEvents(env)).toBe(0);
  });

  it('not before it starts; at the start, and leaving later does not move the list', async () => {
    const { env, sql, rows } = setup();
    const soon = await createEvent(env, who('1'), event({ startsAt: wall(86_400_000) }));
    await getEvent(env, soon.id);
    expect(invitees(rows, soon.id)).toEqual([]);

    const now = await createEvent(env, who('1'), event());
    const first = await getEvent(env, now.id);
    expect(first.event.invitedCount).toBe(3);
    expect(invitees(rows, now.id)).toEqual([1, 2, 3]);

    // Bình leaves the club: still on this meeting's list, still counted absent there.
    sql(`UPDATE members SET status = 'alumni' WHERE id = 3`);
    const later = await getEvent(env, now.id);
    expect(later.event.invitedCount).toBe(3);
    expect(later.rows.map((r) => r.memberId).sort()).toEqual(['1', '2', '3']);
  });

  it('a new audience lets the list go, and the next read takes it again', async () => {
    const { env, sql, rows } = setup();
    sql(`INSERT INTO roles (id, name, is_system) VALUES (50, 'Ban tổ chức', 0); INSERT INTO member_roles (member_id, role_id) VALUES (2, 50)`);
    const e = await createEvent(env, who('1'), event());
    await getEvent(env, e.id);
    expect(invitees(rows, e.id)).toEqual([1, 2, 3]);
    await updateEvent(env, who('1'), e.id, event({ audience: { kind: 'roles', roleIds: [50] } }));
    expect(invitees(rows, e.id)).toEqual([]);
    await getEvent(env, e.id);
    expect(invitees(rows, e.id)).toEqual([2]);
  });

  it('someone in the audience since the list was taken is added when checked in', async () => {
    const { env, sql, rows } = setup();
    const e = await createEvent(env, who('1'), event());
    await getEvent(env, e.id);
    sql(`INSERT INTO members (id, full_name, email, active, status) VALUES (4, 'Chi', 'chi@x.vn', 1, 'active')`);
    await setAttendance(env, who('1'), e.id, 4, true);
    expect(invitees(rows, e.id)).toEqual([1, 2, 3, 4]);
  });

  it('the hourly job takes the lists of events that started, and only those', async () => {
    const { env, rows } = setup();
    const past = await createEvent(env, who('1'), event());
    const future = await createEvent(env, who('1'), event({ startsAt: wall(86_400_000) }));
    expect(await snapshotStartedEvents(env)).toBe(1);
    expect(invitees(rows, past.id)).toEqual([1, 2, 3]);
    expect(invitees(rows, future.id)).toEqual([]);
    expect(await snapshotStartedEvents(env)).toBe(0);
  });

  it('the statistics count against the list taken, not today\'s audience', async () => {
    const { env, sql } = setup();
    const e = await createEvent(env, who('1'), event());
    await setAttendance(env, who('1'), e.id, 2, true);
    sql(`UPDATE members SET status = 'alumni' WHERE id = 3`);
    const binh = await getMemberActivity(env, who('3'), '3', 'all');
    expect(binh.attendance.invited).toBe(1);
    expect(binh.attendance.absent).toBe(1);
  });
});

describe('what a screen deletes stays for the reports', () => {
  it('an event, with its check-ins and its list', async () => {
    const { env, rows } = setup();
    const e = await createEvent(env, who('1'), event({ teamId: 101 }));
    await setAttendance(env, who('1'), e.id, 2, true);
    await deleteEvent(env, who('1'), e.id);
    const copy = rows<{ kind: string; record_id: number; data: string; archived_by: number }>('SELECT * FROM archived_records');
    expect(copy).toHaveLength(1);
    expect(copy[0]!.kind).toBe('event');
    expect(copy[0]!.archived_by).toBe(1);
    const data = JSON.parse(copy[0]!.data);
    expect(data.event[0].team_id).toBe(101);
    expect(data.checkins.map((c: { member_id: number }) => c.member_id)).toEqual([2]);
    expect(data.invitees).toHaveLength(3);
  });

  it('a check-in undone', async () => {
    const { env, rows } = setup();
    const e = await createEvent(env, who('1'), event());
    await setAttendance(env, who('1'), e.id, 2, true);
    await setAttendance(env, who('1'), e.id, 2, false);
    const copy = rows<{ kind: string; data: string }>("SELECT kind, data FROM archived_records WHERE kind = 'checkin'");
    expect(JSON.parse(copy[0]!.data).checkin[0].member_id).toBe(2);
  });

  it('a task, with who it was given to and when', async () => {
    const { env, sql, rows } = setup();
    const p = await createProject(env, who('1', ['projects.create']), { name: 'Dự án', description: '', kind: 'event', startsOn: null, endsOn: null, members: [{ memberId: '2', role: 'member' }] });
    sql(`INSERT INTO tasks (id, project_id, title, status, priority, created_by) VALUES (70, ${p.id}, 'Poster', 'todo', 'normal', 1);
      INSERT INTO task_assignees (task_id, member_id, assigned_at) VALUES (70, 2, '2026-11-01 09:00:00')`);
    await deleteTask(env, who('1', ['tasks.manage']), 70);
    const data = JSON.parse(rows<{ data: string }>("SELECT data FROM archived_records WHERE kind = 'task'")[0]!.data);
    expect(data.task[0].title).toBe('Poster');
    expect(data.assignees).toEqual([{ member_id: 2, assigned_at: '2026-11-01 09:00:00' }]);
  });

  it('someone taken off a project is kept with the day they joined', async () => {
    const { env, rows } = setup();
    const p = await createProject(env, who('1', ['projects.create']), { name: 'Dự án', description: '', kind: 'event', startsOn: null, endsOn: null, members: [{ memberId: '2', role: 'member' }] });
    const joined = rows<{ joined_at: string | null }>(`SELECT joined_at FROM project_members WHERE project_id = ${p.id} AND member_id = 2`)[0]!.joined_at;
    expect(joined).toMatch(/^\d{4}-\d{2}-\d{2} /);
    await updateProject(env, who('1'), p.id, { name: 'Dự án', description: '', kind: 'event', startsOn: null, endsOn: null, members: [{ memberId: '1', role: 'manager' }] });
    expect(rows<{ member_id: number; joined_at: string }>(`SELECT member_id, joined_at FROM project_member_history WHERE project_id = ${p.id}`)).toEqual([{ member_id: 2, joined_at: joined }]);
  });
});

describe('what members do, ids only', () => {
  it('one notification read is one opened; "mark all" is not', async () => {
    const { env, sql, rows } = setup();
    sql(`INSERT INTO notifications (id, member_id, kind, title, body) VALUES (900, 2, 'ANNOUNCEMENT', 'A', ''), (901, 2, 'ANNOUNCEMENT', 'B', '')`);
    await markNotificationsRead(env, who('2'), [900]);
    await markNotificationsRead(env, who('2'), 'all');
    expect(rows<{ member_id: number; action: string; object_id: number }>('SELECT member_id, action, object_id FROM activity_events')).toEqual([
      { member_id: 2, action: 'open_notification', object_id: 900 },
    ]);
  });
});
