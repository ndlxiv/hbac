import { describe, expect, it } from 'vitest';
import { buildPlan, initialRoles, keyOfEmail, keyOfMember, peopleInNewGen, type WizardState } from './wizard-plan';

const current = [
  { memberId: '1', fullName: 'An', roleIds: [1] },
  { memberId: '2', fullName: 'Bình', roleIds: [2] },
  { memberId: '3', fullName: 'Cường', roleIds: [] },
];

const base = (over: Partial<WizardState> = {}): WizardState => ({
  gen: { name: 'Gen 8', term: '', startedAt: '2027-09-01' },
  newMembers: [{ fullName: 'Giang', email: 'Giang@x.vn' }],
  leaving: { '2': 'Tốt nghiệp' },
  roles: {},
  sendInvites: true,
  welcome: '',
  ...over,
});

describe('initialRoles', () => {
  it('keeps staying holders, drops leavers', () => {
    expect(initialRoles(current, { '2': '' })).toEqual({ 'id:1': [1], 'id:3': [] });
  });
});

describe('buildPlan', () => {
  it('lists only changed role sets and newcomers who get a role', () => {
    const state = base({
      roles: { ...initialRoles(current, { '2': '' }), [keyOfMember('3')]: [3], [keyOfEmail('giang@x.vn')]: [2] },
    });
    const plan = buildPlan(state, current);
    expect(plan.roles).toEqual([
      { memberId: '3', roleIds: [3] },
      { email: 'giang@x.vn', roleIds: [2] },
    ]);
    expect(plan.leaving).toEqual([{ memberId: '2', reason: 'Tốt nghiệp' }]);
  });

  it('never lists a leaver or a newcomer with no role, or someone removed from the list', () => {
    const state = base({ roles: { [keyOfMember('2')]: [2, 3], [keyOfEmail('giang@x.vn')]: [], [keyOfEmail('gone@x.vn')]: [1] } });
    expect(buildPlan(state, current).roles).toEqual([]);
  });
});

describe('peopleInNewGen', () => {
  it('is the staying members plus the newcomers', () => {
    expect(peopleInNewGen(current, { '2': '' }, [{ fullName: 'Giang', email: 'G@x.vn' }])).toEqual([
      { key: 'id:1', name: 'An', isNew: false },
      { key: 'id:3', name: 'Cường', isNew: false },
      { key: 'email:g@x.vn', name: 'Giang', isNew: true },
    ]);
  });
});
