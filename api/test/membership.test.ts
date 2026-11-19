import { PERMISSION_NAMES, parseMemberList, type HandoverPlan, type MemberStanding, type RoleSummary } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { checkLeave, evaluateHandover, ineligibleForNewBill, type HandoverSnapshot, type SnapshotMember } from '../src/domain/membership';

const ADMIN = 1;
const TREASURER = 2;
const COMMS = 3;

const roles: RoleSummary[] = [
  { id: ADMIN, name: 'Quản trị viên', isSystem: true, description: '', permissions: [...PERMISSION_NAMES], memberCount: 1 },
  { id: TREASURER, name: 'Thủ quỹ', isSystem: false, description: '', permissions: ['bills.approve', 'reports.view'], memberCount: 1 },
  { id: COMMS, name: 'Biên tập trang công khai', isSystem: false, description: '', permissions: ['posts.manage'], memberCount: 0 },
];

const m = (id: number, fullName: string, roleIds: number[] = [], extra: Partial<SnapshotMember> = {}): SnapshotMember => ({
  id: String(id), fullName, email: `${fullName.toLowerCase().replace(/\s/g, '')}@hbac.test`, status: 'active', active: true, hasPassword: true, roleIds, ...extra,
});

function snapshot(over: Partial<HandoverSnapshot> = {}): HandoverSnapshot {
  const standings = new Map<string, MemberStanding>([
    ['4', { memberId: '4', owes: 150_000, owesBills: 2, owed: 0, owedBills: 0 }],
    ['5', { memberId: '5', owes: 0, owesBills: 0, owed: 90_000, owedBills: 1 }],
  ]);
  return {
    members: [
      m(1, 'An', [ADMIN]),
      m(2, 'Binh', [TREASURER]),
      m(3, 'Cuong'),
      m(4, 'Dung'),
      m(5, 'Em'),
      m(6, 'Old', [], { status: 'alumni' }),
    ],
    roles,
    genNames: ['Gen 1'],
    standings,
    ...over,
  };
}

const admin = { memberId: '1', permissions: [...PERMISSION_NAMES] };

const plan = (over: Partial<HandoverPlan> = {}): HandoverPlan => ({
  gen: { name: 'Gen 2', term: '2026-2027', startedAt: '2026-10-01' },
  newMembers: [],
  leaving: [],
  roles: [],
  sendInvites: false,
  welcome: '',
  ...over,
});

const codes = (issues: Array<{ code: string }>) => issues.map((i) => i.code);

describe('evaluateHandover — a normal gen change', () => {
  const r = evaluateHandover(
    plan({
      newMembers: [{ fullName: 'Giang', email: 'Giang@HBAC.test' }, { fullName: 'Hoa', email: 'hoa@hbac.test' }],
      leaving: [{ memberId: '2', reason: 'Tốt nghiệp' }, { memberId: '4', reason: '' }],
      roles: [{ email: 'giang@hbac.test', roleIds: [TREASURER] }],
    }),
    snapshot(),
    admin,
  );

  it('has no errors', () => {
    expect(r.errors).toEqual([]);
  });

  it('normalises new members and counts who stays', () => {
    expect(r.clean.newMembers[0]).toEqual({ fullName: 'Giang', email: 'giang@hbac.test' });
    expect(r.summary).toEqual({ newMembers: 2, staying: 3, leaving: 2, roleChanges: 2 });
  });

  it('takes roles from leavers and gives the treasurer role to the newcomer', () => {
    expect(r.clean.roleChanges).toContainEqual({ memberId: '2', email: null, before: [TREASURER], after: [] });
    expect(r.clean.roleChanges).toContainEqual({ memberId: null, email: 'giang@hbac.test', before: [], after: [TREASURER] });
  });

  it('carries the staying admin role into the new gen', () => {
    expect(r.clean.keeping).toEqual([{ memberId: '1', roleIds: [ADMIN] }]);
  });

  it('warns about a leaver who still owes money, without blocking', () => {
    expect(codes(r.warnings)).toContain('LEAVER_OWES');
    expect(r.warnings.find((w) => w.code === 'LEAVER_OWES')!.message).toContain('150.000 đ');
  });
});

describe('evaluateHandover — refusals', () => {
  it.each([
    ['empty gen name', plan({ gen: { name: ' ', term: '', startedAt: '2026-10-01' } }), 'GEN_NAME_REQUIRED'],
    ['gen name taken (any case)', plan({ gen: { name: 'gen 1', term: '', startedAt: '2026-10-01' } }), 'GEN_NAME_TAKEN'],
    ['impossible date', plan({ gen: { name: 'Gen 2', term: '', startedAt: '2026-02-30' } }), 'GEN_DATE_INVALID'],
    ['bad email', plan({ newMembers: [{ fullName: 'X', email: 'not-an-email' }] }), 'NEW_EMAIL_INVALID'],
    ['same email twice', plan({ newMembers: [{ fullName: 'X', email: 'x@a.vn' }, { fullName: 'Y', email: 'X@a.vn' }] }), 'NEW_EMAIL_DUPLICATE'],
    ['email of an existing member', plan({ newMembers: [{ fullName: 'X', email: 'cuong@hbac.test' }] }), 'NEW_EMAIL_EXISTS'],
    ['email of an alumnus', plan({ newMembers: [{ fullName: 'X', email: 'old@hbac.test' }] }), 'NEW_EMAIL_EXISTS'],
    ['a leaver who is already alumni', plan({ leaving: [{ memberId: '6', reason: '' }] }), 'LEAVER_ALREADY_ALUMNI'],
    ['an unknown leaver', plan({ leaving: [{ memberId: '99', reason: '' }] }), 'LEAVER_UNKNOWN'],
    ['a role for someone leaving', plan({ leaving: [{ memberId: '3', reason: '' }], roles: [{ memberId: '3', roleIds: [COMMS] }] }), 'ROLE_FOR_ALUMNI'],
    ['a role for an alumnus', plan({ roles: [{ memberId: '6', roleIds: [COMMS] }] }), 'ROLE_FOR_ALUMNI'],
    ['an unknown role', plan({ roles: [{ memberId: '3', roleIds: [42] }] }), 'ROLE_UNKNOWN'],
    ['a role for an email not being added', plan({ roles: [{ email: 'ghost@a.vn', roleIds: [COMMS] }] }), 'ROLE_TARGET_UNKNOWN'],
  ])('%s', (_name, p, code) => {
    expect(codes(evaluateHandover(p, snapshot(), admin).errors)).toContain(code);
  });

  it('refuses to leave nobody who can sign in holding the admin role', () => {
    const r = evaluateHandover(plan({ leaving: [{ memberId: '1', reason: '' }] }), snapshot(), admin);
    expect(codes(r.errors)).toContain('NO_ADMIN_LEFT');
    expect(codes(r.warnings)).toContain('SELF_LEAVING');
  });

  it('does not count a brand-new member as the remaining admin (no password yet)', () => {
    const r = evaluateHandover(
      plan({
        newMembers: [{ fullName: 'Giang', email: 'giang@hbac.test' }],
        leaving: [{ memberId: '1', reason: '' }],
        roles: [{ email: 'giang@hbac.test', roleIds: [ADMIN] }],
      }),
      snapshot(),
      admin,
    );
    expect(codes(r.errors)).toContain('NO_ADMIN_LEFT');
  });

  it('accepts handing the admin role to a staying member while the old admin leaves', () => {
    const r = evaluateHandover(
      plan({ leaving: [{ memberId: '1', reason: '' }], roles: [{ memberId: '3', roleIds: [ADMIN] }] }),
      snapshot(),
      admin,
    );
    expect(codes(r.errors)).not.toContain('NO_ADMIN_LEFT');
  });

  it('refuses a locked-out account as the remaining admin', () => {
    const snap = snapshot();
    snap.members[2] = { ...snap.members[2]!, active: false };
    const r = evaluateHandover(plan({ leaving: [{ memberId: '1', reason: '' }], roles: [{ memberId: '3', roleIds: [ADMIN] }] }), snap, admin);
    expect(codes(r.errors)).toContain('NO_ADMIN_LEFT');
  });

  it('refuses an admin who never set a password as the remaining admin (Plan BU)', () => {
    const snap = snapshot();
    snap.members[2] = { ...snap.members[2]!, hasPassword: false };
    const r = evaluateHandover(plan({ leaving: [{ memberId: '1', reason: '' }], roles: [{ memberId: '3', roleIds: [ADMIN] }] }), snap, admin);
    expect(codes(r.errors)).toContain('NO_ADMIN_LEFT');
  });

  it('applies the escalation guard to every role granted or taken', () => {
    const hr = { memberId: '2', permissions: ['generations.manage', 'members.manage'] as const };
    const r = evaluateHandover(plan({ roles: [{ memberId: '3', roleIds: [TREASURER] }] }), snapshot(), { ...hr, permissions: [...hr.permissions] });
    expect(codes(r.errors)).toContain('ROLE_ESCALATION');
    // Taking a role away is guarded just as firmly as giving it.
    const r2 = evaluateHandover(plan({ leaving: [{ memberId: '2', reason: '' }] }), snapshot(), { memberId: '3', permissions: ['generations.manage'] });
    expect(codes(r2.errors)).toContain('ROLE_ESCALATION');
  });

  it('warns when a role that had holders would have none', () => {
    const r = evaluateHandover(plan({ leaving: [{ memberId: '2', reason: '' }] }), snapshot(), admin);
    expect(r.warnings.map((w) => w.message).join()).toContain('Thủ quỹ');
  });
});

describe('checkLeave', () => {
  const snap = snapshot();
  it('lets an ordinary member leave', () => {
    expect(checkLeave(snap.members[3]!, snap, admin)).toBeNull();
  });
  it('refuses the last admin even when the other holder never set a password (Plan BU)', () => {
    const s = snapshot();
    const other = { ...s.members[1]!, roleIds: [...s.members[1]!.roleIds, ADMIN], hasPassword: false };
    s.members[1] = other;
    expect(checkLeave(s.members[0]!, s, admin)).toContain('cuối cùng');
    s.members[1] = { ...other, hasPassword: true };
    expect(checkLeave(s.members[0]!, s, admin)).toBeNull();
  });
  it('refuses the last admin, an alumnus, and a role the actor cannot revoke', () => {
    expect(checkLeave(snap.members[0]!, snap, admin)).toContain('cuối cùng');
    expect(checkLeave(snap.members[5]!, snap, admin)).toContain('đã là cựu');
    expect(checkLeave(snap.members[1]!, snap, { memberId: '9', permissions: ['members.manage'] })).toContain('không đủ quyền');
  });
});

describe('ineligibleForNewBill', () => {
  it('keeps alumni and locked accounts off new bills', () => {
    expect(
      ineligibleForNewBill([
        { full_name: 'A', status: 'active', active: 1 },
        { full_name: 'B', status: 'alumni', active: 1 },
        { full_name: 'C', status: 'active', active: 0 },
      ]),
    ).toEqual(['B', 'C']);
  });
});

describe('parseMemberList — pasting a list of new members', () => {
  it('reads "Name, email", "Name <email>" and spreadsheet tabs, and reports the rest', () => {
    const r = parseMemberList('Nguyễn Văn A, a@hust.edu.vn\nTrần B <B@Gmail.com>\nLê\tC\tc@x.vn\n\nkhông có email\n@@@, x');
    expect(r.members).toEqual([
      { fullName: 'Nguyễn Văn A', email: 'a@hust.edu.vn' },
      { fullName: 'Trần B', email: 'b@gmail.com' },
      { fullName: 'Lê C', email: 'c@x.vn' },
    ]);
    expect(r.invalid).toEqual(['không có email', '@@@, x']);
  });
});
