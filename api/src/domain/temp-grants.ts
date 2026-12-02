import { TEMP_GRANT_LABEL, TEMP_GRANT_PERMISSION, tempGrantState, vnIso, type Me, type TempGrant, type TempGrantKind, type TempGrantList } from '@hbac/contract';
import { logEvent } from '../db/log';
import { currentTeamOf } from '../db/role-ban';
import type { Env } from '../env';
import { badRequest, forbidden, notFound } from '../lib/errors';
import { deliver } from './inbox';
import { can } from './rbac';

/**
 * One-time grants (Plan DG C, 29/11/2026): a holder of grants.post or grants.campaign lets a current member of their own
 * Ban write and publish one article, or write and send one campaign without approval; a holder of members.manage lends
 * to anyone. A grant ends once used, TEMP_GRANT_DAYS after it was given if unused, or when taken back.
 */

interface GrantRow {
  id: number;
  member_id: number;
  kind: TempGrantKind;
  granted_by: number | null;
  created_at: string;
  expires_at: string;
  object_id: number | null;
  used_at: string | null;
  revoked_at: string | null;
  member_name: string;
  by_name: string | null;
}

const SELECT = `SELECT g.*, m.full_name AS member_name, b.full_name AS by_name
  FROM temp_grants g JOIN members m ON m.id = g.member_id LEFT JOIN members b ON b.id = g.granted_by`;
const OPEN = "g.used_at IS NULL AND g.revoked_at IS NULL AND g.expires_at > datetime('now', '+7 hours')";

const KINDS: readonly TempGrantKind[] = ['post', 'campaign'];

function toGrant(r: GrantRow): TempGrant {
  const g = {
    id: r.id,
    memberId: String(r.member_id),
    memberName: r.member_name,
    kind: r.kind,
    grantedByName: r.by_name ?? '',
    createdAt: vnIso(r.created_at),
    expiresAt: vnIso(r.expires_at),
    objectId: r.object_id,
    usedAt: vnIso(r.used_at),
    revokedAt: vnIso(r.revoked_at),
  };
  return { ...g, state: tempGrantState(g, Date.now()) };
}

/** Who the caller may lend to: everyone (members.manage) or their own Ban; null when they lend nothing. */
async function lendScope(env: Env, me: Me): Promise<{ all: true } | { all: false; teamId: number } | null> {
  if (!KINDS.some((k) => can(me, TEMP_GRANT_PERMISSION[k]))) return null;
  if (can(me, 'members.manage')) return { all: true };
  const teamId = await currentTeamOf(env.DB, Number(me.memberId));
  return teamId === null ? null : { all: false, teamId };
}

export async function listTempGrants(env: Env, me: Me): Promise<TempGrantList> {
  const scope = await lendScope(env, me);
  const mine = (await env.DB.prepare(`${SELECT} WHERE g.member_id = ? ORDER BY g.id DESC LIMIT 20`).bind(Number(me.memberId)).all<GrantRow>()).results;
  if (!scope) return { grants: [], mine: mine.map(toGrant) };
  const st = scope.all
    ? env.DB.prepare(`${SELECT} ORDER BY g.id DESC LIMIT 100`)
    : env.DB.prepare(`${SELECT} WHERE g.member_id IN (SELECT member_id FROM team_members WHERE team_id = ? AND left_at IS NULL) ORDER BY g.id DESC LIMIT 100`).bind(scope.teamId);
  return { grants: (await st.all<GrantRow>()).results.map(toGrant), mine: mine.map(toGrant) };
}

export async function grantTemp(env: Env, me: Me, memberIdRaw: unknown, kindRaw: unknown): Promise<TempGrant> {
  const kind = kindRaw as TempGrantKind;
  if (!KINDS.includes(kind)) throw badRequest('Loại cấp tạm không hợp lệ.');
  if (me.status !== 'active') throw forbidden('Cựu thành viên không cấp quyền.');
  if (!can(me, TEMP_GRANT_PERMISSION[kind])) throw forbidden(`grantTemp ${kind}`);
  const memberId = Number(memberIdRaw);
  if (!Number.isInteger(memberId) || memberId <= 0) throw badRequest('Thành viên không hợp lệ.');
  if (memberId === Number(me.memberId)) throw badRequest('Không tự cấp cho mình.');
  const target = await env.DB.prepare('SELECT full_name, active, status FROM members WHERE id = ?').bind(memberId).first<{ full_name: string; active: number; status: string }>();
  if (!target || target.active !== 1 || target.status !== 'active') throw badRequest('Chỉ cấp cho thành viên hiện tại.');
  if (!can(me, 'members.manage')) {
    const [mine, theirs] = await Promise.all([currentTeamOf(env.DB, Number(me.memberId)), currentTeamOf(env.DB, memberId)]);
    if (mine === null || mine !== theirs) throw forbidden('Chỉ cấp cho thành viên trong Ban của mình.');
  }
  // A grant past its time is closed first, so the one open grant of a kind (the index) can be a new one.
  await env.DB.prepare(
    "UPDATE temp_grants SET revoked_at = expires_at WHERE member_id = ? AND kind = ? AND used_at IS NULL AND revoked_at IS NULL AND expires_at <= datetime('now', '+7 hours')",
  ).bind(memberId, kind).run();
  let id: number;
  try {
    const r = await env.DB.prepare(
      "INSERT INTO temp_grants (member_id, kind, granted_by, expires_at) SELECT id, ?, ?, datetime('now', '+7 hours', '+3 days') FROM members WHERE id = ? AND active = 1 AND status = 'active' RETURNING id",
    ).bind(kind, Number(me.memberId), memberId).first<{ id: number }>();
    if (!r) throw badRequest('Chỉ cấp cho thành viên hiện tại.');
    id = r.id;
  } catch (e) {
    if (String(e).includes('UNIQUE')) throw badRequest(`${target.full_name} đang có một lượt "${TEMP_GRANT_LABEL[kind]}" chưa dùng.`);
    throw e;
  }
  await logEvent(env.DB, 'INFO', 'GRANT_TEMP', `${TEMP_GRANT_LABEL[kind]}: ${target.full_name}`, me.fullName);
  await deliver(env, [memberId], {
    kind: 'ROLE_GRANTED',
    title: kind === 'post' ? 'Bạn được đăng 1 bài' : 'Bạn được gửi 1 đợt mail',
    body: `${me.fullName} cấp tạm trong 3 ngày. Dùng xong thì quyền tự thu hồi.`,
    link: kind === 'post' ? '/posts/new' : '/mail?new=1',
  });
  return toGrant((await env.DB.prepare(`${SELECT} WHERE g.id = ?`).bind(id).first<GrantRow>())!);
}

export async function revokeTemp(env: Env, me: Me, grantId: number): Promise<TempGrant> {
  const r = await env.DB.prepare(`${SELECT} WHERE g.id = ?`).bind(grantId).first<GrantRow>();
  if (!r) throw notFound('Không tìm thấy lượt cấp.');
  const scope = await lendScope(env, me);
  const mayLend = can(me, TEMP_GRANT_PERMISSION[r.kind]) && scope !== null && (scope.all || (await currentTeamOf(env.DB, r.member_id)) === scope.teamId);
  if (!mayLend && r.granted_by !== Number(me.memberId)) throw notFound('Không tìm thấy lượt cấp.');
  if (r.used_at || r.revoked_at) throw badRequest('Lượt cấp đã dùng hoặc đã thu hồi.');
  await env.DB.prepare("UPDATE temp_grants SET revoked_at = datetime('now', '+7 hours') WHERE id = ? AND used_at IS NULL AND revoked_at IS NULL").bind(grantId).run();
  await logEvent(env.DB, 'INFO', 'REVOKE_TEMP', `${TEMP_GRANT_LABEL[r.kind]}: ${r.member_name}`, me.fullName);
  return toGrant((await env.DB.prepare(`${SELECT} WHERE g.id = ?`).bind(grantId).first<GrantRow>())!);
}

/** The caller's open grant of a kind, or null. */
export async function openGrant(env: Env, memberId: number, kind: TempGrantKind): Promise<{ id: number; objectId: number | null } | null> {
  const r = await env.DB.prepare(`SELECT g.id, g.object_id FROM temp_grants g JOIN members m ON m.id = g.member_id WHERE m.active = 1 AND m.status = 'active' AND g.member_id = ? AND g.kind = ? AND ${OPEN}`).bind(memberId, kind).first<{ id: number; object_id: number | null }>();
  return r ? { id: r.id, objectId: r.object_id } : null;
}

/** The article or campaign made with a grant: from now on the grant covers that one only. */
export async function bindGrant(env: Env, grantId: number, objectId: number): Promise<void> {
  await env.DB.prepare('UPDATE temp_grants SET object_id = ? WHERE id = ? AND object_id IS NULL').bind(objectId, grantId).run();
}

/** Published or sent: the grant ends. */
export async function useGrant(env: Env, grantId: number, objectId: number): Promise<void> {
  await env.DB.prepare("UPDATE temp_grants SET used_at = datetime('now', '+7 hours'), object_id = ? WHERE id = ? AND used_at IS NULL").bind(objectId, grantId).run();
}
