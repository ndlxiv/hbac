import { vnStamp, type MailAccountNo, type MailProviderName, type MailSettings, type MailSettingsInput } from '@hbac/contract';
import type { Env } from '../env';
import { normaliseSmtpPassword } from '../domain/settings';
import { badRequest } from '../lib/errors';
import { getConfigValue, loadConfig, setConfigValue } from './config';

/**
 * Mail configuration.
 *
 * Deliberately NOT part of `getSettings`: that payload goes to every signed-in
 * member, and the sending account is not theirs to see. These are read through
 * an admin-only endpoint instead.
 *
 * Values live in `system_config` so an admin can change provider without a
 * deploy. When a key is absent the deployment secret is used, so an existing
 * installation keeps working until someone saves the form.
 */

export const MAIL_KEYS = {
  provider: 'MAIL_PROVIDER',
  fromAddress: 'MAIL_FROM_ADDRESS',
  fromName: 'MAIL_FROM_NAME',
  smtpHost: 'SMTP_HOST',
  smtpPort: 'SMTP_PORT',
  smtpUser: 'SMTP_USER',
  smtpPassword: 'SMTP_PASSWORD_ENC',
  resendApiKey: 'RESEND_API_KEY_ENC',
} as const;

/**
 * Mails an account may send in a rolling 24 hours unless set: Gmail's own limit (Plan CH, 27/11/2026). Only mail sent
 * from the web is counted (decided then: mail sent by hand from Gmail need not be), so nothing is kept back for it.
 */
export const DEFAULT_DAILY_BUDGET = 500;

/**
 * The second account (Plan CG 3) keeps the same keys with "_2" at the end; the daily budget is MAIL_DAILY_BUDGET
 * and MAIL_DAILY_BUDGET_2. Only the first falls back to the deployment secrets.
 */
export const accountKey = (account: MailAccountNo, key: string): string => (account === 1 ? key : `${key}_2`);
export const budgetKey = (account: MailAccountNo): string => accountKey(account, 'MAIL_DAILY_BUDGET');

/** An account held after its provider answered with a limit (Plan CG 3): the others go on sending. */
export const accountPauseKey = (account: MailAccountNo): string => `mail:account-paused:${account}`;

/** The first hour still inside a rolling 24 hours, as stored. */
export const dayStart = (nowMs: number = Date.now()): string => `${vnStamp(nowMs - 24 * 3_600_000).slice(0, 13)}:00:00`;

/** Resolved values the mail layer actually sends with. */
export interface ResolvedMailConfig {
  account: MailAccountNo;
  /** A sending address is known (account 1: saved or from the secrets; account 2: saved). */
  configured: boolean;
  dailyBudget: number;
  provider: MailProviderName;
  fromAddress: string;
  fromName: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPassword: string;
  resendApiKey: string;
  usingEnvFallback: boolean;
}

export async function resolveMailConfig(env: Env, account: MailAccountNo = 1): Promise<ResolvedMailConfig> {
  const cfg = await loadConfig(env.DB);
  const fromDb = (key: string) => cfg.get(accountKey(account, key))?.trim() ?? '';
  // The deployment secrets stand in for the first account only.
  const secret = (v: string | undefined) => (account === 1 ? (v ?? '') : '');

  // Decryption lives in lib/config-secrets; imported late so this module stays
  // usable in tests that do not set an encryption key.
  const { decryptSecret } = await import('../lib/config-secrets');

  const storedPassword = fromDb(MAIL_KEYS.smtpPassword);
  const storedApiKey = fromDb(MAIL_KEYS.resendApiKey);

  // "Configured here" means a sending address was saved through the screen.
  const usingEnvFallback = !fromDb(MAIL_KEYS.fromAddress);

  const provider = (fromDb(MAIL_KEYS.provider) || 'smtp') as MailProviderName;

  const fromAddress = fromDb(MAIL_KEYS.fromAddress) || secret(env.MAIL_FROM);
  const budget = Math.floor(Number(cfg.get(budgetKey(account)) ?? DEFAULT_DAILY_BUDGET));
  return {
    account,
    configured: Boolean(fromAddress),
    dailyBudget: budget > 0 ? budget : DEFAULT_DAILY_BUDGET,
    provider: provider === 'resend' ? 'resend' : 'smtp',
    fromAddress,
    fromName: fromDb(MAIL_KEYS.fromName) || cfg.get('CLUB_NAME') || 'HBAC',
    smtpHost: fromDb(MAIL_KEYS.smtpHost) || secret(env.SMTP_HOST),
    smtpPort: Number(fromDb(MAIL_KEYS.smtpPort) || secret(env.SMTP_PORT) || 465),
    smtpUser: fromDb(MAIL_KEYS.smtpUser) || secret(env.SMTP_USER),
    smtpPassword: storedPassword ? await decryptSecret(env, storedPassword) : secret(env.SMTP_PASS),
    resendApiKey: storedApiKey ? await decryptSecret(env, storedApiKey) : secret(env.RESEND_API_KEY),
    usingEnvFallback: account === 1 && usingEnvFallback,
  };
}

/** Both accounts, the main one first; the second only once it has a sending address. */
export async function sendingAccounts(env: Env): Promise<ResolvedMailConfig[]> {
  const [one, two] = await Promise.all([resolveMailConfig(env, 1), resolveMailConfig(env, 2)]);
  return two.configured ? [one, two] : [one];
}

export const accountNo = (raw: unknown): MailAccountNo => (Number(raw) === 2 ? 2 : 1);

/** The admin-visible view. Secrets collapse to a boolean. */
export async function getMailSettings(env: Env, account: unknown = 1): Promise<MailSettings> {
  const c = await resolveMailConfig(env, accountNo(account));
  // Plan CG 7: where replies arrive, on the main account's page.
  const replies = c.account === 1
    ? { replyInbox: (await getConfigValue(env.DB, 'MAIL_REPLY_INBOX', '')).trim(), replyForwardTo: (await getConfigValue(env.DB, 'MAIL_REPLY_FORWARD_TO', '')).trim() }
    : {};
  return {
    ...replies,
    account: c.account,
    configured: c.configured,
    dailyBudget: c.dailyBudget,
    provider: c.provider,
    fromAddress: c.fromAddress,
    fromName: c.fromName,
    smtpHost: c.smtpHost,
    smtpPort: c.smtpPort,
    smtpUser: c.smtpUser,
    hasPassword: Boolean(c.smtpPassword),
    hasApiKey: Boolean(c.resendApiKey),
    usingEnvFallback: c.usingEnvFallback,
  };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function updateMailSettings(env: Env, input: MailSettingsInput): Promise<{ success: true }> {
  const account = accountNo(input.account);
  const key = (k: string) => accountKey(account, k);
  const provider: MailProviderName = input.provider === 'resend' ? 'resend' : 'smtp';

  const fromAddress = String(input.fromAddress ?? '').trim();
  if (!EMAIL.test(fromAddress)) throw badRequest('Địa chỉ gửi không hợp lệ.');

  const fromName = String(input.fromName ?? '').replace(/\s+/g, ' ').trim();
  if (!fromName) throw badRequest('Thiếu tên người gửi.');

  const writes: Array<[string, string]> = [
    [key(MAIL_KEYS.provider), provider],
    [key(MAIL_KEYS.fromAddress), fromAddress],
    [key(MAIL_KEYS.fromName), fromName],
  ];
  if (input.dailyBudget !== undefined) {
    const budget = Math.floor(Number(input.dailyBudget));
    if (!Number.isFinite(budget) || budget < 1 || budget > 100_000) throw badRequest('Hạn mức mỗi ngày là một số từ 1.');
    writes.push([budgetKey(account), String(budget)]);
  }

  if (provider === 'smtp') {
    const host = String(input.smtpHost ?? '').trim();
    const port = Number(input.smtpPort);
    if (!host) throw badRequest('Thiếu máy chủ SMTP.');
    // Cloudflare blocks outbound 25 outright; saying so here is more useful
    // than letting the send fail later with a connection error.
    if (port === 25) throw badRequest('Cloudflare chặn cổng 25. Dùng 465 (khuyến nghị) hoặc 587.');
    if (!Number.isFinite(port) || port <= 0 || port > 65535) throw badRequest('Cổng SMTP không hợp lệ.');

    writes.push([key(MAIL_KEYS.smtpHost), host], [key(MAIL_KEYS.smtpPort), String(port)], [key(MAIL_KEYS.smtpUser), String(input.smtpUser ?? '').trim()]);
  }

  const { encryptSecret } = await import('../lib/config-secrets');

  // An omitted secret keeps what is stored; an explicit empty string clears it.
  // Without that distinction the form would wipe the password every time an
  // admin edited the sender name.
  if (input.smtpPassword !== undefined) {
    const password = normaliseSmtpPassword(String(input.smtpHost ?? ''), input.smtpPassword);
    writes.push([key(MAIL_KEYS.smtpPassword), password ? await encryptSecret(env, password) : '']);
  }
  if (input.resendApiKey !== undefined) {
    writes.push([key(MAIL_KEYS.resendApiKey), input.resendApiKey ? await encryptSecret(env, input.resendApiKey) : '']);
  }

  for (const [key, value] of writes) await setConfigValue(env.DB, key, value);
  if (account === 1 && (input.replyInbox !== undefined || input.replyForwardTo !== undefined)) {
    const { saveReplySettings } = await import('../domain/mail-replies');
    await saveReplySettings(env, input.replyInbox, input.replyForwardTo);
  }

  return { success: true };
}

/** Takes the second account away (Plan CG 3): its keys emptied, so the queue sends from the first alone again. */
export async function removeMailAccount(env: Env, account: unknown): Promise<{ success: true }> {
  if (accountNo(account) !== 2) throw badRequest('Chỉ bỏ được tài khoản dự phòng.');
  for (const k of [...Object.values(MAIL_KEYS), 'MAIL_DAILY_BUDGET']) await setConfigValue(env.DB, accountKey(2, k), '');
  return { success: true };
}
