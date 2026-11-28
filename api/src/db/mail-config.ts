import { isMailAccountNo, vnStamp, type MailAccountNo, type MailProviderName, type MailSettings, type MailSettingsInput } from '@hbac/contract';
import type { Env } from '../env';
import { normaliseSmtpPassword } from '../domain/settings';
import { badRequest, fieldError } from '../lib/errors';
import { getConfigValue, loadConfig, setConfigValue } from './config';

/**
 * Mail configuration.
 *
 * Deliberately NOT part of `getSettings`: that payload goes to every signed-in
 * member, and the sending account is not theirs to see. These are read through
 * an admin-only endpoint instead.
 *
 * Account settings live in mail_accounts. Deployment secrets can still supply account 1.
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
 * Account n keeps the same keys with "_n" at the end (the second one since Plan CG 3, additional legacy accounts since
 * Plan CL 1); the daily budget is MAIL_DAILY_BUDGET, MAIL_DAILY_BUDGET_2, … Only account 1 falls back to the deployment
 * secrets. Legacy keys also support installations before their first account save.
 */
export const accountKey = (account: MailAccountNo, key: string): string => (account === 1 ? key : `${key}_${account}`);
/** The club's order of its accounts (Plan CL 1): numbers joined by commas, the first being the main one. */
export const ORDER_KEY = 'MAIL_ACCOUNTS';
const ACCOUNT_COLUMNS = {
  MAIL_PROVIDER: 'provider', MAIL_FROM_ADDRESS: 'from_address', MAIL_FROM_NAME: 'from_name',
  SMTP_HOST: 'smtp_host', SMTP_PORT: 'smtp_port', SMTP_USER: 'smtp_user',
  SMTP_PASSWORD_ENC: 'smtp_password_enc', RESEND_API_KEY_ENC: 'resend_api_key_enc', MAIL_DAILY_BUDGET: 'daily_budget',
} as const;
type AccountKey = keyof typeof ACCOUNT_COLUMNS;
type AccountRow = Record<(typeof ACCOUNT_COLUMNS)[AccountKey], string> & { id: number; enabled: number };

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
  enabled: boolean;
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

async function resolveAccount(env: Env, account: MailAccountNo, cfg: Map<string, string>, row: AccountRow | undefined): Promise<ResolvedMailConfig> {
  const fromDb = (key: AccountKey) => (row ? row[ACCOUNT_COLUMNS[key]] : cfg.get(accountKey(account, key)))?.trim() ?? '';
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
  const budget = Math.floor(Number(fromDb('MAIL_DAILY_BUDGET') || DEFAULT_DAILY_BUDGET));
  return {
    account,
    configured: Boolean(fromAddress),
    enabled: row ? row.enabled !== 0 : cfg.get(`MAIL_ACCOUNT_ENABLED_${account}`) !== '0',
    dailyBudget: budget > 0 ? budget : DEFAULT_DAILY_BUDGET,
    provider: provider === 'resend' || provider === 'cloudflare' ? provider : 'smtp',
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

export async function resolveMailConfig(env: Env, account: MailAccountNo = 1): Promise<ResolvedMailConfig> {
  const [cfg, row] = await Promise.all([
    loadConfig(env.DB), env.DB.prepare('SELECT * FROM mail_accounts WHERE id = ?').bind(account).first<AccountRow>(),
  ]);
  return resolveAccount(env, account, cfg, row ?? undefined);
}

/** The stored order, read: known numbers once each, then any account set up but missing from it (set up before it existed). */
export function parseOrder(stored: string, configured: readonly MailAccountNo[]): MailAccountNo[] {
  const listed = [...new Set(stored.split(',').map((x) => Number(x.trim())))].filter((n) => isMailAccountNo(n) && configured.includes(n));
  return [...listed, ...configured.filter((n) => !listed.includes(n)).sort((a, b) => a - b)];
}

/** Every account set up, in the club's order (the main one first). Account 1 always stands, set up or not: it is the fallback. */
export async function sendingAccounts(env: Env, includeDisabled = false): Promise<ResolvedMailConfig[]> {
  const [cfg, table] = await Promise.all([loadConfig(env.DB), env.DB.prepare('SELECT * FROM mail_accounts').all<AccountRow>()]);
  const rows = new Map(table.results.map((r) => [r.id, r]));
  const ids = new Set([1, ...rows.keys()]);
  for (const key of cfg.keys()) {
    const legacy = /^MAIL_FROM_ADDRESS_(\d+)$/.exec(key);
    if (legacy && isMailAccountNo(Number(legacy[1]))) ids.add(Number(legacy[1]));
  }
  const all = await Promise.all([...ids].map((id) => resolveAccount(env, id, cfg, rows.get(id))));
  const set = all.filter((a) => (a.configured || a.account === 1) && (includeDisabled || a.enabled));
  const order = parseOrder(cfg.get(ORDER_KEY) ?? '', set.map((a) => a.account));
  return order.map((n) => set.find((a) => a.account === n)!);
}

/** Resolve an account ID from a route parameter, defaulting to account 1. */
export const accountNo = (raw: unknown): MailAccountNo => (isMailAccountNo(Number(raw)) ? Number(raw) : 1);

/** The accounts as Cài đặt → Email lists them (Plan CL 1): in order, with the next free number for "Thêm tài khoản". */
export async function listMailAccounts(env: Env): Promise<{ accounts: Array<{ account: MailAccountNo; fromAddress: string; configured: boolean; enabled: boolean }>; next: MailAccountNo | null }> {
  const accounts = await sendingAccounts(env, true);
  const used = new Set(accounts.map((a) => a.account));
  let next = 2;
  while (used.has(next)) next += 1;
  return { accounts: accounts.map((a) => ({ account: a.account, fromAddress: a.fromAddress, configured: a.configured, enabled: a.enabled })), next };
}

/** The club's order of its accounts: every account set up, once each; the first is the main one. */
export async function setMailAccountOrder(env: Env, order: unknown): Promise<{ success: true }> {
  const set = (await sendingAccounts(env, true)).map((a) => a.account);
  const asked = Array.isArray(order) ? order.map(Number) : [];
  if (asked.length !== set.length || set.some((n) => !asked.includes(n))) throw badRequest('Thứ tự phải gồm đủ mọi tài khoản đang cài, mỗi tài khoản một lần.');
  await setConfigValue(env.DB, ORDER_KEY, asked.join(','));
  return { success: true };
}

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
    enabled: c.enabled,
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

  const provider: MailProviderName = input.provider === 'resend' || input.provider === 'cloudflare' ? input.provider : 'smtp';

  const fromAddress = String(input.fromAddress ?? '').trim();
  if (!EMAIL.test(fromAddress)) throw fieldError('fromAddress', 'Địa chỉ gửi không hợp lệ.');

  const fromName = String(input.fromName ?? '').replace(/\s+/g, ' ').trim();
  if (!fromName) throw fieldError('fromName', 'Thiếu tên người gửi.');

  const writes: Array<[AccountKey, string]> = [
    [MAIL_KEYS.provider, provider],
    [MAIL_KEYS.fromAddress, fromAddress],
    [MAIL_KEYS.fromName, fromName],
  ];
  if (input.dailyBudget !== undefined) {
    const budget = Math.floor(Number(input.dailyBudget));
    if (!Number.isFinite(budget) || budget < 1 || budget > 100_000) throw fieldError('dailyBudget', 'Hạn mức mỗi ngày là một số từ 1.');
    writes.push(['MAIL_DAILY_BUDGET', String(budget)]);
  }

  if (provider === 'smtp') {
    const host = String(input.smtpHost ?? '').trim();
    const port = Number(input.smtpPort);
    if (!host) throw fieldError('smtpHost', 'Thiếu máy chủ SMTP.');
    // Cloudflare blocks outbound 25 outright; saying so here is more useful
    // than letting the send fail later with a connection error.
    if (port === 25) throw fieldError('smtpPort', 'Cloudflare chặn cổng 25. Dùng 465 (khuyến nghị) hoặc 587.');
    if (!Number.isFinite(port) || port <= 0 || port > 65535) throw fieldError('smtpPort', 'Cổng SMTP không hợp lệ.');

    writes.push([MAIL_KEYS.smtpHost, host], [MAIL_KEYS.smtpPort, String(port)], [MAIL_KEYS.smtpUser, String(input.smtpUser ?? '').trim()]);
  }

  const { encryptSecret } = await import('../lib/config-secrets');

  // An omitted secret keeps what is stored; an explicit empty string clears it.
  // Without that distinction the form would wipe the password every time an
  // admin edited the sender name.
  if (input.smtpPassword !== undefined) {
    const password = normaliseSmtpPassword(String(input.smtpHost ?? ''), input.smtpPassword);
    writes.push([MAIL_KEYS.smtpPassword, password ? await encryptSecret(env, password) : '']);
  }
  if (input.resendApiKey !== undefined) {
    writes.push([MAIL_KEYS.resendApiKey, input.resendApiKey ? await encryptSecret(env, input.resendApiKey) : '']);
  }

  const cfg = await loadConfig(env.DB);
  const supplied = new Map(writes);
  const keys = Object.keys(ACCOUNT_COLUMNS) as AccountKey[];
  const columns = keys.map((k) => ACCOUNT_COLUMNS[k]);
  const update = writes.map(([k]) => `${ACCOUNT_COLUMNS[k]} = excluded.${ACCOUNT_COLUMNS[k]}`);
  if (input.enabled !== undefined) update.push('enabled = excluded.enabled');
  await env.DB.prepare(
    `INSERT INTO mail_accounts (id, enabled, ${columns.join(', ')}) VALUES (?, ?, ${keys.map(() => '?').join(', ')})
     ON CONFLICT(id) DO UPDATE SET ${update.join(', ')}`,
  ).bind(account, (input.enabled ?? (cfg.get(`MAIL_ACCOUNT_ENABLED_${account}`) !== '0')) ? 1 : 0, ...keys.map((k) => supplied.get(k) ?? cfg.get(accountKey(account, k)) ?? '')).run();
  // A new account joins the end of the club's order (Plan CL 1).
  const order = parseOrder(await getConfigValue(env.DB, ORDER_KEY, ''), (await sendingAccounts(env, true)).map((a) => a.account));
  await setConfigValue(env.DB, ORDER_KEY, order.join(','));
  if (account === 1 && (input.replyInbox !== undefined || input.replyForwardTo !== undefined)) {
    const { saveReplySettings } = await import('../domain/mail-replies');
    await saveReplySettings(env, input.replyInbox, input.replyForwardTo);
  }

  return { success: true };
}

/**
 * Takes an account away (Plan CG 3, any but account 1 since Plan CL 1): its keys emptied, out of the order. Account 1
 * stays, since the deployment secrets stand behind it; another account can go before it in the order instead.
 */
export async function removeMailAccount(env: Env, account: unknown): Promise<{ success: true }> {
  const n = Number(account);
  if (!isMailAccountNo(n) || n === 1) throw badRequest('Tài khoản đầu tiên không bỏ được; đổi thứ tự để tài khoản khác gửi trước.');
  const keys = [...Object.keys(ACCOUNT_COLUMNS).map((k) => accountKey(n, k)), `MAIL_ACCOUNT_ENABLED_${n}`];
  await env.DB.batch([
    env.DB.prepare('DELETE FROM mail_accounts WHERE id = ?').bind(n),
    env.DB.prepare("DELETE FROM system_config WHERE key IN (SELECT value FROM json_each(?))").bind(JSON.stringify(keys)),
  ]);
  const order = parseOrder(await getConfigValue(env.DB, ORDER_KEY, ''), (await sendingAccounts(env, true)).map((a) => a.account));
  await setConfigValue(env.DB, ORDER_KEY, order.join(','));
  return { success: true };
}
