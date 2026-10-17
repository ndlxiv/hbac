import { describe, expect, it } from 'vitest';
import { audienceReach } from './audience-reach';

const m = (id: string, extra: object = {}) => ({ memberId: id, active: true, status: 'active', teamId: null, roles: [], ...extra });
const people = [
  m('1', { teamId: 2, roles: [{ id: 5 }, { id: 6 }] }),
  m('2', { teamId: 2 }),
  m('3', { teamId: 4, roles: [{ id: 6 }] }),
  m('4', { status: 'alumni', teamId: 2, roles: [{ id: 5 }] }),
  m('5', { active: false, roles: [{ id: 5 }] }),
];

describe('audienceReach', () => {
  it('counts current members only', () => expect(audienceReach({ kind: 'all' }, people)).toBe(3));
  it('a Ban', () => expect(audienceReach({ kind: 'teams', teamIds: [2] }, people)).toBe(2));
  it('roles, each person once', () => expect(audienceReach({ kind: 'roles', roleIds: [5, 6] }, people)).toBe(2));
  it('people chosen, never alumni', () => expect(audienceReach({ kind: 'members', memberIds: ['1', '4'] }, people)).toBe(1));
});
