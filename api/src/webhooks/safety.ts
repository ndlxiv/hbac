import { NTFY_TOPIC_PATTERN, WEBHOOK_NAME_MAX, type WebhookProvider, type WebhookTarget } from '@hbac/contract';
import type { WebhookEnv } from './types';

/**
 * Where a channel may send to (Plan DV 4). A Worker cannot reach an internal network anyway, so the real guard is a
 * short list of hosts each provider may use, no redirects (send.ts) and no IP addresses, no `user:pass@`, no way back
 * to this very app. The same check runs when a channel is saved and again before every send.
 */

export interface TargetOk {
  ok: true;
  target: WebhookTarget;
}
export interface TargetBad {
  ok: false;
  error: string;
}

const OWN_HOSTS = ['hbac.io.vn'];
const DISCORD_HOSTS = ['discord.com', 'discordapp.com'];
const DISCORD_PATH = /^\/api\/webhooks\/\d{5,25}\/[A-Za-z0-9_-]{20,200}$/;
const TELEGRAM_TOKEN = /^\d{3,16}:[A-Za-z0-9_-]{20,64}$/;
const TELEGRAM_CHAT = /^(-?\d{1,20}|@[A-Za-z][A-Za-z0-9_]{4,63})$/;
const THREAD = /^\d{1,12}$/;

/** The one http address a local run may send to, a stand-in; nowhere else (like GOOGLE_API_BASE). */
export function testOrigin(env: WebhookEnv): string | null {
  if (env.ENVIRONMENT !== 'development' || !env.WEBHOOK_TEST_ORIGIN) return null;
  try {
    const u = new URL(env.WEBHOOK_TEST_ORIGIN);
    return u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost') ? u.origin : null;
  } catch {
    return null;
  }
}

function parse(raw: unknown): URL | null {
  try {
    return new URL(String(raw ?? '').trim());
  } catch {
    return null;
  }
}

const isIp = (host: string): boolean => /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':') || host.startsWith('[');
const isInternal = (host: string): boolean => host === 'localhost' || !host.includes('.') || /\.(local|internal|localhost|lan|home|corp)$/.test(host);
const isOwn = (host: string): boolean => OWN_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));

/** An https address outside the club and outside any private network; the local stand-in only when it is the one allowed. */
function publicHttps(env: WebhookEnv, raw: unknown, what: string): { url: URL } | TargetBad {
  const u = parse(raw);
  if (!u) return { ok: false, error: `${what} không phải một địa chỉ hợp lệ.` };
  const dev = testOrigin(env);
  if (dev && u.origin === dev) return { url: u };
  if (u.protocol !== 'https:') return { ok: false, error: `${what} phải bắt đầu bằng https://.` };
  if (u.username || u.password) return { ok: false, error: `${what} không được chứa tên đăng nhập hay mật khẩu.` };
  if (u.port && u.port !== '443') return { ok: false, error: `${what} chỉ dùng cổng mặc định.` };
  const host = u.hostname.toLowerCase();
  if (isIp(host) || isInternal(host)) return { ok: false, error: `${what} phải là một tên miền công khai, không dùng địa chỉ IP hay mạng nội bộ.` };
  if (isOwn(host)) return { ok: false, error: `${what} không được trỏ về chính website của CLB.` };
  return { url: u };
}

function discordUrl(env: WebhookEnv, raw: unknown): { url: URL } | TargetBad {
  const u = parse(raw);
  const bad: TargetBad = { ok: false, error: 'Địa chỉ webhook Discord phải có dạng https://discord.com/api/webhooks/số/mã.' };
  if (!u || u.search || u.hash || u.username || u.password || !DISCORD_PATH.test(u.pathname)) return bad;
  const dev = testOrigin(env);
  if (dev && u.origin === dev) return { url: u };
  if (u.protocol !== 'https:' || u.port || !DISCORD_HOSTS.includes(u.hostname.toLowerCase())) return bad;
  return { url: u };
}

/** The base every Telegram call starts from: Telegram's own, or the stand-in of a local run. */
export function telegramBase(env: WebhookEnv): string {
  return testOrigin(env) ?? 'https://api.telegram.org';
}

/**
 * The address a channel sends to, normalised to the fields its provider uses, or why it is refused. `secret` is what
 * the provider keeps secret (see ChannelConfig); a channel being edited that keeps its secret passes the saved one.
 */
export function checkTarget(env: WebhookEnv, provider: WebhookProvider, target: WebhookTarget, secret: string): TargetOk | TargetBad {
  const t = target ?? {};
  if (provider === 'ntfy') {
    const o = publicHttps(env, t.origin, 'Địa chỉ máy chủ ntfy');
    if ('ok' in o) return o;
    if (o.url.pathname !== '/' || o.url.search || o.url.hash) return { ok: false, error: 'Địa chỉ máy chủ ntfy chỉ gồm tên miền, ví dụ https://ntfy.sh.' };
    const topic = String(t.topic ?? '').trim();
    if (!NTFY_TOPIC_PATTERN.test(topic)) return { ok: false, error: 'Topic chỉ gồm chữ, số, dấu gạch ngang và gạch dưới, tối đa 64 ký tự.' };
    if (secret && (/\s/.test(secret) || secret.length > 200)) return { ok: false, error: 'Token ntfy không hợp lệ.' };
    return { ok: true, target: { origin: o.url.origin, topic } };
  }
  if (provider === 'discord') {
    const d = discordUrl(env, secret);
    if ('error' in d) return d;
    const thread = String(t.threadId ?? '').trim();
    if (thread && !/^\d{1,20}$/.test(thread)) return { ok: false, error: 'Mã thread Discord cần có tối đa 20 chữ số.' };
    return { ok: true, target: thread ? { threadId: thread } : {} };
  }
  if (provider === 'telegram') {
    if (!TELEGRAM_TOKEN.test(secret)) return { ok: false, error: 'Token bot Telegram có dạng 123456:ABC… lấy từ @BotFather.' };
    const chatId = String(t.chatId ?? '').trim();
    if (!TELEGRAM_CHAT.test(chatId)) return { ok: false, error: 'Chat ID Telegram là một số (nhóm thường bắt đầu bằng dấu trừ) hoặc @tên-kênh.' };
    const thread = String(t.threadId ?? '').trim();
    if (thread && !THREAD.test(thread)) return { ok: false, error: 'Mã chủ đề Telegram chỉ gồm chữ số.' };
    return { ok: true, target: thread ? { chatId, threadId: thread } : { chatId } };
  }
  if (provider === 'generic') {
    const u = publicHttps(env, t.url, 'Địa chỉ nhận webhook');
    if ('ok' in u) return u;
    if (u.url.hash) return { ok: false, error: 'Địa chỉ nhận webhook không được có dấu #.' };
    if (secret && secret.length > 200) return { ok: false, error: 'Khoá ký tối đa 200 ký tự.' };
    return { ok: true, target: { url: u.url.toString() } };
  }
  return { ok: false, error: 'Nền tảng không hợp lệ.' };
}

/** The Discord webhook address, once checked (send.ts needs the URL object, not just a verdict). */
export function discordWebhook(env: WebhookEnv, secret: string): URL | null {
  const r = discordUrl(env, secret);
  return 'url' in r ? r.url : null;
}

export function sanitizeChannelName(raw: unknown): string | null {
  const name = String(raw ?? '').replace(/\s+/g, ' ').trim();
  return name && name.length <= WEBHOOK_NAME_MAX ? name : null;
}

/**
 * What a send's error may say. Removes every secret given (and its URL-encoded form), any address, a Telegram token
 * and any long token-like run, so nothing that opens a channel reaches the screen, the outbox or the log.
 */
export function cleanWebhookError(raw: unknown, secrets: readonly string[] = []): string {
  let text = String(raw ?? '');
  for (const s of secrets) {
    if (s.length < 4) continue;
    text = text.split(s).join('[đã ẩn]').split(encodeURIComponent(s)).join('[đã ẩn]');
  }
  text = text
    .replace(/https?:\/\/[^\s"'<>)]+/gi, '[địa chỉ]')
    .replace(/\b\d{3,16}:[A-Za-z0-9_-]{20,}/g, '[đã ẩn]')
    .replace(/\b[A-Za-z0-9_-]{24,}\b/g, '[đã ẩn]')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > 200 ? `${text.slice(0, 199)}…` : text;
}
