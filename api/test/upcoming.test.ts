import type { Me } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { getMyCalendar, getMyUpcoming } from '../src/domain/club-events';
import type { Env } from '../src/env';

/** Plan BF: Cá nhân's "Sắp tới" holds the caller's own events and tasks, nobody else's. */

const ev = (id: number, starts_at: string, audience: unknown) => ({
  id, title: `E${id}`, kind: 'meeting', location: 'D3-301', starts_at, late_minutes: 15, audience: JSON.stringify(audience),
  present_code: null, present_seen_ms: null, created_by: 1, created_by_name: 'A',
});

function env(events: unknown[], tasks: unknown[]) {
  const binds: unknown[][] = [];
  const DB = {
    prepare: (sql: string) => {
      const s = {
        sql,
        bind: (...a: unknown[]) => {
          binds.push([sql, ...a]);
          return s;
        },
        all: async () => ({ results: /FROM task_assignees/.test(sql) ? tasks : events }),
      };
      return s;
    },
  };
  return { e: { DB } as unknown as Env, binds };
}
const me = { memberId: '7', status: 'active', active: true, roles: [{ id: 2, name: 'R', isSystem: false }], teamId: 4 } as unknown as Me;
const NOW = Date.parse('2026-10-17T09:00:00+07:00');

describe('getMyUpcoming', () => {
  it('keeps the events the caller is expected at, from today on, soonest first, three at most', async () => {
    const { e } = env(
      [
        ev(1, '2026-10-16T18:00', { kind: 'all' }),
        ev(2, '2026-10-25T18:00', { kind: 'all' }),
        ev(3, '2026-10-20T18:00', { kind: 'teams', teamIds: [4] }),
        ev(4, '2026-10-19T18:00', { kind: 'teams', teamIds: [9] }),
        ev(5, '2026-10-17T07:00', { kind: 'roles', roleIds: [2] }),
        ev(6, '2026-10-30T18:00', { kind: 'members', memberIds: ['7'] }),
      ],
      [],
    );
    const r = await getMyUpcoming(e, me, NOW);
    expect(r.events.map((x) => x.eventId)).toEqual([5, 3, 2]);
    expect(r.events[0]).toMatchObject({ location: 'D3-301', kind: 'meeting' });
  });

  it('asks for the caller own tasks only', async () => {
    const { e, binds } = env([], [{ id: 9, title: 'T', due_date: '2026-10-21', project_name: 'P' }]);
    const r = await getMyUpcoming(e, me, NOW);
    expect(r.tasks).toEqual([{ taskId: 9, title: 'T', projectName: 'P', dueDate: '2026-10-21' }]);
    const task = binds.find((b) => /FROM task_assignees/.test(String(b[0])))!;
    expect(task.slice(1)).toEqual([7, 3]);
  });

  it('gives alumni no events', async () => {
    const { e } = env([ev(1, '2026-10-20T18:00', { kind: 'all' })], []);
    expect((await getMyUpcoming(e, { ...me, status: 'alumni' } as Me, NOW)).events).toEqual([]);
  });
});

describe('getMyCalendar (Plan DI E)', () => {
  it('keeps the caller events of the month, past days too, and asks for their own tasks in the month', async () => {
    const { e, binds } = env(
      [ev(1, '2026-10-02T18:00', { kind: 'all' }), ev(2, '2026-11-02T18:00', { kind: 'all' }), ev(3, '2026-10-30T18:00', { kind: 'members', memberIds: [99] })],
      [{ id: 9, public_id: 'p9', title: 'T', due_date: '2026-10-21' }],
    );
    const r = await getMyCalendar(e, me, '2026-10');
    expect(r.events.map((x) => x.eventId)).toEqual([1]);
    expect(r.tasks).toEqual([{ taskId: 9, publicId: 'p9', title: 'T', dueDate: '2026-10-21' }]);
    const task = binds.find((b) => /FROM task_assignees/.test(String(b[0])))!;
    expect(task.slice(1)).toEqual(['2026-10-01', '2026-10-31', 7]);
  });

  it('refuses a month that is not one', async () => {
    const { e } = env([], []);
    await expect(getMyCalendar(e, me, '2026-13')).rejects.toBeTruthy();
  });
});
