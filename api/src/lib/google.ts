import type { Env } from '../env';
import { badRequest } from './errors';

/**
 * Reading Google Sheets as a service account (Plan AB part 2): the club's
 * account for its forms' response Sheets, shared with it read-only. The key
 * lives only in Worker secrets (GOOGLE_SA_EMAIL, GOOGLE_SA_KEY); a signed JWT is
 * exchanged for an access token, kept in KV for 50 minutes.
 */

const SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly';
const TOKEN_KEY = 'google:token';

export const googleConfigured = (env: Env): boolean => Boolean(env.GOOGLE_SA_EMAIL && env.GOOGLE_SA_KEY);

/** Google's addresses. A local run may point them at a stand-in (GOOGLE_API_BASE), nowhere else. */
function bases(env: Env): { oauth: string; sheets: string } {
  const local = env.ENVIRONMENT === 'development' && env.GOOGLE_API_BASE;
  return local ? { oauth: `${local}/token`, sheets: `${local}/sheets` } : { oauth: 'https://oauth2.googleapis.com/token', sheets: 'https://sheets.googleapis.com/v4/spreadsheets' };
}

/** The spreadsheet id and tab (gid) of a Sheets link. */
export function parseSheetUrl(url: string): { id: string; gid: string | null } | null {
  const m = /docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/.exec(String(url ?? ''));
  if (!m) return null;
  const gid = /[#?&]gid=(\d+)/.exec(url)?.[1] ?? null;
  return { id: m[1]!, gid };
}

const b64url = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64urlText = (s: string) => b64url(new TextEncoder().encode(s));

/** A PEM private key (the JSON's private_key, possibly with escaped newlines) as a signing key. */
export async function importServiceKey(pem: string): Promise<CryptoKey> {
  const body = pem.replace(/\\n/g, '\n').replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
}

/** The signed assertion Google exchanges for an access token (RFC 7523). */
export async function signAssertion(email: string, key: CryptoKey, aud: string, nowSec = Math.floor(Date.now() / 1000)): Promise<string> {
  const head = b64urlText(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64urlText(JSON.stringify({ iss: email, scope: SCOPE, aud, iat: nowSec, exp: nowSec + 3600 }));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${head}.${claims}`));
  return `${head}.${claims}.${b64url(sig)}`;
}

async function accessToken(env: Env): Promise<string> {
  const cached = await env.CACHE.get(TOKEN_KEY);
  if (cached) return cached;
  if (!googleConfigured(env)) throw badRequest('Chưa cài kết nối Google (xem docs/google-sheets.md).');
  const { oauth } = bases(env);
  const assertion = await signAssertion(env.GOOGLE_SA_EMAIL!, await importServiceKey(env.GOOGLE_SA_KEY!), 'https://oauth2.googleapis.com/token');
  const res = await fetch(oauth, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; error_description?: string };
  if (!res.ok || !json.access_token) throw badRequest(`Google từ chối đăng nhập: ${json.error_description ?? res.status}. Kiểm tra khoá của service account.`);
  await env.CACHE.put(TOKEN_KEY, json.access_token, { expirationTtl: 50 * 60 });
  return json.access_token;
}

async function sheetsGet<T>(env: Env, path: string): Promise<T> {
  const token = await accessToken(env);
  const res = await fetch(`${bases(env).sheets}/${path}`, { headers: { authorization: `Bearer ${token}` } });
  if (res.status === 403) throw badRequest(`Sheet chưa được chia sẻ cho ${env.GOOGLE_SA_EMAIL} (quyền Xem).`);
  if (res.status === 404) throw badRequest('Không tìm thấy Sheet: kiểm tra lại link.');
  if (res.status === 401) {
    await env.CACHE.delete(TOKEN_KEY);
    throw badRequest('Phiên Google hết hạn, thử lại.');
  }
  if (!res.ok) throw badRequest(`Google trả lỗi ${res.status} khi đọc Sheet.`);
  return (await res.json()) as T;
}

/** Every row of the tab a link points at (its gid), or of the first tab; values as the Sheet shows them. */
export async function readSheet(env: Env, url: string): Promise<{ title: string; rows: string[][] }> {
  const ref = parseSheetUrl(url);
  if (!ref) throw badRequest('Link Google Sheet không hợp lệ (dạng docs.google.com/spreadsheets/d/…).');
  const meta = await sheetsGet<{ sheets?: Array<{ properties: { sheetId: number; title: string } }> }>(env, `${ref.id}?fields=sheets.properties(sheetId,title)`);
  const tabs = meta.sheets?.map((s) => s.properties) ?? [];
  const tab = (ref.gid !== null ? tabs.find((t) => String(t.sheetId) === ref.gid) : undefined) ?? tabs[0];
  if (!tab) throw badRequest('Sheet không có trang tính nào.');
  const range = encodeURIComponent(`'${tab.title.replace(/'/g, "''")}'`);
  const values = await sheetsGet<{ values?: unknown[][] }>(env, `${ref.id}/values/${range}?majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`);
  return { title: tab.title, rows: (values.values ?? []).map((r) => r.map((c) => String(c ?? ''))) };
}
