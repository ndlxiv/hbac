import type {
  Generation, HandoverContext, HandoverPlan, HandoverPreview, HandoverResult, Me, MemberProfile, MemberStanding,
  Ok, RoleHandoverNotes, RoleHistoryEntry,
} from '@hbac/contract';
import { vnIso } from '@hbac/contract';
import { currentGeneration, listGenerations, standingOf, standings } from '../db/generations';
import { logEvent } from '../db/log';
import { releaseMemberStatements } from '../db/tasks';
import { leaveTeamStatements } from '../db/teams';
import { listRoleSummaries } from '../db/roles';
import type { Env } from '../env';
import { kickFromTasks } from '../live/task-push';
import { badRequest, forbidden, notFound } from '../lib/errors';
import { deliver } from './inbox';
import { checkLeave, evaluateHandover, type HandoverSnapshot, type SnapshotMember } from './membership';
import { can } from './rbac';
import { seesEmails } from './members';

/**
 * Generations and the membership lifecycle: the D1 half. Every decision is
 * made by domain/membership.ts from a snapshot; this file loads the snapshot
 * and writes the outcome.
 */

const CURRENT = "(SELECT id FROM generations WHERE status = 'current')";
/** 3 parameters per new member: 33 rows keeps a statement under D1's 100-parameter limit. */
const MEMBERS_PER_INSERT = 33;

const toDay = (s: string) => vnIso(s);

async function loadSnapshot(env: Env): Promise<HandoverSnapshot & { current: Generation; generations: Generation[] }> {
  const [generations, roles, money, rows, holders, notes] = await Promise.all([
    listGenerations(env.DB),
    listRoleSummaries(env.DB),
    standings(env.DB),
    env.DB.prepare('SELECT id, full_name, email, status, active FROM members ORDER BY id').all<{
      id: number;
      full_name: string;
      email: string;
      status: 'active' | 'alumni';
      active: number;
    }>(),
    env.DB.prepare('SELECT member_id, role_id FROM member_roles').all<{ member_id: number; role_id: number }>(),
    env.DB
      .prepare(`SELECT role_id FROM handover_notes WHERE gen_id = ${CURRENT} AND trim(content) != ''`)
      .all<{ role_id: number }>(),
  ]);
  const current = generations.find((g) => g.status === 'current');
  if (!current) throw new Error('no current generation: migration 0010 not applied?');

  const rolesOf = new Map<number, number[]>();
  for (const h of holders.results) rolesOf.set(h.member_id, [...(rolesOf.get(h.member_id) ?? []), h.role_id]);

  const members: SnapshotMember[] = rows.results.map((r) => ({
    id: String(r.id),
    fullName: r.full_name,
    email: r.email,
    status: r.status,
    active: r.active === 1,
    roleIds: rolesOf.get(r.id) ?? [],
  }));
  return {
    members,
    roles,
    genNames: generations.map((g) => g.name),
    standings: money,
    rolesWithNote: new Set(notes.results.map((n) => n.role_id)),
    current,
    generations,
  };
}

const actorOf = (me: Me) => ({ memberId: me.memberId, permissions: me.permissions });

// --- Generations -------------------------------------------------------------

export function listAllGenerations(env: Env): Promise<Generation[]> {
  return listGenerations(env.DB);
}

export async function updateGeneration(env: Env, me: Me, genId: number, data: unknown): Promise<Generation> {
  const input = (data ?? {}) as { name?: unknown; term?: unknown };
  const name = String(input.name ?? '').trim().replace(/\s+/g, ' ');
  const term = String(input.term ?? '').trim();
  if (!name) throw badRequest('Tên gen không được để trống.');
  if (name.length > 40) throw badRequest('Tên gen tối đa 40 ký tự.');
  if (term.length > 40) throw badRequest('Nhiệm kỳ tối đa 40 ký tự.');
  try {
    const res = await env.DB.prepare('UPDATE generations SET name = ?, term = ? WHERE id = ?').bind(name, term, genId).run();
    if (res.meta.changes === 0) throw notFound('Không tìm thấy gen.');
  } catch (e) {
    if (String(e).includes('UNIQUE')) throw badRequest(`Đã có gen tên "${name}".`);
    throw e;
  }
  await logEvent(env.DB, 'INFO', 'UPDATE_GENERATION', `#${genId} → ${name} ${term}`, me.fullName);
  return (await listGenerations(env.DB)).find((g) => g.id === genId)!;
}

// --- Handover ----------------------------------------------------------------

export async function getHandoverContext(env: Env): Promise<HandoverContext> {
  const snap = await loadSnapshot(env);
  const genOf = new Map(
    (await env.DB.prepare('SELECT m.id, g.name FROM members m LEFT JOIN generations g ON g.id = m.gen_id').all<{ id: number; name: string | null }>())
      .results.map((r) => [String(r.id), r.name]),
  );
  return {
    current: snap.current,
    generations: snap.generations,
    members: snap.members
      .filter((m) => m.status === 'active')
      .map((m) => ({
        memberId: m.id,
        fullName: m.fullName,
        email: m.email,
        genName: genOf.get(m.id) ?? null,
        roleIds: m.roleIds,
        standing: standingOf(snap.standings, m.id),
      })),
  };
}

export async function previewHandover(env: Env, me: Me, plan: HandoverPlan): Promise<HandoverPreview> {
  const { errors, warnings, summary } = evaluateHandover(plan, await loadSnapshot(env), actorOf(me));
  return { errors, warnings, summary };
}

export async function startNewGeneration(env: Env, me: Me, plan: HandoverPlan): Promise<HandoverResult> {
  const snap = await loadSnapshot(env);
  const result = evaluateHandover(plan, snap, actorOf(me));
  if (result.errors.length > 0) throw badRequest(result.errors[0]!.message);

  const { clean } = result;
  const db = env.DB;
  const actorId = Number(me.memberId);
  const oldGenId = snap.current.id;
  const leavingIds = new Set(clean.leaving.map((l) => l.memberId));

  const history = (memberSql: string, memberBind: unknown, roleId: number, gen: 'old' | 'new', action: string) =>
    db
      .prepare(
        `INSERT INTO role_history (member_id, role_id, role_name, gen_id, action, by_member_id)
         SELECT ${memberSql}, r.id, r.name, ${gen === 'old' ? '?' : CURRENT}, ?, ? FROM roles r WHERE r.id = ?`,
      )
      .bind(...(gen === 'old' ? [memberBind, oldGenId] : [memberBind]), action, actorId, roleId);

  const stmts: D1PreparedStatement[] = [
    // Archive first: the unique index allows exactly one current gen.
    db.prepare("UPDATE generations SET status = 'archived', ended_at = ? WHERE status = 'current'").bind(clean.gen.startedAt),
    db.prepare("INSERT INTO generations (name, term, started_at, status) VALUES (?, ?, ?, 'current')").bind(
      clean.gen.name,
      clean.gen.term,
      clean.gen.startedAt,
    ),
  ];

  for (let i = 0; i < clean.newMembers.length; i += MEMBERS_PER_INSERT) {
    const chunk = clean.newMembers.slice(i, i + MEMBERS_PER_INSERT);
    stmts.push(
      db
        .prepare(`INSERT INTO members (full_name, email, gen_id) VALUES ${chunk.map(() => `(?, ?, ${CURRENT})`).join(', ')}`)
        .bind(...chunk.flatMap((n) => [n.fullName, n.email])),
    );
  }

  // Leavers: history of every role they give up, then off the roles, then alumni.
  for (const l of clean.leaving) {
    const id = Number(l.memberId);
    stmts.push(
      db
        .prepare(
          `INSERT INTO role_history (member_id, role_id, role_name, gen_id, action, by_member_id)
           SELECT mr.member_id, r.id, r.name, ?, 'revoke', ? FROM member_roles mr JOIN roles r ON r.id = mr.role_id
           WHERE mr.member_id = ?`,
        )
        .bind(oldGenId, actorId, id),
      db.prepare('DELETE FROM member_roles WHERE member_id = ?').bind(id),
      db
        .prepare("UPDATE members SET status = 'alumni', left_at = datetime('now', '+7 hours'), left_reason = ? WHERE id = ?")
        .bind(l.reason, id),
    );
  }

  // Staying members carry their unchanged roles into the new gen.
  for (const k of clean.keeping) {
    for (const rid of k.roleIds) stmts.push(history('?', Number(k.memberId), rid, 'new', 'keep'));
  }

  for (const c of clean.roleChanges) {
    if (c.memberId !== null) {
      if (leavingIds.has(c.memberId)) continue;
      const id = Number(c.memberId);
      for (const rid of c.before.filter((r) => !c.after.includes(r))) {
        stmts.push(history('?', id, rid, 'old', 'revoke'));
        stmts.push(db.prepare('DELETE FROM member_roles WHERE member_id = ? AND role_id = ?').bind(id, rid));
      }
      for (const rid of c.after.filter((r) => !c.before.includes(r))) {
        stmts.push(db.prepare('INSERT INTO member_roles (member_id, role_id) VALUES (?, ?)').bind(id, rid));
        stmts.push(history('?', id, rid, 'new', 'grant'));
      }
    } else {
      // New members are identified by email: their id only exists inside this batch.
      for (const rid of c.after) {
        stmts.push(
          db.prepare('INSERT INTO member_roles (member_id, role_id) SELECT id, ? FROM members WHERE email = ? COLLATE NOCASE').bind(rid, c.email),
        );
        stmts.push(history('(SELECT id FROM members WHERE email = ? COLLATE NOCASE)', c.email, rid, 'new', 'grant'));
      }
    }
  }

  // Leavers also lose their projects and unfinished tasks: access to the work goes with the roles.
  stmts.push(...releaseMemberStatements(db, clean.leaving.map((l) => Number(l.memberId))));
  // And their Ban (Plan AL): the row is closed, the history stays. Advisors (Ban Cố vấn) do not leave.
  stmts.push(...leaveTeamStatements(db, clean.leaving.map((l) => Number(l.memberId)), actorId));

  // All or nothing: a half-applied handover would leave two current gens, or
  // leavers still holding roles.
  await db.batch(stmts);
  // Leavers' open task boards stop hearing changes now (Plan AJ).
  await kickFromTasks(env, clean.leaving.map((l) => Number(l.memberId)));

  const generation = await currentGeneration(db);
  await logEvent(
    db, 'INFO', 'START_GENERATION',
    `${generation.name}: +${clean.newMembers.length} mới, ${clean.leaving.length} rời, ${clean.roleChanges.length} người đổi vai trò`,
    me.fullName,
  );

  await notifyHandover(env, snap, clean, generation);

  let invitesSent = 0;
  let invitesFailed = 0;
  if (clean.sendInvites && clean.newMembers.length > 0) {
    try {
      const { sendInviteEmails } = await import('../mail/send');
      const r = await sendInviteEmails(env, clean.newMembers, generation.name);
      invitesSent = r.sent;
      invitesFailed = r.failed;
    } catch {
      // The gen change has committed; a mail outage must not look like it failed.
      invitesFailed = clean.newMembers.length;
    }
    await logEvent(env.DB, invitesFailed ? 'WARN' : 'INFO', 'INVITES', `${generation.name}: sent=${invitesSent} failed=${invitesFailed}`, me.fullName);
  }

  // Same count as the preview's summary: people whose roles change, leavers included.
  return {
    generation,
    created: clean.newMembers.length,
    leftCount: clean.leaving.length,
    roleChanges: clean.roleChanges.length,
    invitesSent,
    invitesFailed,
  };
}

/** After the batch: welcome, role and leaving notices. Never throws (deliver does not). */
async function notifyHandover(
  env: Env,
  snap: HandoverSnapshot,
  clean: ReturnType<typeof evaluateHandover>['clean'],
  generation: Generation,
): Promise<void> {
  const roleName = new Map(snap.roles.map((r) => [r.id, r.name]));
  const { results } = await env.DB.prepare("SELECT id FROM members WHERE active = 1 AND status = 'active'").all<{ id: number }>();

  await deliver(env, results.map((r) => r.id), {
    kind: 'GEN_STARTED',
    title: `Chào mừng ${generation.name}`,
    body: clean.welcome || `CLB chính thức bước sang ${generation.name}${generation.term ? ` (${generation.term})` : ''}.`,
    link: '/members',
  });

  for (const l of clean.leaving) {
    const s = snap.standings.get(l.memberId);
    const debt = s && s.owes > 0 ? ` Bạn còn ${s.owes.toLocaleString('vi-VN')}đ chưa trả, vẫn đăng nhập được để thanh toán.` : '';
    await deliver(env, [Number(l.memberId)], {
      kind: 'MEMBER_LEFT',
      title: 'Bạn đã trở thành cựu thành viên',
      body: `Cảm ơn bạn đã đồng hành cùng CLB.${debt}`,
      link: '/portal',
    });
  }

  const newIds = new Map(
    (
      await env.DB.prepare(`SELECT id, email FROM members WHERE gen_id = ?`).bind(generation.id).all<{ id: number; email: string }>()
    ).results.map((r) => [r.email.toLowerCase(), r.id]),
  );
  for (const c of clean.roleChanges) {
    const id = c.memberId !== null ? Number(c.memberId) : newIds.get(c.email ?? '');
    if (!id || (c.memberId !== null && clean.leaving.some((l) => l.memberId === c.memberId))) continue;
    const granted = c.after.filter((r) => !c.before.includes(r)).map((r) => roleName.get(r)).filter(Boolean);
    const revoked = c.before.filter((r) => !c.after.includes(r)).map((r) => roleName.get(r)).filter(Boolean);
    if (granted.length) {
      await deliver(env, [id], {
        kind: 'ROLE_GRANTED',
        title: `Bạn nhận vai trò ${granted.join(', ')}`,
        body: `Từ ${generation.name}. Đọc ghi chú bàn giao của người tiền nhiệm trong hồ sơ của bạn.`,
        link: `/members/${id}`,
      });
    }
    if (revoked.length) {
      await deliver(env, [id], {
        kind: 'ROLE_REVOKED',
        title: `Bạn thôi giữ vai trò ${revoked.join(', ')}`,
        body: `Từ ${generation.name}.`,
        link: `/members/${id}`,
      });
    }
  }
}

// --- One member leaving or coming back ------------------------------------

export async function getMemberStanding(env: Env, memberId: string): Promise<MemberStanding> {
  return standingOf(await standings(env.DB), String(memberId));
}

export async function setMemberStatus(env: Env, me: Me, memberId: string, status: unknown, reasonRaw: unknown): Promise<Ok> {
  const snap = await loadSnapshot(env);
  const member = snap.members.find((m) => m.id === String(memberId));
  if (!member) throw notFound('Không tìm thấy thành viên.');
  const reason = String(reasonRaw ?? '').trim();
  if (reason.length > 200) throw badRequest('Lý do tối đa 200 ký tự.');

  if (status === 'alumni') {
    const refusal = checkLeave(member, snap, actorOf(me));
    if (refusal) throw badRequest(refusal);
    const id = Number(member.id);
    await env.DB.batch([
      env.DB
        .prepare(
          `INSERT INTO role_history (member_id, role_id, role_name, gen_id, action, by_member_id)
           SELECT mr.member_id, r.id, r.name, ?, 'revoke', ? FROM member_roles mr JOIN roles r ON r.id = mr.role_id
           WHERE mr.member_id = ?`,
        )
        .bind(snap.current.id, Number(me.memberId), id),
      env.DB.prepare('DELETE FROM member_roles WHERE member_id = ?').bind(id),
      env.DB.prepare("UPDATE members SET status = 'alumni', left_at = datetime('now', '+7 hours'), left_reason = ? WHERE id = ?").bind(reason, id),
      // Out of their projects and unfinished tasks: access to the work goes with the roles.
      ...releaseMemberStatements(env.DB, [id]),
      // Out of their Ban too (Plan AL): the row is closed, the history stays.
      ...leaveTeamStatements(env.DB, [id], Number(me.memberId)),
    ]);
    await kickFromTasks(env, [id]);
    await logEvent(env.DB, 'INFO', 'MEMBER_LEFT', `${member.fullName}${reason ? `: ${reason}` : ''}`, me.fullName);
    const s = standingOf(snap.standings, member.id);
    await deliver(env, [id], {
      kind: 'MEMBER_LEFT',
      title: 'Bạn đã trở thành cựu thành viên',
      body: `Cảm ơn bạn đã đồng hành cùng CLB.${s.owes > 0 ? ` Bạn còn ${s.owes.toLocaleString('vi-VN')}đ chưa trả, vẫn đăng nhập được để thanh toán.` : ''}`,
      link: '/portal',
    });
    return { success: true };
  }

  if (status === 'active') {
    if (member.status === 'active') throw badRequest(`${member.fullName} đang là thành viên.`);
    await env.DB.prepare("UPDATE members SET status = 'active', left_at = NULL, left_reason = '' WHERE id = ?").bind(Number(member.id)).run();
    await logEvent(env.DB, 'INFO', 'MEMBER_RETURNED', member.fullName, me.fullName);
    await deliver(env, [Number(member.id)], {
      kind: 'MEMBER_RETURNED',
      title: 'Chào mừng bạn quay lại CLB',
      body: 'Tài khoản của bạn đã được kích hoạt lại thành thành viên.',
      link: '/portal',
    });
    return { success: true };
  }

  throw badRequest('Trạng thái không hợp lệ.');
}

// --- Directory profile ----------------------------------------------------

/** Anyone signed in reads a profile; the email is for that person and those who manage members. The leaving itself happens off the system. */
export async function getMemberProfile(env: Env, me: Me, memberId: string): Promise<MemberProfile> {
  const id = Number(memberId);
  const row = await env.DB
    .prepare(
      `SELECT m.id, m.full_name, m.email, m.status, m.left_at, m.left_reason, g.name AS gen_name
       FROM members m LEFT JOIN generations g ON g.id = m.gen_id WHERE m.id = ?`,
    )
    .bind(id)
    .first<{ id: number; full_name: string; email: string; status: 'active' | 'alumni'; left_at: string | null; left_reason: string; gen_name: string | null }>();
  if (!row) throw notFound('Không tìm thấy thành viên.');

  const [roles, history] = await Promise.all([
    env.DB
      .prepare('SELECT r.id, r.name, r.is_system FROM member_roles mr JOIN roles r ON r.id = mr.role_id WHERE mr.member_id = ? ORDER BY r.is_system DESC, r.name')
      .bind(id)
      .all<{ id: number; name: string; is_system: number }>(),
    env.DB
      .prepare(
        `SELECT h.role_name, h.action, h.at, g.name AS gen_name, b.full_name AS by_name
         FROM role_history h LEFT JOIN generations g ON g.id = h.gen_id LEFT JOIN members b ON b.id = h.by_member_id
         WHERE h.member_id = ? ORDER BY h.id DESC LIMIT 100`,
      )
      .bind(id)
      .all<{ role_name: string; action: RoleHistoryEntry['action']; at: string; gen_name: string | null; by_name: string | null }>(),
  ]);

  const privateToo = me.memberId === String(row.id) || seesEmails(me);
  return {
    memberId: String(row.id),
    fullName: row.full_name,
    email: privateToo ? row.email : '',
    status: row.status,
    genName: row.gen_name,
    leftAt: row.left_at ? toDay(row.left_at) : null,
    leftReason: '',
    roles: roles.results.map((r) => ({ id: r.id, name: r.name, isSystem: r.is_system === 1 })),
    roleHistory: history.results.map((h) => ({ roleName: h.role_name, genName: h.gen_name, action: h.action, at: toDay(h.at), byName: h.by_name })),
  };
}

// --- Handover notes -------------------------------------------------------

const NOTE_MAX = 5000;

async function holdsRole(env: Env, memberId: string, roleId: number): Promise<boolean> {
  return Boolean(await env.DB.prepare('SELECT 1 FROM member_roles WHERE member_id = ? AND role_id = ?').bind(Number(memberId), roleId).first());
}

export async function getHandoverNotes(env: Env, me: Me, roleId: number): Promise<RoleHandoverNotes> {
  const role = await env.DB.prepare('SELECT id, name FROM roles WHERE id = ?').bind(roleId).first<{ id: number; name: string }>();
  if (!role) throw notFound('Không tìm thấy vai trò.');
  const holder = await holdsRole(env, me.memberId, roleId);
  // Successors read what their predecessors wrote; managers read everything.
  if (!holder && !can(me, 'generations.manage')) throw forbidden(`${me.fullName} không giữ vai trò #${roleId}`);

  const [current, { results }] = await Promise.all([
    currentGeneration(env.DB),
    env.DB
      .prepare(
        `SELECT n.gen_id, g.name AS gen_name, n.content, n.updated_at, m.full_name AS by_name
         FROM handover_notes n JOIN generations g ON g.id = n.gen_id LEFT JOIN members m ON m.id = n.updated_by
         WHERE n.role_id = ? ORDER BY n.gen_id DESC`,
      )
      .bind(roleId)
      .all<{ gen_id: number; gen_name: string; content: string; updated_at: string; by_name: string | null }>(),
  ]);

  return {
    roleId: role.id,
    roleName: role.name,
    canEdit: holder || can(me, 'generations.manage'),
    currentGenId: current.id,
    notes: results
      .filter((r) => r.content.trim() !== '')
      .map((r) => ({ genId: r.gen_id, genName: r.gen_name, content: r.content, updatedByName: r.by_name, updatedAt: toDay(r.updated_at) })),
  };
}

export async function saveHandoverNote(env: Env, me: Me, roleId: number, contentRaw: unknown): Promise<RoleHandoverNotes> {
  const content = String(contentRaw ?? '').trim();
  if (content.length > NOTE_MAX) throw badRequest(`Ghi chú bàn giao tối đa ${NOTE_MAX} ký tự.`);
  const role = await env.DB.prepare('SELECT id, name FROM roles WHERE id = ?').bind(roleId).first<{ id: number; name: string }>();
  if (!role) throw notFound('Không tìm thấy vai trò.');
  if (!(await holdsRole(env, me.memberId, roleId)) && !can(me, 'generations.manage')) {
    throw forbidden(`${me.fullName} không giữ vai trò ${role.name}`);
  }
  const current = await currentGeneration(env.DB);
  await env.DB
    .prepare(
      `INSERT INTO handover_notes (role_id, gen_id, content, updated_by, updated_at) VALUES (?, ?, ?, ?, datetime('now', '+7 hours'))
       ON CONFLICT(role_id, gen_id) DO UPDATE SET content = excluded.content, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
    )
    .bind(roleId, current.id, content, Number(me.memberId))
    .run();
  await logEvent(env.DB, 'INFO', 'HANDOVER_NOTE', `${role.name} · ${current.name} (${content.length} ký tự)`, me.fullName);
  return getHandoverNotes(env, me, roleId);
}
