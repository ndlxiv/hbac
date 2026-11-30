import { execFileSync } from 'node:child_process';
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const STATE = join(HERE, '..', '.state');
const WRANGLER = join(ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const CONFIG = join(ROOT, 'api', 'wrangler.toml');

export const BASE = 'http://localhost:8799';
export const SHEETS = 'http://localhost:8798';
const PASSWORD = 'E2e-local-pass-1';

let session: { token: string } | null = null;

/**
 * fetch, once more when the connection it reused was already closed by wrangler dev (ECONNRESET,
 * "other side closed"): Node keeps connections open between calls and workerd drops idle ones, so the
 * request never reached the Worker. Seen locally on every third test of a file (Plan CF) and on CI.
 */
async function send(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (e) {
    const code = (e as { cause?: { code?: string } }).cause?.code;
    if (code !== 'ECONNRESET' && code !== 'UND_ERR_SOCKET') throw e;
    return fetch(url, init);
  }
}

export async function login(): Promise<{ token: string }> {
  if (session) return session;
  const r = await send(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'admin@e2e.test', password: 'E2e-local-pass-1' }) });
  const j = (await r.json()) as { data: { token: string } };
  session = j.data;
  return session;
}

/** A page signed in as the administrator, the way the app keeps it. */
export async function signIn(page: Page): Promise<void> {
  const auth = await login();
  // The page only: a mail's preview is a sandboxed frame, which may not touch storage.
  await page.addInitScript((a) => { if (window === window.top) localStorage.setItem('hbac-auth', JSON.stringify(a)); }, auth);
}

export interface Answer<T> { http: number; ok: boolean; data: T; error?: string }

export async function call<T = any>(method: string, path: string, body?: unknown, query?: unknown[]): Promise<Answer<T>> {
  const { token } = await login();
  const url = `${BASE}/api${path}${query ? `?args=${encodeURIComponent(JSON.stringify(query))}` : ''}`;
  const r = await send(url, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = (await r.json().catch(() => ({}))) as { success?: boolean; data: T; error?: unknown };
  return { http: r.status, ok: Boolean(j.success), data: j.data, error: typeof j.error === 'string' ? j.error : JSON.stringify(j.error) };
}

/** SQL on the run's database, for what no screen does: moving a clock, breaking a setting. */
export function sql<T = Record<string, unknown>>(query: string): T[] {
  const file = join(STATE, 'q.sql');
  writeFileSync(file, query);
  const out = execFileSync(process.execPath, [WRANGLER, 'd1', 'execute', 'hbac', '--local', '--json', '--config', CONFIG, '--persist-to', STATE, '--file', file], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  return (JSON.parse(out)[0]?.results ?? []) as T[];
}

export interface Person { id: string; email: string; token: string; auth: unknown }

/**
 * A current member who can sign in, made once per run (Plan CE): for what one person does and another sees.
 * The password is the administrator's; `bank` gives them a complete account, so they may front a khoản.
 */
export async function person(email: string, fullName: string, opts: { bank?: boolean } = {}): Promise<Person> {
  if (sql(`SELECT 1 FROM members WHERE email = '${email}'`).length === 0) {
    const made = await call('POST', '/members/import', { rows: [{ fullName, email }] });
    if (!made.ok) throw new Error(`Không tạo được ${email}: ${made.error}`);
  }
  const salt = randomBytes(16);
  const hash = `pbkdf2$100000$${salt.toString('hex')}$${pbkdf2Sync(PASSWORD, salt, 100_000, 32, 'sha256').toString('hex')}`;
  sql(`UPDATE members SET password_hash = '${hash}', active = 1, status = 'active'${opts.bank ? ", bank_code = 'TCB', bank_number = '1903' || id, bank_owner = 'NGUOI THU'" : ''} WHERE email = '${email}'`);
  const r = await send(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PASSWORD }) });
  const j = (await r.json()) as { success: boolean; data: { token: string; profile: { memberId: string } }; error?: unknown };
  if (!j.success) throw new Error(`Không đăng nhập được ${email}: ${JSON.stringify(j.error)}`);
  return { id: String(j.data.profile.memberId), email, token: j.data.token, auth: j.data };
}

/** A page signed in as that person. */
export async function signInAs(page: Page, who: Person): Promise<void> {
  await page.addInitScript((a) => { if (window === window.top) localStorage.setItem('hbac-auth', JSON.stringify(a)); }, who.auth);
}

/** A call as that person. */
export async function callAs<T = any>(who: Person, method: string, path: string, body?: unknown): Promise<Answer<T>> {
  const r = await send(`${BASE}/api${path}`, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${who.token}` }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = (await r.json().catch(() => ({}))) as { success?: boolean; data: T; error?: unknown };
  return { http: r.status, ok: Boolean(j.success), data: j.data, error: typeof j.error === 'string' ? j.error : JSON.stringify(j.error) };
}

/** Ends the hour's hold after a quota answer, as an hour passing would. */
export function clearQuotaHold(): void {
  execFileSync(process.execPath, [WRANGLER, 'kv', 'key', 'delete', 'mail:paused-until', '--binding', 'CACHE', '--local', '--config', CONFIG, '--persist-to', STATE], { cwd: ROOT, stdio: 'ignore' });
}

export const setConfig = (key: string, value: string): void => {
  sql(`INSERT INTO system_config (key, value) VALUES ('${key}', '${value}') ON CONFLICT(key) DO UPDATE SET value = '${value}'`);
};

/** The 5-minute job, now. */
export async function tick(): Promise<void> {
  await send(`${BASE}/__scheduled?cron=*+*+*+*+*`);
}

/** The hourly cron, now (only the jobs whose hour it is run). */
export async function hourly(): Promise<Response> {
  return send(`${BASE}/__scheduled?cron=0+*+*+*+*`);
}

export const BODY = '<!doctype html><html><body><p>Xin chào {{Họ tên}}</p></body></html>';

export const people = (tag: string, n: number): string => `Họ tên,Email\n${Array.from({ length: n }, (_, i) => `Người ${i},${tag}${i}@e2e.test`).join('\n')}`;

export async function makeCampaign(name: string, list: string, content: { subject?: string; body?: string } = {}): Promise<number> {
  const made = await call<{ id: number }>('POST', '/mail/campaigns', { data: { name, subject: content.subject ?? 'Chào {{Họ tên}}', body: content.body ?? BODY, format: 'html' } });
  if (!made.ok) throw new Error(`createCampaign: ${made.error}`);
  const loaded = await call('POST', `/mail/campaigns/${made.data.id}/recipients`, { text: list });
  if (!loaded.ok) throw new Error(`setCampaignRecipients: ${loaded.error}`);
  return made.data.id;
}

export interface CampaignNow { id: number; status: string; total: number; sent: number; failed: number; pending: number; pausedReason?: string; mailProblem: string | null; scheduledAt?: string | null }

export const campaign = async (id: number): Promise<CampaignNow> => (await call<CampaignNow>('GET', `/mail/campaigns/${id}`)).data;

export async function until(what: string, check: () => Promise<boolean>, timeoutMs = 30_000): Promise<void> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Hết giờ chờ: ${what}`);
}

/** Runs the job until the campaign has nobody queued. */
export async function drain(id: number, timeoutMs = 60_000): Promise<CampaignNow> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const c = await campaign(id);
    if (c.pending === 0 && (c.status === 'done' || c.status === 'paused')) return c;
    if (Date.now() > end) throw new Error(`Hết giờ chờ đợt #${id}: ${JSON.stringify(c)}`);
    await tick();
  }
}

/** Who the log provider "sent" to, one line per mail, among addresses starting with `tag`. */
export async function mailedTo(tag: string): Promise<string[]> {
  const r = await call<{ logs: Array<{ action: string; details: string }> }>('GET', '/logs', undefined, [{ search: tag, limit: 500 }]);
  return r.data.logs.filter((l) => l.action === 'MAIL_LOG').map((l) => l.details.split(':')[0]!).filter((to) => to.startsWith(tag));
}
