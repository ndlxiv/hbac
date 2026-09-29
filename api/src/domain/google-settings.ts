import { vnIso, type GoogleSettings, type Me, type SheetCheck } from '@hbac/contract';
import { logEvent } from '../db/log';
import type { Env } from '../env';
import { canStoreSecrets, encryptSecret } from '../lib/config-secrets';
import { badRequest } from '../lib/errors';
import { GOOGLE_KEYS, GOOGLE_TOKEN_KEY, exchangeToken, googleAccount, importServiceKey, sheetsApiProblem } from '../lib/google';
import { checkSheet } from './mail-forms';

/**
 * Cài đặt → Google (Plan AF, settings.manage): the service account the system
 * reads Google Sheets with, set by uploading its JSON key on the web. The
 * private key is checked with Google, encrypted, stored, and never sent back.
 */

/** A downloaded key file is about 2.3 KB; anything far larger is not one. */
const MAX_KEY_FILE = 20_000;

/** The client_email and private_key of a service account's key file, or why it is not one. Pure. */
export function parseServiceKey(text: unknown): { email: string; privateKey: string } {
  const raw = String(text ?? '');
  if (!raw.trim()) throw badRequest('Chọn file khoá .json tải từ Google Cloud.');
  if (raw.length > MAX_KEY_FILE) throw badRequest('File quá lớn, không phải khoá service account.');
  let key: Record<string, unknown>;
  try {
    key = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    throw badRequest('File không phải JSON. Chọn đúng file khoá .json tải từ Google Cloud.');
  }
  if (key.type !== 'service_account') throw badRequest('Đây không phải khoá service account (type khác "service_account").');
  const email = String(key.client_email ?? '').trim();
  const privateKey = String(key.private_key ?? '');
  if (!/^[^\s@]+@[^\s@]+\.iam\.gserviceaccount\.com$/.test(email)) throw badRequest('File thiếu client_email của service account.');
  if (!privateKey.includes('BEGIN PRIVATE KEY')) throw badRequest('File thiếu private_key.');
  return { email, privateKey };
}

export async function getGoogleSettings(env: Env): Promise<GoogleSettings> {
  const [account, meta] = await Promise.all([
    googleAccount(env),
    env.DB.prepare('SELECT key, value FROM system_config WHERE key IN (?, ?)').bind(GOOGLE_KEYS.by, GOOGLE_KEYS.at).all<{ key: string; value: string }>(),
  ]);
  const get = (k: string) => meta.results.find((r) => r.key === k)?.value ?? '';
  return {
    serviceEmail: account.email,
    source: account.source,
    ...(account.source === 'web' && get(GOOGLE_KEYS.by) ? { updatedBy: get(GOOGLE_KEYS.by) } : {}),
    ...(account.source === 'web' && get(GOOGLE_KEYS.at) ? { updatedAt: vnIso(get(GOOGLE_KEYS.at)) } : {}),
    canStore: canStoreSecrets(env),
  };
}

/**
 * Checks the key with Google (a token must come back, and the Sheets API must be
 * on for its project), then stores it encrypted. A key that signs in fine but
 * cannot read any Sheet used to pass here and fail later as "not shared".
 */
export async function saveGoogleKey(env: Env, actor: Me, text: unknown): Promise<GoogleSettings> {
  if (!canStoreSecrets(env)) throw badRequest('Hệ thống chưa có CONFIG_ENCRYPTION_KEY nên chưa lưu được khoá.');
  const { email, privateKey } = parseServiceKey(text);
  try {
    await importServiceKey(privateKey);
  } catch {
    throw badRequest('private_key trong file bị hỏng. Tải lại file khoá từ Google Cloud.');
  }
  const token = await exchangeToken(env, email, privateKey);
  const apiOff = await sheetsApiProblem(env, token, email);
  if (apiOff) throw badRequest(apiOff);
  const stored = await encryptSecret(env, privateKey);
  const put = (key: string, value: string) =>
    env.DB.prepare('INSERT INTO system_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, value);
  await env.DB.batch([
    put(GOOGLE_KEYS.email, email),
    put(GOOGLE_KEYS.key, stored),
    put(GOOGLE_KEYS.by, actor.fullName),
    env.DB.prepare("INSERT INTO system_config (key, value) VALUES (?, datetime('now', '+7 hours')) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(GOOGLE_KEYS.at),
  ]);
  // A token for the previous account must not outlive it.
  await env.CACHE.delete(GOOGLE_TOKEN_KEY);
  await logEvent(env.DB, 'INFO', 'GOOGLE_KEY_SAVED', email, actor.fullName);
  return getGoogleSettings(env);
}

/** Forgets the key saved on the web; the Worker secret, if any, takes over. */
export async function removeGoogleKey(env: Env, actor: Me): Promise<GoogleSettings> {
  const before = await googleAccount(env);
  await env.DB.prepare('DELETE FROM system_config WHERE key IN (?, ?, ?, ?)').bind(GOOGLE_KEYS.email, GOOGLE_KEYS.key, GOOGLE_KEYS.by, GOOGLE_KEYS.at).run();
  await env.CACHE.delete(GOOGLE_TOKEN_KEY);
  await logEvent(env.DB, 'INFO', 'GOOGLE_KEY_REMOVED', before.source === 'web' ? before.email : '(không có khoá trên web)', actor.fullName);
  return getGoogleSettings(env);
}

/** "Thử một Sheet": title, columns and answers as the system reads them. */
export async function testGoogleSheet(env: Env, url: unknown): Promise<SheetCheck> {
  return checkSheet(env, url);
}
