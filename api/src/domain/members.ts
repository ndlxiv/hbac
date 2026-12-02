import { memberRoleStatements } from '../db/member-role';
import { IMPORT_MAX_ROWS, isEmail, type Bank, type GenRef, type ImportMembersResult, type Me, type Member, type NewMemberInput } from '@hbac/contract';
import { logEvent } from '../db/log';
import { getMemberById, listMembers } from '../db/members';
import { joinGensStatement, setMemberGensStatements } from '../db/member-gens';
import { batchKeepingAnAdmin, otherActiveAdministrators } from '../db/roles';
import { listTeams } from '../db/teams';
import type { Env } from '../env';
import { can } from './rbac';
import { assertMayManageMember } from './roles';
import { badRequest, notFound, fieldError } from '../lib/errors';
import { kickFromTasks } from '../live/task-push';
import { getConfigValue } from '../db/config';
import { clubName, sendMail } from '../mail/send';
import { templates } from '../mail/templates';

/**
 * Plan CN 2: a change to someone's account is told by MAIL, since a locked member cannot open the app to read an
 * in-app notice. Sent after the change commits and never failing it: a refusal or an error is logged and that is all.
 */
export async function mailAccountChange(
  env: Env,
  to: { fullName: string; email: string },
  what: 'locked' | 'unlocked' | 'emailChanged',
  extra: { oldEmail?: string; newEmail?: string } = {},
): Promise<void> {
  // In the background where there is one: locking (one person or a selection) never waits on Gmail.
  const run = sendAccountChange(env, to, what, extra);
  if (env.defer) env.defer(run);
  else await run;
}

async function sendAccountChange(
  env: Env,
  to: { fullName: string; email: string },
  what: 'locked' | 'unlocked' | 'emailChanged',
  extra: { oldEmail?: string; newEmail?: string },
): Promise<void> {
  try {
    const [club, appUrl] = await Promise.all([clubName(env), getConfigValue(env.DB, 'PUBLIC_APP_URL', '')]);
    const { subject, html } = templates.accountChange({ fullName: to.fullName, what, appUrl, ...extra }, club);
    const out = await sendMail(env, { to: to.email, subject, html });
    if (!out.ok) await logEvent(env.DB, 'WARN', 'ACCOUNT_MAIL_FAILED', `${what} ${to.email}: ${String(out.error ?? 'không rõ').slice(0, 160)}`);
  } catch (e) {
    try {
      await logEvent(env.DB, 'WARN', 'ACCOUNT_MAIL_FAILED', `${what} ${to.email}: ${String(e).slice(0, 160)}`);
    } catch {
      // Logging is best-effort too.
    }
  }
}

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

  if (!fullName) throw fieldError('fullName', 'Thiếu họ tên.');
  if (!isEmail(email)) throw fieldError('email', 'Email không hợp lệ.');

  let result: D1Result;
  try {
    // No role on creation but Thành viên, the one every member holds (Plan DG B): granting any other is a separate,
    // escalation-checked step (setMemberRoles), so adding a person can never also empower them.
    // Joins the current gen, the same as someone added through a gen change.
    const [inserted] = await env.DB.batch([
      env.DB.prepare("INSERT INTO members (full_name, email, gen_id) VALUES (?, ?, (SELECT id FROM generations WHERE status = 'current'))").bind(fullName, email),
      // And the gen they join (Plan CD).
      joinGensStatement(env.DB),
      // And the role every member holds (Plan DG B).
      ...memberRoleStatements(env.DB),
    ]);
    result = inserted!;
  } catch (e) {
    // The UNIQUE index is the real guard, so a duplicate surfaces here rather
    // than in a pre-check that could race another insert.
    if (String(e).includes('UNIQUE')) throw fieldError('email', 'Email đã được dùng bởi thành viên khác.');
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

  const person = await env.DB.prepare('SELECT full_name, email, active FROM members WHERE id = ?').bind(Number(memberId)).first<{ full_name: string; email: string; active: number }>();
  // Locking is checked again inside the batch (Plan BU): the pre-check above names the reason, this one cannot be raced.
  await batchKeepingAnAdmin(env.DB, [
    env.DB.prepare('UPDATE members SET active = ?, token_version = token_version + 1 WHERE id = ?').bind(active ? 1 : 0, Number(memberId)),
  ]);
  // Locked out: an open task board stops hearing changes now, not when its socket next drops.
  if (!active) await kickFromTasks(env, [Number(memberId)]);

  await logEvent(env.DB, 'INFO', active ? 'ACTIVATE_MEMBER' : 'DEACTIVATE_MEMBER', memberId, actor.fullName);
  // Told only when the state really changed, and never the one acting on themselves.
  if (person && Boolean(person.active) !== active && memberId !== actor.memberId) {
    await mailAccountChange(env, { fullName: person.full_name, email: person.email }, active ? 'unlocked' : 'locked');
  }
  return { success: true };
}

export async function updateMemberInfo(
  env: Env,
  actor: Me,
  memberId: string,
  fullName: string,
  email: string,
  genIds?: unknown,
): Promise<{ success: true }> {
  await assertMayManageMember(env, actor, Number(memberId));
  const name = String(fullName ?? '').trim();
  const mail = String(email ?? '').trim();
  if (!name) throw fieldError('fullName', 'Thiếu họ tên.');
  if (!isEmail(mail)) throw fieldError('email', 'Email không hợp lệ.');
  // The gens they were in, corrected by hand (Plan CD): what was there before the table could only be guessed.
  // Absent: left as it is. Only gens that exist are kept.
  const gens = genIds === undefined || genIds === null ? null : Array.isArray(genIds) ? [...new Set(genIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))] : null;
  if (genIds !== undefined && genIds !== null && gens === null) throw badRequest('Danh sách gen không hợp lệ.');

  const before = await env.DB.prepare('SELECT email FROM members WHERE id = ?').bind(Number(memberId)).first<{ email: string }>();
  let emailChanged: boolean;
  try {
    const [revocation] = await env.DB.batch([
      // Someone editing their own address keeps the session they are using; anyone else's is revoked.
      env.DB.prepare('UPDATE members SET token_version = token_version + 1 WHERE id = ? AND id != ? AND email != ? COLLATE NOCASE').bind(Number(memberId), Number(actor.memberId), mail),
      env.DB.prepare('UPDATE members SET full_name = ?, email = ? WHERE id = ?').bind(name, mail, Number(memberId)),
      ...(gens ? setMemberGensStatements(env.DB, Number(memberId), gens) : []),
    ]);
    emailChanged = Boolean(revocation?.meta.changes);
  } catch (e) {
    if (String(e).includes('UNIQUE')) throw fieldError('email', 'Email đã được dùng bởi thành viên khác.');
    throw e;
  }

  if (emailChanged) await kickFromTasks(env, [Number(memberId)]);
  await logEvent(env.DB, 'INFO', 'UPDATE_MEMBER', `${memberId}: ${name} <${mail}>${gens ? `, gen ${gens.join(', ') || 'không có'}` : ''}`, actor.fullName);
  // The old address learns it was changed, the new one that it is the sign-in now; never the one editing themselves.
  if (before && before.email.toLowerCase() !== mail.toLowerCase() && memberId !== actor.memberId) {
    const extra = { oldEmail: before.email, newEmail: mail };
    await mailAccountChange(env, { fullName: name, email: before.email }, 'emailChanged', extra);
    await mailAccountChange(env, { fullName: name, email: mail }, 'emailChanged', extra);
  }
  return { success: true };
}

const IMPORT_CHUNK = 30; // rows per INSERT: 2 bound values each, under D1's 100

/**
 * A list of new members from a CSV file (Plan AG), in one batch. Every row is
 * checked again here (the browser's preview is a courtesy, not a guard): a
 * name, a valid email, not twice in the file, not already a member. No roles,
 * the current gen, the same as "Thêm thành viên". `row` in `skipped` is the
 * 1-based position in the list sent.
 */
export async function addMembers(env: Env, actor: Member, rows: unknown): Promise<ImportMembersResult> {
  const list = Array.isArray(rows) ? rows : [];
  if (list.length === 0) throw badRequest('Danh sách trống.');
  if (list.length > IMPORT_MAX_ROWS) throw badRequest(`Tối đa ${IMPORT_MAX_ROWS} người mỗi lần.`);

  const skipped: ImportMembersResult['skipped'] = [];
  const ok: Array<{ fullName: string; email: string }> = [];
  const seen = new Set<string>();
  list.forEach((r, i) => {
    const input = (r ?? {}) as Partial<NewMemberInput>;
    const fullName = String(input.fullName ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
    const email = String(input.email ?? '').trim().toLowerCase();
    const skip = (reason: string) => skipped.push({ row: i + 1, fullName, email, reason });
    if (!fullName) skip('Thiếu họ tên');
    else if (!isEmail(email)) skip('Email không hợp lệ');
    else if (seen.has(email)) skip('Trùng email trong file');
    else {
      seen.add(email);
      ok.push({ fullName, email });
    }
  });

  const taken = new Set<string>();
  for (let i = 0; i < ok.length; i += 90) {
    const part = ok.slice(i, i + 90).map((m) => m.email);
    const { results } = await env.DB.prepare(`SELECT lower(email) AS email FROM members WHERE lower(email) IN (${part.map(() => '?').join(',')})`)
      .bind(...part)
      .all<{ email: string }>();
    results.forEach((r) => taken.add(r.email));
  }
  const fresh = ok.filter((m) => {
    if (!taken.has(m.email)) return true;
    skipped.push({ row: list.findIndex((r) => String((r as NewMemberInput)?.email ?? '').trim().toLowerCase() === m.email) + 1, ...m, reason: 'Email đã có thành viên dùng' });
    return false;
  });
  skipped.sort((a, b) => a.row - b.row);

  if (fresh.length > 0) {
    const statements: D1PreparedStatement[] = [];
    for (let i = 0; i < fresh.length; i += IMPORT_CHUNK) {
      const part = fresh.slice(i, i + IMPORT_CHUNK);
      statements.push(
        env.DB.prepare(
          `INSERT INTO members (full_name, email, gen_id) VALUES ${part.map(() => "(?, ?, (SELECT id FROM generations WHERE status = 'current'))").join(', ')}`,
        ).bind(...part.flatMap((m) => [m.fullName, m.email])),
      );
    }
    // And the gen they join (Plan CD), and the role every member holds (Plan DG B), in the same batch.
    statements.push(joinGensStatement(env.DB), ...memberRoleStatements(env.DB));
    try {
      await env.DB.batch(statements);
    } catch (e) {
      // Someone added one of these addresses between the check and the insert: nothing was written.
      if (String(e).includes('UNIQUE')) throw badRequest('Có email vừa được thêm ở nơi khác. Chọn lại file để xem trước lại.');
      throw e;
    }
    await logEvent(env.DB, 'INFO', 'ADD_MEMBERS', `${fresh.length} người (bỏ qua ${skipped.length})`, actor.fullName);
  }

  const added: ImportMembersResult['added'] = [];
  for (let i = 0; i < fresh.length; i += 90) {
    const part = fresh.slice(i, i + 90).map((m) => m.email);
    const { results } = await env.DB.prepare(`SELECT id, full_name, email FROM members WHERE lower(email) IN (${part.map(() => '?').join(',')})`)
      .bind(...part)
      .all<{ id: number; full_name: string; email: string }>();
    results.forEach((r) => added.push({ memberId: String(r.id), fullName: r.full_name, email: r.email }));
  }
  return { added, skipped };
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
  const [members, banks, settings, teams, gens] = await Promise.all([
    listMembers(env.DB),
    listBanks(env.DB),
    getSettings(env.DB),
    listTeams(env.DB),
    // What members' gen labels name (Plan CD): every gen, oldest first.
    env.DB.prepare('SELECT id, name, status FROM generations ORDER BY id').all<{ id: number; name: string; status: string }>(),
  ]);
  const emails = seesEmails(caller);
  const generations: GenRef[] = gens.results.map((g) => ({ id: String(g.id), name: g.name, current: g.status === 'current' }));
  return { members: members.map((m) => forCaller(m, caller.memberId, emails)), banks, settings, teams, generations };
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
