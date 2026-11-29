import { tempGrantState } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { accessFromRows, accessStatement, type AccessRow } from '../src/db/roles';
import { sqliteD1 } from './support/sqlite-d1';

// Plan DG C (29/11/2026): a role adds a permission for those of its holders who are in a given Ban now; a Ban alone
// grants nothing. Migration 0068 gives Trưởng ban of Truyền thông "Cấp tạm đăng bài".
describe('a permission by role and Ban', () => {
  const setup = () => {
    const db = sqliteD1();
    db.raw.exec(`INSERT INTO members (id, full_name, email, active, status) VALUES (301, 'Trưởng TT', 'tt@x.vn', 1, 'active'), (302, 'Thành viên TT', 'tv@x.vn', 1, 'active');
      INSERT INTO roles (id, name) VALUES (90, 'Trưởng ban thử');
      INSERT INTO teams (id, name, sort_order) VALUES (91, 'Ban thử', 1), (92, 'Ban khác', 2);
      INSERT INTO role_team_permissions (role_id, team_id, permission) VALUES (90, 91, 'grants.post');`);
    const perms = async (id: number) => accessFromRows((await accessStatement(db, id).all<AccessRow>()).results).permissions;
    return { db, perms };
  };

  it('adds it to a holder of the role who is in the Ban now', async () => {
    const { db, perms } = setup();
    db.raw.exec("INSERT INTO member_roles (member_id, role_id) VALUES (301, 90); INSERT INTO team_members (team_id, member_id) VALUES (91, 301);");
    expect(await perms(301)).toContain('grants.post');
  });

  it('never to someone in the Ban without the role, nor to a holder in another Ban or none', async () => {
    const { db, perms } = setup();
    db.raw.exec("INSERT INTO team_members (team_id, member_id) VALUES (91, 302); INSERT INTO member_roles (member_id, role_id) VALUES (301, 90); INSERT INTO team_members (team_id, member_id) VALUES (92, 301);");
    expect(await perms(302)).not.toContain('grants.post');
    expect(await perms(301)).not.toContain('grants.post');
  });

  it('goes once the holder leaves the Ban', async () => {
    const { db, perms } = setup();
    db.raw.exec("INSERT INTO member_roles (member_id, role_id) VALUES (301, 90); INSERT INTO team_members (team_id, member_id, left_at) VALUES (91, 301, datetime('now', '+7 hours'));");
    expect(await perms(301)).not.toContain('grants.post');
  });
});

describe('a one-time grant', () => {
  const now = Date.parse('2026-11-29T10:00:00+07:00');
  const base = { usedAt: null, revokedAt: null, expiresAt: '2026-12-02T10:00:00+07:00' };
  it('is open until used, taken back or past its time', () => {
    expect(tempGrantState(base, now)).toBe('open');
    expect(tempGrantState({ ...base, usedAt: '2026-11-29T11:00:00+07:00' }, now)).toBe('used');
    expect(tempGrantState({ ...base, revokedAt: '2026-11-29T11:00:00+07:00' }, now)).toBe('revoked');
    expect(tempGrantState(base, Date.parse('2026-12-02T10:00:00+07:00'))).toBe('expired');
  });
});
