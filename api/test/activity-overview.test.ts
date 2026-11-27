import type { Me } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { getActivityOverview } from '../src/domain/activity';
import type { Env } from '../src/env';

/** Plan BF: the figures above Thống kê's table, and who may read them. */

const NOW = Date.parse('2026-10-17T12:00:00+07:00');
const all = JSON.stringify({ kind: 'all' });
// The current gen started 01/09, the one before 01/03. Two meetings this gen, one event; one meeting before.
const EVENTS = [
  { id: 1, kind: 'meeting', starts_at: '2026-05-10T18:00', late_minutes: 15, audience: all },
  { id: 2, kind: 'meeting', starts_at: '2026-09-10T18:00', late_minutes: 15, audience: all },
  { id: 3, kind: 'event', starts_at: '2026-09-20T18:00', late_minutes: 15, audience: all },
  { id: 4, kind: 'meeting', starts_at: '2026-10-10T18:00', late_minutes: 15, audience: all },
  { id: 5, kind: 'meeting', starts_at: '2026-10-30T18:00', late_minutes: 15, audience: all },
];
// Before this gen: member 1 came to event 1, member 2 did not.
const CHECKINS = [{ event_id: 1, member_id: 1, checked_in_at: '2026-05-10 18:01:00' }];

function env() {
  const asked: unknown[][] = [];
  const route = (sql: string) => {
    if (/FROM events/.test(sql)) return EVENTS;
    if (/FROM event_checkins/.test(sql)) return CHECKINS;
    if (/LEFT JOIN team_members/.test(sql)) return [{ id: 1 }, { id: 2 }];
    if (/FROM members/.test(sql)) return [{ id: 1 }, { id: 2 }];
    return [];
  };
  const one = (sql: string) => {
    if (/status = 'current'/.test(sql)) return { started_at: '2026-09-01 00:00:00', name: 'Gen 7' };
    if (/status != 'current'/.test(sql)) return { started_at: '2026-03-01 00:00:00' };
    return null;
  };
  const stmt = (sql: string) => {
    const s = {
      sql,
      bind: (...a: unknown[]) => {
        asked.push([sql, ...a]);
        return s;
      },
      all: async () => ({ results: route(sql) }),
      first: async () => one(sql),
    };
    return s;
  };
  const DB = { prepare: stmt, batch: async (ss: Array<{ sql: string }>) => ss.map((s) => ({ results: route(s.sql) })) };
  return { e: { DB } as unknown as Env, asked };
}
const me = (permissions: string[], teamId: number | null = null) => ({ memberId: '1', permissions, roles: [], teamId, status: 'active', active: true }) as unknown as Me;

describe('getActivityOverview', () => {
  it('counts the meetings held this gen and the attendance in the gen before', async () => {
    const { e } = env();
    const o = await getActivityOverview(e, me(['reports.view']), 'gen', 'all', NOW);
    expect(o).toEqual({ from: '2026-09-01', genName: 'Gen 7', meetingsHeld: 2, previousRate: 0.5 });
  });

  it('includes the entire last day of a custom range and excludes later meetings', async () => {
    const { e } = env();
    const range = { from: '2026-09-10', to: '2026-09-10', group: 'day' };
    expect(await getActivityOverview(e, me(['reports.view']), 'gen', 'all', NOW, range)).toEqual({
      from: range.from, genName: null, meetingsHeld: 1, previousRate: null,
      attendanceTrend: [{ period: '2026-09-10', attended: 0, invited: 2 }],
    });
  });

  it('groups the same attendance by Vietnam calendar week or month', async () => {
    const { e } = env();
    const span = { from: '2026-05-09', to: '2026-05-10' };
    const weekly = await getActivityOverview(e, me(['reports.view']), 'gen', 'all', NOW, { ...span, group: 'week' });
    const monthly = await getActivityOverview(e, me(['reports.view']), 'gen', 'all', NOW, { ...span, group: 'month' });
    expect(weekly.attendanceTrend).toEqual([{ period: '2026-05-04', attended: 1, invited: 2 }]);
    expect(monthly.attendanceTrend).toEqual([{ period: '2026-05', attended: 1, invited: 2 }]);
  });

  it('rejects impossible days in a custom range', async () => {
    const { e } = env();
    await expect(getActivityOverview(e, me(['reports.view']), 'gen', 'all', NOW, {
      from: '2026-02-30', to: '2026-03-02',
    })).rejects.toThrow('Khoảng ngày không hợp lệ.');
  });

  it('has nothing to compare for all time', async () => {
    const { e } = env();
    expect((await getActivityOverview(e, me(['reports.view']), 'all', 'all', NOW)).previousRate).toBeNull();
  });

  it('refuses a member who sees only their own', async () => {
    const { e } = env();
    await expect(getActivityOverview(e, me([]), 'gen', 'all', NOW)).rejects.toThrow();
  });

  it('reads reports.team holders their own Ban, whatever they ask', async () => {
    const { e, asked } = env();
    await getActivityOverview(e, me(['reports.team'], 4), 'gen', 'all', NOW);
    const people = asked.find((a) => /LEFT JOIN team_members/.test(String(a[0])))!;
    expect(people.slice(1)).toEqual([4]);
  });

  it('lets a manager pick a Ban, or those with none', async () => {
    const one = env();
    await getActivityOverview(one.e, me(['members.manage']), 'gen', '9', NOW);
    expect(one.asked.find((a) => /LEFT JOIN team_members/.test(String(a[0])))!.slice(1)).toEqual([9]);
    const none = env();
    await getActivityOverview(none.e, me(['members.manage']), 'gen', 'none', NOW);
    expect(String(none.asked.find((a) => /LEFT JOIN team_members/.test(String(a[0])))![0])).toContain('tm.team_id IS NULL');
  });
});
