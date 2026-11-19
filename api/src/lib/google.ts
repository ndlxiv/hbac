import type { Env } from '../env';
import { badRequest } from './errors';

/**
 * Reading Google Sheets as a service account (Plan AB part 2): the club's
 * account for its forms' response Sheets, shared with it read-only. A signed
 * JWT is exchanged for an access token, kept in KV for 50 minutes.
 *
 * The key is set on the web (Cài đặt → Google, Plan AF), stored encrypted in
 * system_config like the SMTP password; the Worker secrets GOOGLE_SA_EMAIL and
 * GOOGLE_SA_KEY (tools/google-key.mjs) are the fallback when none is saved.
 */

const SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly';
export const GOOGLE_TOKEN_KEY = 'google:token';
export const GOOGLE_KEYS = { email: 'GOOGLE_SA_EMAIL', key: 'GOOGLE_SA_KEY_ENC', by: 'GOOGLE_SA_UPDATED_BY', at: 'GOOGLE_SA_UPDATED_AT' } as const;

export interface GoogleCredentials {
  email: string;
  privateKey: string;
  source: 'web' | 'secret';
}

async function saved(env: Env): Promise<{ email: string; keyEnc: string }> {
  const { results } = await env.DB.prepare('SELECT key, value FROM system_config WHERE key IN (?, ?)')
    .bind(GOOGLE_KEYS.email, GOOGLE_KEYS.key).all<{ key: string; value: string }>();
  const get = (k: string) => results.find((r) => r.key === k)?.value?.trim() ?? '';
  return { email: get(GOOGLE_KEYS.email), keyEnc: get(GOOGLE_KEYS.key) };
}

/** The account in use, and where it came from; null when none is set. The key is decrypted only here. */
export async function googleCredentials(env: Env): Promise<GoogleCredentials | null> {
  const s = await saved(env);
  if (s.email && s.keyEnc) {
    const { decryptSecret } = await import('./config-secrets');
    // decryptSecret answers '' for what it cannot decrypt (the system's encryption key changed).
    const privateKey = await decryptSecret(env, s.keyEnc).catch(() => '');
    if (!privateKey) throw badRequest('Không giải mã được khoá Google (khoá mã hoá của hệ thống đã đổi). Cài lại ở Cài đặt → Google.');
    return { email: s.email, privateKey, source: 'web' };
  }
  if (env.GOOGLE_SA_EMAIL && env.GOOGLE_SA_KEY) return { email: env.GOOGLE_SA_EMAIL, privateKey: env.GOOGLE_SA_KEY, source: 'secret' };
  return null;
}

/** Whether an account is set, and its email, without decrypting anything. */
export async function googleAccount(env: Env): Promise<{ email: string; source: 'web' | 'secret' | 'none' }> {
  const s = await saved(env);
  if (s.email && s.keyEnc) return { email: s.email, source: 'web' };
  if (env.GOOGLE_SA_EMAIL && env.GOOGLE_SA_KEY) return { email: env.GOOGLE_SA_EMAIL, source: 'secret' };
  return { email: '', source: 'none' };
}

export const googleConfigured = async (env: Env): Promise<boolean> => (await googleAccount(env)).source !== 'none';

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

/** Exchanges an account's signed assertion for an access token; says why when Google refuses. */
export async function exchangeToken(env: Env, email: string, privateKey: string): Promise<string> {
  const { oauth } = bases(env);
  const assertion = await signAssertion(email, await importServiceKey(privateKey), 'https://oauth2.googleapis.com/token');
  const res = await fetch(oauth, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; error_description?: string };
  if (!res.ok || !json.access_token) throw badRequest(`Google từ chối đăng nhập: ${String(json.error_description ?? res.status).replace(/\.+$/, '')}. Kiểm tra khoá của service account.`);
  return json.access_token;
}

async function accessToken(env: Env): Promise<string> {
  const cached = await env.CACHE.get(GOOGLE_TOKEN_KEY);
  if (cached) return cached;
  const creds = await googleCredentials(env);
  if (!creds) throw badRequest('Chưa kết nối Google: quản trị viên cài ở Cài đặt → Google.');
  const token = await exchangeToken(env, creds.email, creds.privateKey);
  await env.CACHE.put(GOOGLE_TOKEN_KEY, token, { expirationTtl: 50 * 60 });
  return token;
}

interface GoogleErrorBody {
  error?: {
    status?: string;
    message?: string;
    details?: Array<{ reason?: string; metadata?: Record<string, string> }>;
  };
}

/**
 * What a failed Sheets call means, in words an admin can act on. Google answers
 * 403 both for a Sheet not shared with the account and for a project where the
 * Sheets API is off (the usual case for a project made by AI Studio), so the
 * status alone is not enough: the body says which.
 */
export function sheetsProblem(status: number, body: GoogleErrorBody, account: string): string {
  const err = body.error ?? {};
  const reasons = (err.details ?? []).map((d) => d.reason ?? '');
  const message = err.message ?? '';
  if (reasons.includes('SERVICE_DISABLED') || /has not been used in project|is disabled/i.test(message)) {
    const url = err.details?.find((d) => d.metadata?.activationUrl)?.metadata?.activationUrl
      ?? 'https://console.cloud.google.com/apis/library/sheets.googleapis.com';
    return `Google Sheets API chưa được bật trong project Google của ${account}. Mở ${url}, bấm Enable (Bật), đợi 1–2 phút rồi thử lại.`;
  }
  if (err.status === 'FAILED_PRECONDITION' || /not supported for this document/i.test(message)) {
    return 'File này là Excel (.xlsx) để trên Drive, không phải Google Sheet. Mở file → Tệp → Lưu dưới dạng Google Trang tính, rồi dùng liên kết của bản mới.';
  }
  if (status === 429 || err.status === 'RESOURCE_EXHAUSTED') return 'Google đang giới hạn số lần đọc Sheet. Đợi một phút rồi thử lại.';
  if (status === 403) {
    return `Sheet chưa được chia sẻ cho ${account} (quyền Xem). Nếu đã chia sẻ: kiểm tra đúng file của liên kết, và Sheet của tài khoản trường/công ty có thể bị chặn chia sẻ ra ngoài tổ chức.`;
  }
  if (status === 404) return 'Không tìm thấy Sheet: kiểm tra lại liên kết.';
  return `Google trả lỗi ${status} khi đọc Sheet${message ? `: ${message.slice(0, 200)}` : ''}.`;
}

async function sheetsGet<T>(env: Env, path: string): Promise<T> {
  const token = await accessToken(env);
  const res = await fetch(`${bases(env).sheets}/${path}`, { headers: { authorization: `Bearer ${token}` } });
  if (res.status === 401) {
    await env.CACHE.delete(GOOGLE_TOKEN_KEY);
    throw badRequest('Phiên Google hết hạn, thử lại.');
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as GoogleErrorBody;
    throw badRequest(sheetsProblem(res.status, body, (await googleAccount(env)).email));
  }
  return (await res.json()) as T;
}

/**
 * Whether the Sheets API answers for this account at all: a made-up id comes
 * back 404 when it is on, and SERVICE_DISABLED when it is off. Null when fine.
 */
export async function sheetsApiProblem(env: Env, token: string, account: string): Promise<string | null> {
  const res = await fetch(`${bases(env).sheets}/hbac-api-check?fields=spreadsheetId`, { headers: { authorization: `Bearer ${token}` } });
  if (res.ok || res.status === 404) return null;
  const body = (await res.json().catch(() => ({}))) as GoogleErrorBody;
  const problem = sheetsProblem(res.status, body, account);
  return problem.startsWith('Google Sheets API chưa được bật') ? problem : null;
}

/** The spreadsheet and the tab a link points at (its gid), or its first tab. */
async function tabOf(env: Env, url: string): Promise<{ id: string; title: string; quoted: string }> {
  const ref = parseSheetUrl(url);
  if (!ref) throw badRequest('Liên kết Google Sheet không hợp lệ (dạng docs.google.com/spreadsheets/d/…).');
  const meta = await sheetsGet<{ sheets?: Array<{ properties: { sheetId: number; title: string } }> }>(env, `${ref.id}?fields=sheets.properties(sheetId,title)`);
  const tabs = meta.sheets?.map((s) => s.properties) ?? [];
  const tab = (ref.gid !== null ? tabs.find((t) => String(t.sheetId) === ref.gid) : undefined) ?? tabs[0];
  if (!tab) throw badRequest('Sheet không có trang tính nào.');
  return { id: ref.id, title: tab.title, quoted: `'${tab.title.replace(/'/g, "''")}'` };
}

const cells = (rows: unknown[][] | undefined): string[][] => (rows ?? []).map((r) => r.map((c) => String(c ?? '')));
const VALUES = 'majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE';

/** Every row of the tab a link points at (its gid), or of the first tab; values as the Sheet shows them. */
export async function readSheet(env: Env, url: string): Promise<{ title: string; rows: string[][] }> {
  const tab = await tabOf(env, url);
  const values = await sheetsGet<{ values?: unknown[][] }>(env, `${tab.id}/values/${encodeURIComponent(tab.quoted)}?${VALUES}`);
  return { title: tab.title, rows: cells(values.values) };
}

/**
 * The header row and the rows from Sheet row `from` (1-based) down, in one
 * call (Plan AE 3.5): a watched form reads what is new, not the whole Sheet.
 */
export async function readSheetFrom(env: Env, url: string, from: number): Promise<{ title: string; header: string[]; rows: string[][] }> {
  const tab = await tabOf(env, url);
  const ranges = [`${tab.quoted}!1:1`, `${tab.quoted}!A${Math.max(2, Math.floor(from))}:ZZ`].map((r) => `ranges=${encodeURIComponent(r)}`).join('&');
  const out = await sheetsGet<{ valueRanges?: Array<{ values?: unknown[][] }> }>(env, `${tab.id}/values:batchGet?${ranges}&${VALUES}`);
  const [head, rest] = out.valueRanges ?? [];
  return { title: tab.title, header: cells(head?.values)[0] ?? [], rows: cells(rest?.values) };
}
