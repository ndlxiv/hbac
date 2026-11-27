import { avatarUrl, bankComplete, type Member, type RoleRef } from '@hbac/contract';
import { accessOf, roleRefsByMember } from './roles';
import { GEN_IDS_COLUMN } from './member-gens';
import type { MemberRow } from './types';

/**
 * Maps a row to the wire shape.
 *
 * `password_hash` is dropped here and nowhere else relies on remembering to
 * omit it — the return type simply has no such field. The Apps Script version
 * achieved this by never selecting column 8, which worked but depended on every
 * future query remembering the same rule.
 */
export function toMember(row: MemberRow, roles: RoleRef[] = []): Member {
  return {
    memberId: String(row.id),
    publicId: row.public_id,
    fullName: row.full_name,
    email: row.email,
    bankCode: row.bank_code,
    bankNumber: row.bank_number,
    bankOwner: row.bank_owner,
    roles,
    active: row.active === 1,
    status: row.status === 'alumni' ? 'alumni' : 'active',
    genName: row.gen_name ?? null,
    genIds: row.gen_ids ? String(row.gen_ids).split(',').filter(Boolean) : row.gen_id ? [String(row.gen_id)] : [],
    bankReady: bankComplete({ bankCode: row.bank_code, bankNumber: row.bank_number, bankOwner: row.bank_owner }),
    avatarUrl: row.avatar_key ? avatarUrl(row.avatar_key) : null,
    teamId: row.team_id ?? null,
  };
}

// members.role is deliberately not selected: roles come from member_roles now,
// and reading the old column anywhere would let it quietly regain meaning.
// Their current Ban (Plan AL): who they are grouped with, never what they may do.
const TEAM_COLUMN = '(SELECT tm.team_id FROM team_members tm WHERE tm.member_id = m.id AND tm.left_at IS NULL) AS team_id';
const MEMBER_COLUMNS =
  `m.id, m.public_id, m.full_name, m.email, m.bank_code, m.bank_number, m.bank_owner, m.active, m.status, m.gen_id, m.avatar_key, g.name AS gen_name, ${GEN_IDS_COLUMN}, ${TEAM_COLUMN}`;
const FROM_MEMBERS = 'FROM members m LEFT JOIN generations g ON g.id = m.gen_id';

export async function listMembers(db: D1Database): Promise<Member[]> {
  const [{ results }, roles] = await Promise.all([
    db.prepare(`SELECT ${MEMBER_COLUMNS} ${FROM_MEMBERS} ORDER BY m.id`).all<MemberRow>(),
    roleRefsByMember(db),
  ]);
  return results.map((r) => toMember(r, roles.get(r.id)));
}

export async function getMemberById(db: D1Database, id: number): Promise<Member | null> {
  const row = await db
    .prepare(`SELECT ${MEMBER_COLUMNS} ${FROM_MEMBERS} WHERE m.id = ?`)
    .bind(id)
    .first<MemberRow>();
  if (!row) return null;
  return toMember(row, (await accessOf(db, id)).roles);
}

/**
 * Full row INCLUDING the password hash. Only the auth code may call this, which
 * is why it is named for what it is rather than being the default lookup.
 */
export async function getAuthRowByEmail(db: D1Database, email: string): Promise<MemberRow | null> {
  return db
    .prepare(`SELECT m.*, g.name AS gen_name, ${TEAM_COLUMN} ${FROM_MEMBERS} WHERE m.email = ? COLLATE NOCASE`)
    .bind(email.trim())
    .first<MemberRow>();
}

export async function getAuthRowById(db: D1Database, id: number): Promise<MemberRow | null> {
  return db.prepare(`SELECT m.*, g.name AS gen_name, ${TEAM_COLUMN} ${FROM_MEMBERS} WHERE m.id = ?`).bind(id).first<MemberRow>();
}

/**
 * What every request needs to know about its caller (Plan AE 3.1): the member
 * as shown, and the revocation version. Not m.*: the password hash has no
 * business being read on every poll. Batched with the caller's access.
 */
export const sessionRowStatement = (db: D1Database, id: number): D1PreparedStatement =>
  db.prepare(`SELECT ${MEMBER_COLUMNS}, m.token_version ${FROM_MEMBERS} WHERE m.id = ?`).bind(id);
