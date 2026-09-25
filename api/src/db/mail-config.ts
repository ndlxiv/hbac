import type { MailProviderName, MailSettings, MailSettingsInput } from '@hbac/contract';
import type { Env } from '../env';
import { normaliseSmtpPassword } from '../domain/settings';
import { badRequest } from '../lib/errors';
import { loadConfig, setConfigValue } from './config';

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

/** Resolved values the mail layer actually sends with. */
export interface ResolvedMailConfig {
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

export async function resolveMailConfig(env: Env): Promise<ResolvedMailConfig> {
  const cfg = await loadConfig(env.DB);
  const fromDb = (key: string) => cfg.get(key)?.trim() ?? '';

  // Decryption lives in lib/config-secrets; imported late so this module stays
  // usable in tests that do not set an encryption key.
  const { decryptSecret } = await import('../lib/config-secrets');

  const storedPassword = fromDb(MAIL_KEYS.smtpPassword);
  const storedApiKey = fromDb(MAIL_KEYS.resendApiKey);

  // "Configured here" means a sending address was saved through the screen.
  const usingEnvFallback = !fromDb(MAIL_KEYS.fromAddress);

  const provider = (fromDb(MAIL_KEYS.provider) || 'smtp') as MailProviderName;

  return {
    provider: provider === 'resend' ? 'resend' : 'smtp',
    fromAddress: fromDb(MAIL_KEYS.fromAddress) || env.MAIL_FROM || '',
    fromName: fromDb(MAIL_KEYS.fromName) || cfg.get('CLUB_NAME') || 'HBAC',
    smtpHost: fromDb(MAIL_KEYS.smtpHost) || env.SMTP_HOST || '',
    smtpPort: Number(fromDb(MAIL_KEYS.smtpPort) || env.SMTP_PORT || 465),
    smtpUser: fromDb(MAIL_KEYS.smtpUser) || env.SMTP_USER || '',
    smtpPassword: storedPassword ? await decryptSecret(env, storedPassword) : (env.SMTP_PASS ?? ''),
    resendApiKey: storedApiKey ? await decryptSecret(env, storedApiKey) : (env.RESEND_API_KEY ?? ''),
    usingEnvFallback,
  };
}

/** The admin-visible view. Secrets collapse to a boolean. */
export async function getMailSettings(env: Env): Promise<MailSettings> {
  const c = await resolveMailConfig(env);
  return {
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
  const provider: MailProviderName = input.provider === 'resend' ? 'resend' : 'smtp';

  const fromAddress = String(input.fromAddress ?? '').trim();
  if (!EMAIL.test(fromAddress)) throw badRequest('Địa chỉ gửi không hợp lệ.');

  const fromName = String(input.fromName ?? '').replace(/\s+/g, ' ').trim();
  if (!fromName) throw badRequest('Thiếu tên người gửi.');

  const writes: Array<[string, string]> = [
    [MAIL_KEYS.provider, provider],
    [MAIL_KEYS.fromAddress, fromAddress],
    [MAIL_KEYS.fromName, fromName],
  ];

  if (provider === 'smtp') {
    const host = String(input.smtpHost ?? '').trim();
    const port = Number(input.smtpPort);
    if (!host) throw badRequest('Thiếu máy chủ SMTP.');
    // Cloudflare blocks outbound 25 outright; saying so here is more useful
    // than letting the send fail later with a connection error.
    if (port === 25) throw badRequest('Cloudflare chặn cổng 25. Dùng 465 (khuyến nghị) hoặc 587.');
    if (!Number.isFinite(port) || port <= 0 || port > 65535) throw badRequest('Cổng SMTP không hợp lệ.');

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

  for (const [key, value] of writes) await setConfigValue(env.DB, key, value);

  return { success: true };
}
