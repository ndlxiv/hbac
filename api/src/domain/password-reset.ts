import { type Me, type PasswordResetRound, type Session } from '@hbac/contract';
import { getConfigValue } from '../db/config';
import { logEvent } from '../db/log';
import { getAuthRowById } from '../db/members';
import type { Env } from '../env';
import { hashPassword } from '../lib/crypto';
import { badRequest, unauthorized } from '../lib/errors';
import { kickFromTasks } from '../live/task-push';
import { issueSession, kLoginAttempts, loadMe } from './auth';
import { assertMayManageMember } from './roles';

/**
 * Password-reset links (Plan AG): an administrator sends a member a link, the
 * member types a new password twice and is signed in.
 *
 * The link is the credential, so it is short-lived (15 minutes), used once,
 * and only its hash is stored: someone reading KV cannot use a link. Sending a
 * new link voids the previous one, and a password change in between (token
 * version bumped) voids it too.
 */

export const RESET = {
  TTL_SECONDS: 15 * 60,
  /** One mail per member per minute, whoever presses the button. */
  COOLDOWN_SECONDS: 60,
  /** Members per call: one mail is a subrequest, and a Worker call has 50. */
  PER_CALL: 15,
  MIN_PASSWORD_LENGTH: 8,
} as const;

const kLink = (hash: string) => `pwreset:${hash}`;
const kLatest = (memberId: number) => `pwreset-of:${memberId}`;
const kCooldown = (memberId: number) => `pwresetcd:${memberId}`;

interface LinkRecord {
  memberId: number;
  /** token_version when the link was made: a password change since makes it void. */
  v: number;
  /** Older links without a timestamp still expire via their KV TTL. */
  expiresAt?: number;
}

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function hashToken(token: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)));
  return [...digest].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Where the mail's button goes: the sign-in page of this deployment, which opens the new-password form. */
export function resetLink(appUrl: string, token: string): string {
  return `${String(appUrl ?? '').replace(/\/+$/, '')}/login?reset=${token}`;
}

/**
 * Sends links to up to 15 members. Each is checked on its own (the escalation
 * guard, locked, no email, sent a minute ago); one refusal never stops the
 * others. A quota error stops the round: the rest are reported as not tried.
 */
export async function sendPasswordResetLinks(env: Env, actor: Me, memberIds: unknown): Promise<PasswordResetRound> {
  const ids = [...new Set((Array.isArray(memberIds) ? memberIds : []).map((x) => String(x)))];
  if (ids.length === 0) throw badRequest('Chưa chọn thành viên.');
  if (ids.length > RESET.PER_CALL) throw badRequest(`Tối đa ${RESET.PER_CALL} người mỗi lần.`);

  const { clubName, openMailSession } = await import('../mail/send');
  const { templates } = await import('../mail/templates');
  const [club, appUrl] = await Promise.all([clubName(env), getConfigValue(env.DB, 'PUBLIC_APP_URL', '')]);
  if (!appUrl) throw badRequest('Chưa đặt địa chỉ website (Cài đặt → Hệ thống), nên không tạo được liên kết.');

  const results: PasswordResetRound['results'] = [];
  let quotaHit = false;
  const session = await openMailSession(env);
  try {
    for (const memberId of ids) {
      if (quotaHit) {
        results.push({ memberId, ok: false, error: 'Chưa gửi: hết hạn mức gửi mail.' });
        continue;
      }
      const id = Number(memberId);
      try {
        await assertMayManageMember(env, actor, id);
        const row = await getAuthRowById(env.DB, id);
        if (!row) throw badRequest('Không tìm thấy thành viên.');
        if (!row.email) throw badRequest('Chưa có email.');
        if (row.active !== 1) throw badRequest('Tài khoản đang bị khoá.');
        if (await env.CACHE.get(kCooldown(id))) throw badRequest('Vừa gửi, đợi 1 phút rồi gửi lại.');

        const token = newToken();
        const hash = await hashToken(token);
        const previous = await env.CACHE.get(kLatest(id));
        if (previous) await env.CACHE.delete(kLink(previous));
        const record: LinkRecord = { memberId: id, v: row.token_version, expiresAt: Date.now() + RESET.TTL_SECONDS * 1000 };
        await env.CACHE.put(kLink(hash), JSON.stringify(record), { expirationTtl: RESET.TTL_SECONDS });
        await env.CACHE.put(kLatest(id), hash, { expirationTtl: RESET.TTL_SECONDS });
        await env.CACHE.put(kCooldown(id), '1', { expirationTtl: RESET.COOLDOWN_SECONDS });

        const { subject, html } = templates.passwordReset(
          { fullName: row.full_name, email: row.email, link: resetLink(appUrl, token), minutes: RESET.TTL_SECONDS / 60, appUrl },
          club,
        );
        const out = await session.send({ to: row.email, subject, html });
        if (!out.ok) {
          // A link nobody received should not stay usable, nor block a retry for a minute.
          await Promise.all([env.CACHE.delete(kLink(hash)), env.CACHE.delete(kLatest(id)), env.CACHE.delete(kCooldown(id))]);
          quotaHit = out.quotaExceeded;
          throw badRequest(out.quotaExceeded ? 'Hết hạn mức gửi mail.' : `Không gửi được mail: ${out.error}`);
        }
        await logEvent(env.DB, 'INFO', 'PASSWORD_RESET_SENT', row.email, actor.fullName);
        results.push({ memberId, ok: true });
      } catch (e) {
        results.push({ memberId, ok: false, error: e instanceof Error ? e.message : String(e) });
      }
    }
  } finally {
    await session.close();
  }
  return { results, quotaHit };
}

/**
 * The public end of a link: a new password, then a session. Reads KV by the
 * link's hash and the member's row by id; answers the same for a link that
 * never existed, expired, was used, or was replaced.
 */
export async function resetPasswordWithLink(env: Env, token: string, newPassword: string): Promise<Omit<Session, 'appData'>> {
  if (newPassword.length < RESET.MIN_PASSWORD_LENGTH) throw badRequest('WEAK_PASSWORD');
  const clean = String(token ?? '').trim();
  if (!TOKEN_PATTERN.test(clean)) throw badRequest('RESET_LINK_INVALID');

  const hash = await hashToken(clean);
  const raw = await env.CACHE.get(kLink(hash));
  if (!raw) throw badRequest('RESET_LINK_INVALID');
  const record = JSON.parse(raw) as LinkRecord;

  const [row, latest] = await Promise.all([getAuthRowById(env.DB, record.memberId), env.CACHE.get(kLatest(record.memberId))]);
  // Replaced by a newer link, or the password changed since (D1 is the consistent check: KV deletes can lag).
  if (!row || latest !== hash || row.token_version !== record.v || (record.expiresAt !== undefined && record.expiresAt <= Date.now())) {
    throw badRequest('RESET_LINK_INVALID');
  }
  if (row.active !== 1) throw unauthorized('ACCOUNT_INACTIVE');

  const passwordHash = await hashPassword(newPassword);
  if ((await env.CACHE.get(kLatest(row.id))) !== hash || (record.expiresAt !== undefined && record.expiresAt <= Date.now())) {
    throw badRequest('RESET_LINK_INVALID');
  }
  // The version bump in the same statement is what makes the link single-use even where a KV delete has not arrived yet.
  const done = await env.DB.prepare(
    'UPDATE members SET password_hash = ?, token_version = token_version + 1 WHERE id = ? AND token_version = ? AND active = 1',
  )
    .bind(passwordHash, row.id, record.v)
    .run();
  if (!done.meta.changes) throw badRequest('RESET_LINK_INVALID');

  // Only remove this link's key. The latest pointer may already belong to another issuance.
  await Promise.allSettled([kickFromTasks(env, [row.id]), env.CACHE.delete(kLink(hash)), env.CACHE.delete(kLoginAttempts(row.email))]);
  await logEvent(env.DB, 'INFO', 'PASSWORD_RESET_LINK', row.email, row.full_name);
  return { token: await issueSession(env, row.id, record.v + 1), profile: await loadMe(env.DB, row) };
}
