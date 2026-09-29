import { isEmail, type Me, type Session } from '@hbac/contract';
import { sessionRowStatement, getAuthRowByEmail, getAuthRowById, toMember } from '../db/members';
import { accessFromRows, accessOf, accessStatement, type AccessRow } from '../db/roles';
import type { MemberRow } from '../db/types';
import { logEvent } from '../db/log';
import type { Env } from '../env';
import { hashPassword, needsRehash, secureOtpCode, signToken, verifyPassword, verifyToken } from '../lib/crypto';
import { AppError, badRequest, tooManyRequests, unauthorized } from '../lib/errors';

/**
 * Tunables kept in code, not in system_config, so they never appear in the
 * client-visible settings list.
 */
const AUTH = {
  MIN_PASSWORD_LENGTH: 8,
  LOGIN_MAX_ATTEMPTS: 5,
  LOGIN_LOCKOUT_SECONDS: 15 * 60,
  OTP_TTL_SECONDS: 10 * 60,
  OTP_COOLDOWN_SECONDS: 60,
  OTP_MAX_ATTEMPTS: 5,
  /** Cap on OTP emails issued account-wide per hour — an email-bomb brake. */
  OTP_GLOBAL_PER_HOUR: 30,
} as const;

// --- KV keys. Prefixed so the namespace stays readable. ---
export const kLoginAttempts = (email: string) => `login:${email.toLowerCase()}`;
const kOtp = (email: string) => `otp:${email.toLowerCase()}`;
const kOtpCooldown = (email: string) => `otpcd:${email.toLowerCase()}`;
const kOtpGlobal = () => `otpglobal:${new Date().toISOString().slice(0, 13)}`; // per hour

interface OtpRecord {
  code: string;
  attempts: number;
}

/**
 * A member row plus the roles and permissions they hold right now.
 *
 * Read fresh on every request rather than baked into the token, so a role
 * change takes effect on the very next call without logging anyone out.
 */
export async function loadMe(db: D1Database, row: MemberRow): Promise<Me> {
  const { roles, permissions } = await accessOf(db, row.id);
  return { ...toMember(row, roles), permissions };
}

/** Resolves a Bearer token to a member, checking revocation against the DB. */
export async function requireSession(env: Env, token: string | null): Promise<Me> {
  if (!token) throw unauthorized('AUTH_INVALID');
  const payload = await verifyToken(env.AUTH_SECRET, token);

  // One round trip to D1 for the member and their access (Plan AE 3.1): this runs on every request,
  // polls included. The access rows are read before the checks below and thrown away if they fail.
  const [auth, access] = await env.DB.batch<MemberRow | AccessRow>([sessionRowStatement(env.DB, payload.memberId), accessStatement(env.DB, payload.memberId)]);
  const row = (auth?.results[0] as MemberRow | undefined) ?? null;
  if (!row) throw unauthorized('AUTH_INVALID');
  // The version check is the revocation half: bumping token_version (which a
  // password change does) invalidates every token already issued.
  if (row.token_version !== payload.v) throw unauthorized('AUTH_EXPIRED');
  if (row.active !== 1) throw unauthorized('ACCOUNT_INACTIVE');

  const { roles, permissions } = accessFromRows((access?.results ?? []) as AccessRow[]);
  return { ...toMember(row, roles), permissions };
}

/**
 * The token carries identity and a revocation version, nothing about access.
 * Tokens issued before RBAC also carry a `role`; it is ignored.
 */
export async function issueSession(env: Env, memberId: number): Promise<string> {
  const row = await getAuthRowById(env.DB, memberId);
  return signToken(env.AUTH_SECRET, { memberId, v: row?.token_version ?? 1 });
}

export async function login(env: Env, email: string, password: string): Promise<Omit<Session, 'appData'>> {
  if (!isEmail(email)) throw badRequest('LOGIN_FAILED');

  const attemptsKey = kLoginAttempts(email);
  const attempts = Number((await env.CACHE.get(attemptsKey)) ?? 0);
  if (attempts >= AUTH.LOGIN_MAX_ATTEMPTS) throw tooManyRequests('LOGIN_LOCKED', email);

  const row = await getAuthRowByEmail(env.DB, email);

  // Verify even when the row is missing, against a dummy hash, so a wrong
  // email and a wrong password take the same time. Otherwise the response
  // latency tells an attacker which emails are registered.
  const ok = row
    ? await verifyPassword(password, row.password_hash)
    : (await verifyPassword(password, null), false);

  if (!row || !ok) {
    await env.CACHE.put(attemptsKey, String(attempts + 1), { expirationTtl: AUTH.LOGIN_LOCKOUT_SECONDS });
    if (row && !row.password_hash) throw new AppError('NO_PASSWORD_SET', 401, email);
    // The email is the point of this log line: five of these for one address
    // is someone guessing, five for five addresses is someone scanning.
    throw unauthorized('LOGIN_FAILED', `attempt ${attempts + 1}/${AUTH.LOGIN_MAX_ATTEMPTS} · ${email}`);
  }

  if (row.active !== 1) throw unauthorized('ACCOUNT_INACTIVE', email);

  await env.CACHE.delete(attemptsKey);

  // Opportunistic upgrade: the password is in hand exactly once per login, so
  // this is the only moment an old hash can be replaced.
  if (needsRehash(row.password_hash)) {
    const upgraded = await hashPassword(password);
    await env.DB.prepare('UPDATE members SET password_hash = ? WHERE id = ?').bind(upgraded, row.id).run();
  }

  await logEvent(env.DB, 'INFO', 'LOGIN', row.email, row.full_name);
  return { token: await issueSession(env, row.id), profile: await loadMe(env.DB, row) };
}

export async function requestPasswordCode(env: Env, email: string): Promise<{ success: true }> {
  if (!isEmail(email)) throw badRequest('Email không hợp lệ.');

  if (await env.CACHE.get(kOtpCooldown(email))) throw tooManyRequests('OTP_COOLDOWN', email);

  const globalKey = kOtpGlobal();
  const issued = Number((await env.CACHE.get(globalKey)) ?? 0);
  // Account-wide cap hit: this is an email-bomb attempt, not a user mistake.
  if (issued >= AUTH.OTP_GLOBAL_PER_HOUR) throw tooManyRequests('OTP_COOLDOWN', `global cap ${issued} · ${email}`);

  const row = await getAuthRowByEmail(env.DB, email);

  // Always answer as though it worked. Saying "no such email" would turn this
  // endpoint into a membership oracle.
  if (!row || row.active !== 1) return { success: true };

  const code = secureOtpCode();
  const record: OtpRecord = { code, attempts: 0 };
  await env.CACHE.put(kOtp(email), JSON.stringify(record), { expirationTtl: AUTH.OTP_TTL_SECONDS });
  await env.CACHE.put(kOtpCooldown(email), '1', { expirationTtl: AUTH.OTP_COOLDOWN_SECONDS });
  await env.CACHE.put(globalKey, String(issued + 1), { expirationTtl: 3600 });

  // Import late to keep the auth module free of mail dependencies.
  const { sendOtpEmail } = await import('../mail/send');
  await sendOtpEmail(env, row.email, code);

  await logEvent(env.DB, 'INFO', 'OTP_REQUEST', row.email, row.full_name);
  return { success: true };
}

export async function setPasswordWithCode(
  env: Env,
  email: string,
  code: string,
  newPassword: string,
): Promise<Omit<Session, 'appData'>> {
  if (newPassword.length < AUTH.MIN_PASSWORD_LENGTH) throw badRequest('WEAK_PASSWORD');

  const raw = await env.CACHE.get(kOtp(email));
  if (!raw) throw badRequest('OTP_EXPIRED');

  const record = JSON.parse(raw) as OtpRecord;
  if (record.attempts >= AUTH.OTP_MAX_ATTEMPTS) {
    await env.CACHE.delete(kOtp(email));
    throw tooManyRequests('OTP_LOCKED');
  }

  if (record.code !== String(code).trim()) {
    record.attempts += 1;
    await env.CACHE.put(kOtp(email), JSON.stringify(record), { expirationTtl: AUTH.OTP_TTL_SECONDS });
    throw badRequest('OTP_INVALID');
  }

  const row = await getAuthRowByEmail(env.DB, email);
  if (!row || row.active !== 1) throw unauthorized('LOGIN_FAILED');

  await env.CACHE.delete(kOtp(email));
  await env.CACHE.delete(kLoginAttempts(email));

  // Bump the version in the same statement that sets the password: any token
  // issued before this moment stops working, which is the point.
  await env.DB.prepare('UPDATE members SET password_hash = ?, token_version = token_version + 1 WHERE id = ?')
    .bind(await hashPassword(newPassword), row.id)
    .run();

  await logEvent(env.DB, 'INFO', 'PASSWORD_SET', row.email, row.full_name);
  return { token: await issueSession(env, row.id), profile: await loadMe(env.DB, row) };
}

export async function changePassword(
  env: Env,
  member: Me,
  oldPassword: string,
  newPassword: string,
): Promise<{ success: true; token: string }> {
  if (newPassword.length < AUTH.MIN_PASSWORD_LENGTH) throw badRequest('WEAK_PASSWORD');

  const row = await getAuthRowById(env.DB, Number(member.memberId));
  if (!row) throw unauthorized('AUTH_INVALID');
  if (!(await verifyPassword(oldPassword, row.password_hash))) throw badRequest('WRONG_PASSWORD');

  await env.DB.prepare('UPDATE members SET password_hash = ?, token_version = token_version + 1 WHERE id = ?')
    .bind(await hashPassword(newPassword), row.id)
    .run();

  await logEvent(env.DB, 'INFO', 'PASSWORD_CHANGE', row.email, row.full_name);

  // The caller's own token was just revoked, so hand back a fresh one or they
  // would be logged out by their own password change.
  return { success: true, token: await issueSession(env, row.id) };
}
