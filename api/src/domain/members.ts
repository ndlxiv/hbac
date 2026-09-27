import { isEmail, type Bank, type Me, type Member, type NewMemberInput } from '@hbac/contract';
import { getConfigValue } from '../db/config';
import { logEvent } from '../db/log';
import { getMemberById, listMembers, toMember } from '../db/members';
import { otherActiveAdministrators } from '../db/roles';
import type { MemberRow } from '../db/types';
import type { Env } from '../env';
import { can } from './rbac';
import { assertMayManageMember } from './roles';
import { badRequest, notFound } from '../lib/errors';

export async function listBanks(db: D1Database): Promise<Bank[]> {
  const { results } = await db.prepare('SELECT code, name FROM banks ORDER BY name').all<Bank>();
  return results;
}

export async function updateMyBank(
  env: Env,
  member: Me,
  bank: { bankCode: string; bankNumber: string; bankOwner: string },
): Promise<Me> {
  const { assertKnownBank, sanitizeMemberBank } = await import('./banks');
  const clean = sanitizeMemberBank(bank);
  // A code outside the list would build a transfer QR that no bank app can read.
  if (clean.bankCode) await assertKnownBank(env, clean.bankCode);
  await env.DB.prepare('UPDATE members SET bank_code = ?, bank_number = ?, bank_owner = ? WHERE id = ?')
    .bind(clean.bankCode, clean.bankNumber, clean.bankOwner, Number(member.memberId))
    .run();

  await logEvent(env.DB, 'INFO', 'UPDATE_BANK', member.memberId, member.fullName);

  const updated = await getMemberById(env.DB, Number(member.memberId));
  if (!updated) throw notFound('Không tìm thấy thành viên.');
  // The caller's own profile: access is unchanged by a bank edit.
  return { ...updated, permissions: member.permissions };
}

export async function addMember(env: Env, actor: Member, info: NewMemberInput): Promise<Member> {
  const fullName = String(info?.fullName ?? '').trim();
  const email = String(info?.email ?? '').trim();

  if (!fullName) throw badRequest('Thiếu họ tên.');
  if (!isEmail(email)) throw badRequest('Email không hợp lệ.');

  let result: D1Result;
  try {
    // No roles on creation: granting one is a separate, escalation-checked
    // step (setMemberRoles), so adding a person can never also empower them.
    // Joins the current gen, the same as someone added through a gen change.
    result = await env.DB.prepare(
      "INSERT INTO members (full_name, email, gen_id) VALUES (?, ?, (SELECT id FROM generations WHERE status = 'current'))",
    )
      .bind(fullName, email)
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

export async function setMemberActive(
  env: Env,
  actor: Me,
  memberId: string,
  active: boolean,
): Promise<{ success: true }> {
  await assertMayManageMember(env, actor, Number(memberId));
  // Deactivating the last active administrator locks everyone out of the
  // admin screens with no way back in through the UI.
  if (!active) {
    const holdsSystem = await env.DB.prepare(
      `SELECT 1 FROM member_roles mr JOIN roles r ON r.id = mr.role_id WHERE mr.member_id = ? AND r.is_system = 1`,
    )
      .bind(Number(memberId))
      .first();
    if (holdsSystem && (await otherActiveAdministrators(env.DB, Number(memberId))) === 0) {
      throw badRequest('Không thể ngừng hoạt động Quản trị viên cuối cùng.');
    }
  }

  await env.DB.prepare('UPDATE members SET active = ?, token_version = token_version + 1 WHERE id = ?')
    .bind(active ? 1 : 0, Number(memberId))
    .run();

  await logEvent(env.DB, 'INFO', active ? 'ACTIVATE_MEMBER' : 'DEACTIVATE_MEMBER', memberId, actor.fullName);
  return { success: true };
}

export async function updateMemberInfo(
  env: Env,
  actor: Me,
  memberId: string,
  fullName: string,
  email: string,
): Promise<{ success: true }> {
  await assertMayManageMember(env, actor, Number(memberId));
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
export async function adminInviteReset(env: Env, actor: Me, memberId: string): Promise<{ success: true }> {
  await assertMayManageMember(env, actor, Number(memberId));
  const row = await env.DB.prepare('SELECT * FROM members WHERE id = ?').bind(Number(memberId)).first<MemberRow>();
  if (!row) throw notFound('Không tìm thấy thành viên.');
  if (!row.email) throw badRequest('Thành viên chưa có email.');

  const { requestPasswordCode } = await import('./auth');
  await requestPasswordCode(env, row.email);

  await logEvent(env.DB, 'INFO', 'INVITE_RESET', row.email, actor.fullName);
  return { success: true };
}

/**
 * Bootstrap payload: members, banks and client-safe settings in one round-trip.
 *
 * Bank details are the caller's own only. Nothing in the app shows another
 * member's account (transfer QR codes are built server-side), and sending the
 * whole club's account numbers to every signed-in browser, alumni included,
 * was exposure for no purpose. Emails likewise: the caller's own, or everyone's
 * for those who manage membership (decided 27/09/2026).
 */
export async function getAppData(env: Env, caller: Pick<Me, 'memberId' | 'permissions'>) {
  const { getSettings } = await import('../db/config');
  const [members, banks, settings] = await Promise.all([
    listMembers(env.DB),
    listBanks(env.DB),
    getSettings(env.DB),
  ]);
  const emails = seesEmails(caller);
  return { members: members.map((m) => forCaller(m, caller.memberId, emails)), banks, settings };
}

/** Who sees other members' emails: those who add, edit and invite members, and run the gen change. */
export const seesEmails = (caller: Pick<Me, 'permissions'>) => can(caller, 'members.manage') || can(caller, 'generations.manage');

/** A member as one caller may see them: someone else's bank never, their email only for `emails`. */
export function forCaller(m: Member, callerId: string, emails: boolean): Member {
  const out = withoutOthersBank(m, callerId);
  return emails || m.memberId === callerId ? out : { ...out, email: '' };
}

export function withoutOthersBank(m: Member, callerId: string): Member {
  return m.memberId === callerId ? m : { ...m, bankCode: '', bankNumber: '', bankOwner: '' };
}

export { listMembers, toMember, getConfigValue };
