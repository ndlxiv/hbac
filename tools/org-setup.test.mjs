import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROLES, desiredState, fold, matchMembers, parseOrgChart, problems } from './org-setup.mjs';

const CSV = `ban,name,position,email,email_edu
Chủ nhiệm,Nguyễn Văn A,Chủ nhiệm,a@gmail.com,
,Trần Thị B,Phó chủ nhiệm,,b@sis.hust.edu.vn
Đối ngoại-Sự kiện,Lê Văn C,Trưởng ban,c@gmail.com,
,Phạm Thị D,Phó ban,,
,Hoàng Văn E,Thành viên,e@gmail.com,
Truyền thông,Đỗ Thị F,Phó ban,f@gmail.com,
`;
const members = [
  { id: 1, full_name: 'Nguyễn Văn A', email: 'A@gmail.com', status: 'active', active: 1 },
  { id: 2, full_name: 'Tran Thi B', email: 'b@sis.hust.edu.vn', status: 'active', active: 1 },
  { id: 3, full_name: 'Lê Văn C', email: 'other@gmail.com', status: 'active', active: 1 },
  { id: 4, full_name: 'Phạm  Thị D', email: 'd@gmail.com', status: 'active', active: 1 },
  { id: 6, full_name: 'Đỗ Thị F', email: 'f@gmail.com', status: 'active', active: 1 },
];
const cfg = { admins: ['Nguyễn Văn A'], treasurers: ['Trần Thị B'] };
const holders = (name) => desiredState(matchMembers(parseOrgChart(CSV), members).matched, cfg).holders.get(name);

test('a blank Ban cell is the Ban above, and the chart names Ban as the app does', () => {
  const rows = parseOrgChart(CSV);
  assert.deepEqual(rows.map((r) => r.ban), ['Chủ nhiệm', 'Chủ nhiệm', 'Đối ngoại & Sự kiện', 'Đối ngoại & Sự kiện', 'Đối ngoại & Sự kiện', 'Truyền thông']);
});

test('accounts are found by email (any case), then by a name only one account has', () => {
  const { matched, unmatched } = matchMembers(parseOrgChart(CSV), members);
  assert.deepEqual(matched.map((x) => [x.row.name, x.member.id, x.how]), [
    ['Nguyễn Văn A', 1, 'email'],
    ['Trần Thị B', 2, 'email'],
    ['Lê Văn C', 3, 'tên'],
    ['Phạm Thị D', 4, 'tên'],
    ['Đỗ Thị F', 6, 'email'],
  ]);
  assert.deepEqual(unmatched.map((u) => u.row.name), ['Hoàng Văn E']);
  assert.equal(fold('Đỗ  Thị F '), 'do thi f');
});

test('a name two accounts share is never guessed', () => {
  const twins = [...members, { id: 9, full_name: 'Lê Văn C', email: 'x@gmail.com', status: 'active', active: 1 }];
  const { unmatched } = matchMembers(parseOrgChart(CSV), twins);
  assert.ok(unmatched.some((u) => u.row.name === 'Lê Văn C' && u.reason.includes('trùng tên')));
});

test('holders follow positions, Ban and the people the club named', () => {
  assert.deepEqual(holders('Quản trị viên'), [1]);
  assert.deepEqual(holders('Ban Chủ nhiệm'), [1, 2]);
  assert.deepEqual(holders('Thủ quỹ'), [2]);
  assert.deepEqual(holders('Trưởng ban'), [3]);
  assert.deepEqual(holders('Phó ban'), [4, 6]);
  assert.deepEqual(holders('Phụ trách sự kiện'), [3, 4]);
  assert.deepEqual(holders('Phụ trách tài liệu'), []);
  // Handed out by hand to a few people (Plan DG): the chart decides nothing about them.
  assert.equal(holders('Đăng bài'), undefined);
  assert.equal(holders('Gửi mail'), undefined);
});

test('every permission given is in the catalogue and grantable', async () => {
  const { PERMISSIONS } = await import('../shared/contract/dist/permissions.js');
  const { matched } = matchMembers(parseOrgChart(CSV), members);
  assert.deepEqual(problems(cfg, matched, PERMISSIONS), []);
  for (const role of ROLES.filter((r) => !r.system)) assert.ok(!role.permissions.includes('settings.manage'), role.name);
});

test('every permission outside the core is in one role only (Plan DG)', () => {
  const core = new Set(['Quản trị viên', 'Ban Chủ nhiệm', 'Thủ quỹ']);
  const seen = new Map();
  for (const role of ROLES.filter((r) => !core.has(r.name) && !r.system)) {
    for (const p of role.permissions) {
      // Trưởng ban and Phó ban share what any lead of a Ban does.
      if (role.name === 'Phó ban' || role.name === 'Trưởng ban') continue;
      assert.ok(!seen.has(p), `${p} in ${seen.get(p)} and ${role.name}`);
      seen.set(p, role.name);
    }
  }
  const ban = ROLES.find((r) => r.name === 'Ban Chủ nhiệm');
  assert.ok(!ban.permissions.includes('reports.team'));
  assert.ok(ROLES.find((r) => r.name === 'Thủ quỹ').permissions.includes('bills.viewAll'));
});

test('refuses a permission not in the catalogue, a named person not found, and no administrator left', () => {
  const { matched } = matchMembers(parseOrgChart(CSV), members);
  const out = problems({ admins: ['Không Có'], treasurers: [] }, matched, { 'bills.approve': {} });
  assert.ok(out.some((p) => p.includes('"members.manage" không có')));
  assert.ok(out.some((p) => p.includes('"Không Có"')));
  assert.ok(out.some((p) => p.includes('không còn Quản trị viên')));
  const locked = matched.map((x) => (x.member.id === 1 ? { ...x, member: { ...x.member, active: 0 } } : x));
  assert.ok(problems(cfg, locked, {}).some((p) => p.includes('không còn Quản trị viên')));
});
