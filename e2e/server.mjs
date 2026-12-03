// What the end-to-end tests run against: an empty local database, one administrator, a stand-in for
// Google's Sheets API, and the real Worker under `wrangler dev`. Nothing here reaches the internet
// and no mail leaves the machine (MAIL_PROVIDER = 'log', honoured only when ENVIRONMENT = development).
import { execFileSync, spawn } from 'node:child_process';
import { generateKeyPairSync, pbkdf2Sync, randomBytes } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
export const STATE = join(HERE, '.state');
const WRANGLER = join(ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const CONFIG = join(ROOT, 'api', 'wrangler.toml');
const PASSWORD = 'E2e-local-pass-1';

rmSync(STATE, { recursive: true, force: true });
mkdirSync(STATE, { recursive: true });

const wrangler = (...args) => execFileSync(process.execPath, [WRANGLER, ...args, '--config', CONFIG, '--persist-to', STATE], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } });

// The Worker's secrets for this run, in place of whatever a developer keeps in api/.dev.vars.
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const envFile = join(STATE, 'e2e.env');
writeFileSync(envFile, [
  'ENVIRONMENT=development',
  `AUTH_SECRET=${randomBytes(32).toString('hex')}`,
  `CONFIG_ENCRYPTION_KEY=${randomBytes(32).toString('hex')}`,
  'PUBLIC_ORIGIN=',
  'GOOGLE_API_BASE=http://localhost:8798',
  // Plan DV: where webhooks may be sent in a local run (a sink, below); nowhere else is reachable with http.
  'WEBHOOK_TEST_ORIGIN=http://127.0.0.1:8797',
  'GOOGLE_SA_EMAIL=e2e@hbac-e2e.iam.gserviceaccount.com',
  `GOOGLE_SA_KEY="${privateKey.replace(/\n/g, '\\n')}"`,
  '',
].join('\n'));

// The administrator: the stored form of api/src/lib/crypto.ts.
const salt = randomBytes(16);
const hash = `pbkdf2$100000$${salt.toString('hex')}$${pbkdf2Sync(PASSWORD, salt, 100_000, 32, 'sha256').toString('hex')}`;
const seed = join(STATE, 'seed.sql');
writeFileSync(seed, `
INSERT INTO members (id, full_name, email, password_hash, active, bank_code, bank_number, bank_owner) VALUES (1, 'Quản trị E2E', 'admin@e2e.test', '${hash}', 1, 'VCB', '0123456789', 'QUAN TRI E2E');
INSERT INTO member_roles (member_id, role_id) SELECT 1, id FROM roles WHERE is_system = 1;
INSERT INTO system_config (key, value) VALUES ('MAIL_PROVIDER', 'log') ON CONFLICT(key) DO UPDATE SET value = 'log';
INSERT INTO system_config (key, value) VALUES ('MAIL_FROM_ADDRESS', 'club@e2e.test') ON CONFLICT(key) DO UPDATE SET value = 'club@e2e.test';
INSERT INTO system_config (key, value) VALUES ('MAIL_FROM_NAME', 'HBAC') ON CONFLICT(key) DO UPDATE SET value = 'HBAC';
INSERT INTO system_config (key, value) VALUES ('PUBLIC_APP_URL', 'http://localhost:8799') ON CONFLICT(key) DO UPDATE SET value = 'http://localhost:8799';
`);
wrangler('d1', 'migrations', 'apply', 'hbac', '--local');
wrangler('d1', 'execute', 'hbac', '--local', '--file', seed);
// The nightly export (Plan U) has a five-minute tick of its own in the first one after midnight, Vietnam time: marked
// done for today, so a test's tick between 00:00 and 01:00 is still the mail queue's (forms.spec failed nightly on CI).
wrangler('kv', 'key', 'put', 'job:export', new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10), '--binding', 'CACHE', '--local');

// Google's Sheets API, as much of it as the Worker calls. PUT /__sheet/<id> sets a Sheet's rows.
const sheets = new Map();
const send = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
};
createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const parts = url.pathname.split('/').filter(Boolean);
  let raw = '';
  req.on('data', (c) => { raw += c; });
  req.on('end', () => {
    if (req.method === 'POST' && url.pathname === '/token') return send(res, 200, { access_token: 'e2e' });
    if (req.method === 'PUT' && parts[0] === '__sheet') {
      sheets.set(parts[1], JSON.parse(raw).rows);
      return send(res, 200, {});
    }
    if (parts[0] !== 'sheets') return send(res, 404, {});
    const rows = sheets.get(parts[1]);
    if (!rows) return send(res, 404, { error: { status: 'NOT_FOUND', message: 'not found' } });
    if (parts.length === 2) return send(res, 200, { sheets: [{ properties: { sheetId: 0, title: 'Câu trả lời' } }] });
    if (parts[2] === 'values:batchGet') {
      const from = Number(/!A(\d+):ZZ$/.exec(url.searchParams.getAll('ranges')[1])?.[1] ?? 2);
      return send(res, 200, { valueRanges: [{ values: rows.slice(0, 1) }, { values: rows.slice(from - 1) }] });
    }
    return send(res, 200, { values: rows });
  });
}).listen(8798, '127.0.0.1');

// Plan DV: a stand-in for ntfy, Discord, Telegram and a generic receiver. It keeps every POST it gets (path, query,
// headers, body) for GET /__sink and answers 200, or 404 on a path with "/gone" (a webhook deleted at its end), or
// 429 on "/slow". A Telegram getUpdates answers with one group. DELETE /__sink empties it.
const sink = [];
createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  let raw = '';
  req.on('data', (c) => { raw += c; });
  req.on('end', () => {
    if (url.pathname === '/__sink') {
      if (req.method === 'DELETE') sink.length = 0;
      return send(res, 200, req.method === 'GET' ? sink : {});
    }
    if (req.method === 'GET' && /\/bot[^/]+\/getUpdates$/.test(url.pathname)) {
      return send(res, 200, { ok: true, result: [{ update_id: 1, message: { chat: { id: -1001234567890, title: 'CLB HBAC', type: 'supergroup' }, text: 'chào' } }] });
    }
    sink.push({ method: req.method, path: url.pathname, query: Object.fromEntries(url.searchParams), headers: req.headers, body: raw });
    if (url.pathname.includes('/gone')) return send(res, 404, { message: 'Unknown Webhook', code: 10015 });
    if (url.pathname.includes('/slow')) { res.setHeader('retry-after', '3'); return send(res, 429, { retry_after: 3 }); }
    return send(res, 200, { ok: true, result: {} });
  });
}).listen(8797, '127.0.0.1');

const dev = spawn(process.execPath, [WRANGLER, 'dev', '--port', '8799', '--test-scheduled', '--config', CONFIG, '--persist-to', STATE, '--env-file', envFile], {
  cwd: ROOT,
  stdio: 'inherit',
  env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' },
});
dev.on('exit', (code) => process.exit(code ?? 0));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => dev.kill());
