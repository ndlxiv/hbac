import type { Member } from '@hbac/contract';
import type { MemberRow } from './types';

/**
 * Maps a row to the wire shape.
 *
 * `password_hash` is dropped here and nowhere else relies on remembering to
 * omit it — the return type simply has no such field. The Apps Script version
 * achieved this by never selecting column 8, which worked but depended on every
 * future query remembering the same rule.
 */
export function toMember(row: MemberRow): Member {
  return {
    memberId: String(row.id),
    fullName: row.full_name,
    email: row.email,
    bankCode: row.bank_code,
    bankNumber: row.bank_number,
    bankOwner: row.bank_owner,
    role: row.role,
    active: row.active === 1,
  };
}

const MEMBER_COLUMNS = 'id, full_name, email, bank_code, bank_number, bank_owner, role, active';

export async function listMembers(db: D1Database): Promise<Member[]> {
  const { results } = await db
    .prepare(`SELECT ${MEMBER_COLUMNS} FROM members ORDER BY id`)
    .all<MemberRow>();
  return results.map(toMember);
}

export async function getMemberById(db: D1Database, id: number): Promise<Member | null> {
  const row = await db
    .prepare(`SELECT ${MEMBER_COLUMNS} FROM members WHERE id = ?`)
    .bind(id)
    .first<MemberRow>();
  return row ? toMember(row) : null;
}

/**
 * Full row INCLUDING the password hash. Only the auth code may call this, which
 * is why it is named for what it is rather than being the default lookup.
 */
export async function getAuthRowByEmail(db: D1Database, email: string): Promise<MemberRow | null> {
  return db
    .prepare('SELECT * FROM members WHERE email = ? COLLATE NOCASE')
    .bind(email.trim())
    .first<MemberRow>();
}

export async function getAuthRowById(db: D1Database, id: number): Promise<MemberRow | null> {
  return db.prepare('SELECT * FROM members WHERE id = ?').bind(id).first<MemberRow>();
}
