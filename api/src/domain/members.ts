import { isEmail, type Bank, type Member, type NewMemberInput, type Role } from '@hbac/contract';
import { getConfigValue } from '../db/config';
import { logEvent } from '../db/log';
import { getMemberById, listMembers, toMember } from '../db/members';
import type { MemberRow } from '../db/types';
import type { Env } from '../env';
import { badRequest, notFound } from '../lib/errors';

export async function listBanks(db: D1Database): Promise<Bank[]> {
  const { results } = await db.prepare('SELECT code, name FROM banks ORDER BY name').all<Bank>();
  return results;
}

export async function updateMyBank(
  env: Env,
  member: Member,
  bank: { bankCode: string; bankNumber: string; bankOwner: string },
): Promise<Member> {
  await env.DB.prepare('UPDATE members SET bank_code = ?, bank_number = ?, bank_owner = ? WHERE id = ?')
    .bind(String(bank.bankCode ?? ''), String(bank.bankNumber ?? ''), String(bank.bankOwner ?? ''), Number(member.memberId))
    .run();

  await logEvent(env.DB, 'INFO', 'UPDATE_BANK', member.memberId, member.fullName);

  const updated = await getMemberById(env.DB, Number(member.memberId));
  if (!updated) throw notFound('Không tìm thấy thành viên.');
  return updated;
}

export async function addMember(env: Env, actor: Member, info: NewMemberInput): Promise<Member> {
  const fullName = String(info?.fullName ?? '').trim();
  const email = String(info?.email ?? '').trim();

  if (!fullName) throw badRequest('Thiếu họ tên.');
  if (!isEmail(email)) throw badRequest('Email không hợp lệ.');

  let result: D1Result;
  try {
    result = await env.DB.prepare('INSERT INTO members (full_name, email, role) VALUES (?, ?, ?)')
      .bind(fullName, email, info.role === 'admin' ? 'admin' : 'member')
      .run();
  } catch (e) {
    // The UNIQUE index is the real guard, so a duplicate surfaces here rather
    // than in a pre-check that could race another insert.
    if (String(e).includes('UNIQUE')) throw badRequest('Email đã được dùng bởi thành viên khác.');
    throw e;
  }

  const id = Number(result.meta.last_row_id);
  await logEvent(env.DB, 'INFO', 'ADD_MEMBER', `${fullName} <${email}>`, actor.fullName);

  const created = await getMemberById(env.DB, id);
  if (!created) throw notFound('Không tạo được thành viên.');
  return created;
}

export async function setMemberRole(env: Env, actor: Member, memberId: string, role: Role): Promise<{ success: true }> {
  if (role !== 'admin' && role !== 'member') throw badRequest('Quyền không hợp lệ.');

  // Refuse to remove the last admin: doing so locks everyone out of the admin
  // screens with no way back in through the UI.
  if (role === 'member') {
    const admins = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM members WHERE role = 'admin' AND active = 1 AND id != ?",
    )
      .bind(Number(memberId))
      .first<{ n: number }>();
    if ((admins?.n ?? 0) === 0) throw badRequest('Không thể bỏ quyền admin cuối cùng.');
  }

  // Bump token_version so a demoted admin's existing token stops carrying the
  // old role. Without this they keep admin access until the token expires.
  await env.DB.prepare('UPDATE members SET role = ?, token_version = token_version + 1 WHERE id = ?')
    .bind(role, Number(memberId))
    .run();

  await logEvent(env.DB, 'INFO', 'SET_ROLE', `${memberId} -> ${role}`, actor.fullName);
  return { success: true };
}

export async function setMemberActive(
  env: Env,
  actor: Member,
  memberId: string,
  active: boolean,
): Promise<{ success: true }> {
  if (!active) {
    const admins = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM members WHERE role = 'admin' AND active = 1 AND id != ?",
    )
      .bind(Number(memberId))
      .first<{ n: number }>();
    if ((admins?.n ?? 0) === 0) throw badRequest('Không thể ngừng hoạt động admin cuối cùng.');
  }

  await env.DB.prepare('UPDATE members SET active = ?, token_version = token_version + 1 WHERE id = ?')
    .bind(active ? 1 : 0, Number(memberId))
    .run();

  await logEvent(env.DB, 'INFO', active ? 'ACTIVATE_MEMBER' : 'DEACTIVATE_MEMBER', memberId, actor.fullName);
  return { success: true };
}

export async function updateMemberInfo(
  env: Env,
  actor: Member,
  memberId: string,
  fullName: string,
  email: string,
): Promise<{ success: true }> {
  const name = String(fullName ?? '').trim();
  const mail = String(email ?? '').trim();
  if (!name) throw badRequest('Thiếu họ tên.');
  if (!isEmail(mail)) throw badRequest('Email không hợp lệ.');

  try {
    await env.DB.prepare('UPDATE members SET full_name = ?, email = ? WHERE id = ?')
      .bind(name, mail, Number(memberId))
      .run();
  } catch (e) {
    if (String(e).includes('UNIQUE')) throw badRequest('Email đã được dùng bởi thành viên khác.');
    throw e;
  }

  await logEvent(env.DB, 'INFO', 'UPDATE_MEMBER', `${memberId}: ${name} <${mail}>`, actor.fullName);
  return { success: true };
}

/** Sends the member an OTP so they can set a password themselves. */
export async function adminInviteReset(env: Env, actor: Member, memberId: string): Promise<{ success: true }> {
  const row = await env.DB.prepare('SELECT * FROM members WHERE id = ?').bind(Number(memberId)).first<MemberRow>();
  if (!row) throw notFound('Không tìm thấy thành viên.');
  if (!row.email) throw badRequest('Thành viên chưa có email.');

  const { requestPasswordCode } = await import('./auth');
  await requestPasswordCode(env, row.email);

  await logEvent(env.DB, 'INFO', 'INVITE_RESET', row.email, actor.fullName);
  return { success: true };
}

/** Bootstrap payload: members, banks and client-safe settings in one round-trip. */
export async function getAppData(env: Env) {
  const { getSettings } = await import('../db/config');
  const [members, banks, settings] = await Promise.all([
    listMembers(env.DB),
    listBanks(env.DB),
    getSettings(env.DB),
  ]);
  return { members, banks, settings };
}

export { listMembers, toMember, getConfigValue };
