#!/usr/bin/env node
/**
 * The club's standard roles and Ban, from its org chart (Plan AS):
 *
 *   node tools/org-setup.mjs staging                 shows what would change, writes nothing
 *   node tools/org-setup.mjs staging --apply         writes it
 *   node tools/org-setup.mjs production --apply --yes-production
 *
 * The org chart is a CSV kept out of git (assets/org/hbac-org-2026.csv by
 * default, or --csv <path>) with the columns ban,name,position,email,email_edu:
 * names, positions and the addresses to find each person's account by,
 * nothing else of the survey it came from.
 *
 * It sets, for the roles below only: their permissions (checked against the
 * catalogue the app uses), who holds them (from each person's position), and
 * each person's current Ban. Roles it does not define are reported, never
 * touched. People are matched to accounts by email, then by full name; anyone
 * not matched is listed, never guessed. The administrator role is filled before
 * it is emptied of others, so the club is never left without one. Every grant
 * and revocation goes into role_history, and one line into the system log.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// --- The standard: roles and who holds them ---------------------------------

/** Every grantable permission but the system's own configuration: what the club's leadership runs. */
const LEADERSHIP = [
  'members.manage', 'generations.manage', 'teams.manage', 'roles.manage',
  // reports.view reads the whole club, so reports.team adds nothing here (Plan DG).
  'bills.approve', 'fund.pay', 'reports.view',
  'posts.manage', 'events.manage', 'projects.create', 'tasks.manage', 'docs.manage',
  'mail.campaigns', 'notifications.send',
];

const isLead = (p) => p === 'Trưởng ban' || p === 'Phó ban';

/**
 * Each role: its permissions and the rule picking its holders from a row of the
 * org chart. `system` is the built-in administrator role (every permission,
 * computed by the app): only its holders are set here. A role with no `holds`
 * is handed out by hand for a while and taken back: its permissions are set,
 * its holders never touched.
 */
export const ROLES = [
  {
    name: 'Quản trị viên',
    system: true,
    description: 'Toàn quyền, kể cả cấu hình hệ thống và nhật ký. Giữ ở 1–2 người.',
    holds: (r, cfg) => cfg.admins.includes(r.name),
  },
  {
    name: 'Ban Chủ nhiệm',
    description: 'Điều hành CLB: thành viên, khoá, Ban, vai trò, duyệt bill, thống kê, nội dung, sự kiện, dự án, tài liệu, thông báo. Không gồm cấu hình hệ thống.',
    permissions: LEADERSHIP,
    holds: (r) => r.position === 'Chủ nhiệm' || r.position === 'Phó chủ nhiệm',
  },
  {
    name: 'Thủ quỹ',
    description: 'Người cầm quỹ CLB: duyệt bill, chi hoàn ứng từ quỹ (kèm ảnh giao dịch), xem mọi khoản và thống kê quỹ.',
    permissions: ['bills.approve', 'fund.pay', 'reports.view', 'bills.viewAll'],
    holds: (r, cfg) => cfg.treasurers.includes(r.name),
  },
  {
    name: 'Trưởng ban',
    description: 'Lãnh đạo một Ban: duyệt bill, thống kê của Ban mình, tạo dự án (quản lý dự án mình tạo), gửi thông báo.',
    // Creating projects, not managing everyone's (tasks.manage stays with Ban Chủ nhiệm, Plan AS).
    // Plan AR (27/10/2026): bills made by members are approved by the core team, Trưởng ban included; not Phó ban.
    // Approving only: paying the fund back (fund.pay) stays with Ban Chủ nhiệm and Thủ quỹ.
    permissions: ['bills.approve', 'reports.team', 'projects.create', 'notifications.send'],
    holds: (r) => r.position === 'Trưởng ban',
  },
  {
    name: 'Phó ban',
    description: 'Phó một Ban: thống kê của Ban mình, tạo dự án (quản lý dự án mình tạo).',
    permissions: ['reports.team', 'projects.create'],
    holds: (r) => r.position === 'Phó ban',
  },
  // Plan DG (29/11/2026): every permission in one role. Roles of a job are given to people, not to a whole Ban.
  {
    name: 'Đăng bài',
    description: 'Viết, sửa, đăng và gỡ bài trên trang tin. Gán cho vài người cụ thể.',
    permissions: ['posts.manage'],
  },
  {
    name: 'Phụ trách sự kiện',
    description: 'Sự kiện, buổi đào tạo, điểm danh QR.',
    permissions: ['events.manage'],
    holds: (r) => (r.ban === 'Đối ngoại & Sự kiện' || r.ban === 'Chuyên môn') && isLead(r.position),
  },
  {
    name: 'Phụ trách tài liệu',
    description: 'Tài liệu: quy trình, hướng dẫn, biểu mẫu, quy định.',
    permissions: ['docs.manage'],
    holds: (r) => r.ban === 'Chuyên môn' && isLead(r.position),
  },
  {
    name: 'Gửi mail',
    description: 'Gửi mail theo danh sách. Cấp tạm cho một thành viên khi cần, xong việc thì thu hồi.',
    permissions: ['mail.campaigns'],
  },
];

/** People named by the club (01/10/2026), not derivable from a position. */
export const NAMED = {
  admins: ['Nguyễn Đức Lâm', 'Nguyễn Văn Lê Đạt'],
  treasurers: ['Trần Thị Minh Thư'],
};

/** The org chart's Ban names, as the app's Ban are named. */
const BAN_ALIASES = { 'Đối ngoại-Sự kiện': 'Đối ngoại & Sự kiện', 'Đối ngoại - Sự kiện': 'Đối ngoại & Sự kiện' };

// --- Pure parts (tested) -------------------------------------------------------

/** Lower case, no accents, single spaces: how two spellings of one name are compared. */
export function fold(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** The org chart's rows: a blank Ban cell means "the Ban above", as in the survey sheet. */
export function parseOrgChart(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const head = lines.shift()?.split(',').map((h) => h.trim()) ?? [];
  const at = (k) => head.indexOf(k);
  for (const k of ['ban', 'name', 'position']) if (at(k) < 0) throw new Error(`Thiếu cột "${k}" trong file.`);
  let ban = '';
  return lines.map((l) => {
    const c = l.split(',').map((x) => x.trim());
    ban = c[at('ban')] || ban;
    return {
      ban: BAN_ALIASES[ban] ?? ban,
      name: c[at('name')],
      position: c[at('position')],
      emails: [c[at('email')], c[at('email_edu')]].filter(Boolean).map((e) => e.toLowerCase()),
    };
  });
}

/** Each row's account: by email first, then by a full name only one account has. */
export function matchMembers(rows, members) {
  const byEmail = new Map(members.map((m) => [String(m.email ?? '').toLowerCase(), m]));
  const byName = new Map();
  for (const m of members) byName.set(fold(m.full_name), [...(byName.get(fold(m.full_name)) ?? []), m]);
  const matched = [];
  const unmatched = [];
  for (const r of rows) {
    const m = r.emails.map((e) => byEmail.get(e)).find(Boolean) ?? (byName.get(fold(r.name))?.length === 1 ? byName.get(fold(r.name))[0] : null);
    if (m) matched.push({ row: r, member: m, how: r.emails.some((e) => byEmail.get(e)) ? 'email' : 'tên' });
    else unmatched.push({ row: r, reason: (byName.get(fold(r.name))?.length ?? 0) > 1 ? 'trùng tên, không có email khớp' : 'không có tài khoản' });
  }
  return { matched, unmatched };
}

/** What the database should hold: holders per role and a Ban per member. */
export function desiredState(matched, cfg = NAMED) {
  const holders = new Map(ROLES.filter((role) => role.holds).map((role) => [role.name, matched.filter((x) => role.holds(x.row, cfg)).map((x) => x.member.id)]));
  const ban = new Map(matched.map((x) => [x.member.id, x.row.ban]));
  return { holders, ban };
}

/** Refusals before anything is written. */
export function problems(cfg, matched, permissions) {
  const out = [];
  for (const role of ROLES) {
    for (const p of role.permissions ?? []) {
      if (!(p in permissions)) out.push(`Vai trò "${role.name}": quyền "${p}" không có trong danh mục.`);
      else if (permissions[p].adminOnly) out.push(`Vai trò "${role.name}": quyền "${p}" chỉ dành cho Quản trị viên.`);
    }
  }
  const names = new Set(matched.map((x) => x.row.name));
  for (const n of [...cfg.admins, ...cfg.treasurers]) if (!names.has(n)) out.push(`Không tìm thấy tài khoản của "${n}".`);
  if (!matched.some((x) => cfg.admins.includes(x.row.name) && x.member.status === 'active' && x.member.active === 1)) {
    out.push('Sau khi áp dụng không còn Quản trị viên nào đang hoạt động.');
  }
  return out;
}

// --- Against a database ----------------------------------------------------------

const TARGETS = {
  local: { db: 'hbac', flags: ['--local'] },
  staging: { db: 'hbac-staging', flags: ['--remote', '--env', 'staging'] },
  production: { db: 'hbac', flags: ['--remote'] },
};
const q = (v) => `'${String(v).replace(/'/g, "''")}'`;

async function main() {
  const args = process.argv.slice(2);
  const name = args[0];
  const target = TARGETS[name];
  if (!target) throw new Error('Cách dùng: node tools/org-setup.mjs local|staging|production [--apply] [--csv <file>]');
  const apply = args.includes('--apply');
  if (name === 'production' && apply && !args.includes('--yes-production')) throw new Error('Từ chối: ghi lên production cần thêm --yes-production (chỉ khi anh đã duyệt).');
  const csv = args.includes('--csv') ? args[args.indexOf('--csv') + 1] : fileURLToPath(new URL('../assets/org/hbac-org-2026.csv', import.meta.url));

  const API = fileURLToPath(new URL('../api/', import.meta.url));
  const wrangler = (a) => execFileSync('npx', ['wrangler', ...a], { cwd: API, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 << 20 }).toString();
  const sql = (command) => JSON.parse(wrangler(['d1', 'execute', target.db, ...target.flags, '--json', '--command', command]))[0].results;
  const { PERMISSIONS } = await import(pathToFileURL(fileURLToPath(new URL('../shared/contract/dist/permissions.js', import.meta.url))).href);

  const rows = parseOrgChart(readFileSync(csv, 'utf8'));
  const members = sql('SELECT id, full_name, email, status, active FROM members');
  const roles = sql('SELECT id, name, is_system FROM roles');
  const teams = sql('SELECT id, name FROM teams WHERE archived_at IS NULL');
  const current = sql('SELECT member_id, role_id FROM member_roles');
  const inTeam = new Map(sql('SELECT member_id, team_id FROM team_members WHERE left_at IS NULL').map((r) => [r.member_id, r.team_id]));
  const gen = sql("SELECT id FROM generations WHERE status = 'current'")[0]?.id ?? null;

  const { matched, unmatched } = matchMembers(rows, members);
  const bad = problems(NAMED, matched, PERMISSIONS);
  for (const r of rows) if (!teams.some((t) => fold(t.name) === fold(r.ban))) bad.push(`Ban "${r.ban}" không có trong hệ thống.`);
  const { holders, ban } = desiredState(matched);
  const nameOf = new Map(members.map((m) => [m.id, m.full_name]));
  // The administrator role is found by its flag, whatever it is called.
  const roleId = new Map(roles.map((r) => [r.is_system ? ROLES.find((x) => x.system).name : r.name, r.id]));
  const teamId = new Map(teams.map((t) => [fold(t.name), t.id]));

  // --- What would change ---
  console.log(`\n${name}: ${rows.length} người trong file, khớp ${matched.length} (email ${matched.filter((x) => x.how === 'email').length}, tên ${matched.filter((x) => x.how === 'tên').length}), không khớp ${unmatched.length}.`);
  for (const u of unmatched) console.log(`  ✗ ${u.row.name} (${u.row.ban}, ${u.row.position}): ${u.reason}`);
  const outside = members.filter((m) => m.status === 'active' && m.active === 1 && !matched.some((x) => x.member.id === m.id));
  if (outside.length) console.log(`  Tài khoản đang hoạt động không có trong file (giữ nguyên Ban, vai trò ngoài danh sách dưới đây sẽ bị gỡ nếu đang giữ): ${outside.map((m) => m.full_name).join(', ')}`);

  const changes = [];
  for (const role of ROLES) {
    const id = roleId.get(role.name);
    const had = new Set(current.filter((c) => c.role_id === id).map((c) => c.member_id));
    const want = role.holds ? new Set(holders.get(role.name)) : had;
    const add = [...want].filter((m) => !had.has(m));
    const drop = [...had].filter((m) => !want.has(m));
    changes.push({ role, id, want, add, drop });
    console.log(`\n• ${role.name}${id ? '' : ' (tạo mới)'}${role.system ? ' [hệ thống]' : `: ${role.permissions.join(', ')}`}`);
    console.log(`  giữ (${want.size}${role.holds ? '' : ', cấp tay, không đổi'}): ${[...want].map((m) => nameOf.get(m)).join(', ') || '—'}`);
    if (add.length) console.log(`  + cấp: ${add.map((m) => nameOf.get(m)).join(', ')}`);
    if (drop.length) console.log(`  − thu hồi: ${drop.map((m) => nameOf.get(m)).join(', ')}`);
  }
  const others = roles.filter((r) => !r.is_system && !ROLES.some((x) => x.name === r.name));
  if (others.length) console.log(`\nVai trò ngoài chuẩn, giữ nguyên (anh quyết định xoá hay không): ${others.map((r) => `${r.name} (${current.filter((c) => c.role_id === r.id).length} người)`).join(', ')}`);

  const moves = [...ban.entries()].filter(([m, b]) => inTeam.get(m) !== teamId.get(fold(b)));
  console.log(`\nBan: ${moves.length} người được xếp hoặc chuyển Ban.`);
  for (const t of teams) console.log(`  ${t.name}: ${[...ban.values()].filter((b) => fold(b) === fold(t.name)).length} người`);

  if (bad.length) {
    console.log('\nKHÔNG ÁP DỤNG, cần sửa trước:');
    for (const b of bad) console.log(`  ! ${b}`);
    process.exitCode = 1;
    return;
  }
  if (!apply) {
    console.log('\n(Chưa ghi gì. Thêm --apply để áp dụng.)');
    return;
  }

  // --- Write: roles, then grants (before revocations), then Ban, in one file ---
  const s = [];
  for (const { role } of changes) {
    if (role.system) continue;
    s.push(`INSERT INTO roles (name, description, is_system) VALUES (${q(role.name)}, ${q(role.description)}, 0) ON CONFLICT(name) DO UPDATE SET description = excluded.description;`);
    s.push(`DELETE FROM role_permissions WHERE role_id = (SELECT id FROM roles WHERE name = ${q(role.name)});`);
    for (const p of role.permissions) s.push(`INSERT INTO role_permissions (role_id, permission) SELECT id, ${q(p)} FROM roles WHERE name = ${q(role.name)};`);
  }
  const rid = (role) => (role.system ? '(SELECT id FROM roles WHERE is_system = 1)' : `(SELECT id FROM roles WHERE name = ${q(role.name)})`);
  for (const { role, add } of changes) {
    for (const m of add) {
      s.push(`INSERT OR IGNORE INTO member_roles (member_id, role_id) VALUES (${m}, ${rid(role)});`);
      s.push(`INSERT INTO role_history (member_id, role_id, role_name, gen_id, action) VALUES (${m}, ${rid(role)}, ${q(role.name)}, ${gen ?? 'NULL'}, 'grant');`);
    }
  }
  for (const { role, drop } of changes) {
    for (const m of drop) {
      s.push(`DELETE FROM member_roles WHERE member_id = ${m} AND role_id = ${rid(role)};`);
      s.push(`INSERT INTO role_history (member_id, role_id, role_name, gen_id, action) VALUES (${m}, ${rid(role)}, ${q(role.name)}, ${gen ?? 'NULL'}, 'revoke');`);
    }
  }
  for (const [m, b] of moves) {
    const t = teamId.get(fold(b));
    s.push(`UPDATE team_members SET left_at = datetime('now', '+7 hours') WHERE member_id = ${m} AND left_at IS NULL;`);
    s.push(`INSERT INTO team_members (team_id, member_id) VALUES (${t}, ${m});`);
  }
  const grants = changes.reduce((n, c) => n + c.add.length, 0);
  const revokes = changes.reduce((n, c) => n + c.drop.length, 0);
  s.push(`INSERT INTO system_log (level, action, details, actor) VALUES ('WARN', 'ORG_SETUP', ${q(`Vai trò chuẩn (${ROLES.length}): cấp ${grants}, thu hồi ${revokes}; Ban: ${moves.length} người`)}, 'tools/org-setup');`);

  const dir = mkdtempSync(join(tmpdir(), 'hbac-org-'));
  try {
    const file = join(dir, 'org.sql');
    writeFileSync(file, s.join('\n'));
    wrangler(['d1', 'execute', target.db, ...target.flags, '--file', file]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  // --- Read back ---
  const after = sql(`SELECT r.name, COUNT(mr.member_id) AS n FROM roles r LEFT JOIN member_roles mr ON mr.role_id = r.id GROUP BY r.id ORDER BY r.id`);
  const admins = sql(`SELECT COUNT(*) AS n FROM member_roles mr JOIN roles r ON r.id = mr.role_id JOIN members m ON m.id = mr.member_id WHERE r.is_system = 1 AND m.status = 'active' AND m.active = 1`)[0].n;
  const placed = sql('SELECT COUNT(*) AS n FROM team_members WHERE left_at IS NULL')[0].n;
  console.log(`\nĐã áp dụng: cấp ${grants}, thu hồi ${revokes}, xếp Ban ${moves.length}.`);
  console.log(`Đọc lại: ${after.map((r) => `${r.name} ${r.n}`).join(' · ')} · Quản trị viên đang hoạt động ${admins} · đang ở Ban ${placed}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
