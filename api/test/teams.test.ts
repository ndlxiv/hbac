import { readFileSync } from 'node:fs';
import { docAccess, taskAccess } from '@hbac/contract';
import { describe, expect, it } from 'vitest';

const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');

/**
 * Plan AL (decided 30/09/2026): roles alone carry permissions; a Ban (team) only groups members. Plan DG C (29/11/2026):
 * a role may add a permission for those of its holders in a given Ban, read in one place, `db/role-ban.ts`, and only
 * through a role the member holds. These hold the line in the code that decides access.
 */
describe('a Ban grants nothing', () => {
  it('never reaches the files that decide who may do what', () => {
    for (const f of ['../src/domain/rbac.ts', '../src/domain/roles.ts', '../src/db/roles.ts', '../src/domain/auth.ts', '../src/index.ts']) {
      expect(src(f), f).not.toMatch(/team_members|teamId|team_id|\bteams\b/);
    }
  });

  it('adds to a role only, in one place', () => {
    const roleBan = src('../src/db/role-ban.ts');
    // Every row needs the role held (member_roles) and the current Ban row: a Ban alone grants nothing.
    expect(roleBan).toMatch(/FROM member_roles mr\s+JOIN roles r ON r.id = mr.role_id\s+JOIN role_team_permissions/);
    expect(roleBan).toContain('tm.left_at IS NULL');
    expect(src('../src/db/roles.ts')).toContain('UNION ALL ${ROLE_IN_BAN_ACCESS}');
  });

  it('is not an input of the shared access rules', () => {
    for (const fn of [docAccess, taskAccess]) expect(fn.toString()).not.toMatch(/team/i);
  });
});

describe('sanitizeTeam', async () => {
  const { sanitizeTeam, sanitizeMemberIds, TEAM_MOVE_MAX } = await import('../src/domain/teams');

  it('trims, collapses spaces and defaults the order', () => {
    expect(sanitizeTeam({ name: '  Đối ngoại   &  Sự kiện ', description: ' Lo tài trợ ' })).toEqual({ name: 'Đối ngoại & Sự kiện', description: 'Lo tài trợ', sortOrder: 0 });
  });

  it('refuses no name, a long one, a long description and a bad order', () => {
    expect(() => sanitizeTeam({ name: '  ' })).toThrow('Ban cần có tên.');
    expect(() => sanitizeTeam({ name: 'x'.repeat(61) })).toThrow();
    expect(() => sanitizeTeam({ name: 'Ban', description: 'x'.repeat(201) })).toThrow();
    for (const sortOrder of [-1, 1.5, 1000, 'a']) expect(() => sanitizeTeam({ name: 'Ban', sortOrder })).toThrow();
  });

  it('takes each member once, refuses bad ids, nobody, or too many', () => {
    expect(sanitizeMemberIds(['3', 3, '4'])).toEqual([3, 4]);
    expect(() => sanitizeMemberIds([])).toThrow();
    expect(() => sanitizeMemberIds(['x'])).toThrow();
    expect(() => sanitizeMemberIds([0])).toThrow();
    expect(() => sanitizeMemberIds(Array.from({ length: TEAM_MOVE_MAX + 1 }, (_, i) => i + 1))).toThrow();
  });
});

describe('"Theo ban" (Plan AL 5)', async () => {
  const { sanitizeAudience, audienceLabel } = await import('../src/domain/inbox');
  const { inAudience } = await import('../src/domain/checkin');
  const member = { id: 7, status: 'active', active: true, roleIds: [2], teamId: 3 };

  it('is a kind of audience, with at least one team', () => {
    expect(sanitizeAudience({ kind: 'teams', teamIds: ['3', 3, 4] })).toEqual({ kind: 'teams', teamIds: [3, 4] });
    expect(() => sanitizeAudience({ kind: 'teams', teamIds: [] })).toThrow('Chọn ít nhất một ban.');
    expect(() => sanitizeAudience({ kind: 'teams', teamIds: ['x'] })).toThrow();
  });

  it('reaches the members of those teams, never alumni or the locked', () => {
    expect(inAudience({ kind: 'teams', teamIds: [3] }, member)).toBe(true);
    expect(inAudience({ kind: 'teams', teamIds: [4] }, member)).toBe(false);
    expect(inAudience({ kind: 'teams', teamIds: [3] }, { ...member, teamId: null })).toBe(false);
    expect(inAudience({ kind: 'teams', teamIds: [3] }, { ...member, status: 'alumni' })).toBe(false);
    expect(inAudience({ kind: 'teams', teamIds: [3] }, { ...member, active: false })).toBe(false);
  });

  it('is labelled with the teams\' names', () => {
    expect(audienceLabel({ kind: 'teams', teamIds: [3, 9] }, [], [{ id: 3, name: 'Chuyên môn' }])).toBe('Ban: Chuyên môn, #9 (đã xoá)');
  });
});

describe('leaving the club leaves the Ban (Plan AL 6)', () => {
  it('closes the team row wherever someone becomes alumni', () => {
    const g = src('../src/domain/generations.ts');
    // The whole function, up to the next exported one.
    const at = (fn: string) => {
      const from = g.indexOf(`export async function ${fn}(`);
      const next = g.indexOf('\nexport ', from + 1);
      return g.slice(from, next < 0 ? undefined : next);
    };
    expect(at('startNewGeneration')).toMatch(/leaveTeamStatements\(db, clean\.leaving/);
    expect(at('setMemberStatus')).toMatch(/leaveTeamStatements\(env\.DB, \[id\]/);
  });
});

describe('the attendance flag is not about access (Plan DI C)', () => {
  it('is read by no file that decides access', () => {
    for (const f of ['../src/domain/rbac.ts', '../src/domain/roles.ts', '../src/db/roles.ts', '../src/domain/auth.ts', '../src/index.ts', '../src/db/role-ban.ts']) {
      expect(src(f), f).not.toMatch(/counts_attendance|countsAttendance|attendanceExempt/);
    }
    for (const fn of [docAccess, taskAccess]) expect(fn.toString()).not.toMatch(/attendance/i);
  });
});
