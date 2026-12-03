import { CLUB_WEBHOOK_KINDS, isWebhookKind } from '@hbac/contract';
import { buildDiscord } from './discord';
import { buildGeneric } from './generic';
import { buildNtfy } from './ntfy';
import { checkTarget, cleanWebhookError, telegramBase } from './safety';
import { buildTelegram, chatsFromUpdates, telegramProblem, type TelegramChatFound } from './telegram';
import type { ChannelConfig, Prepared, SendOutcome, WebhookEnv, WebhookMessage } from './types';

/** A receiver slower than this is given up on; the wait is network time, not CPU. */
export const SEND_TIMEOUT_MS = 5000;
/** Who is asking, so a receiver's log or firewall can tell the club's messages from others (Plan DX 7). */
export const USER_AGENT = 'HBAC-Webhook/1.0';
const MAX_RETRY_AFTER = 3600;

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

/** Never follows a redirect (a receiver must not send the Worker somewhere else) and never waits more than 5 s. */
async function post(fetchImpl: FetchLike, p: Prepared): Promise<Response> {
  return fetchImpl(p.url, { ...p.init, headers: { ...p.init.headers, 'user-agent': USER_AGENT }, redirect: 'manual', signal: AbortSignal.timeout(SEND_TIMEOUT_MS) });
}

async function prepare(env: WebhookEnv, cfg: ChannelConfig, msg: WebhookMessage): Promise<Prepared | null> {
  const work = isWebhookKind(msg.kind) && CLUB_WEBHOOK_KINDS[msg.kind].group === 'work';
  switch (cfg.provider) {
    case 'ntfy': return buildNtfy(cfg, msg, work);
    case 'discord': return buildDiscord(env, cfg, msg);
    case 'telegram': return buildTelegram(env, cfg, msg);
    case 'generic': return buildGeneric(cfg, msg);
    default: return null;
  }
}

/** Seconds to wait from a 429: the Retry-After header, else `retry_after` in Discord's or Telegram's JSON. */
export function retryAfterSeconds(headers: Pick<Headers, 'get'>, bodyText: string): number {
  let seconds = Number(headers.get('retry-after'));
  if (!Number.isFinite(seconds) || seconds <= 0) {
    try {
      const j = JSON.parse(bodyText) as { retry_after?: unknown; parameters?: { retry_after?: unknown } };
      seconds = Number(j.retry_after ?? j.parameters?.retry_after);
    } catch {
      seconds = 0;
    }
  }
  if (!Number.isFinite(seconds) || seconds <= 0) seconds = 60;
  return Math.min(MAX_RETRY_AFTER, Math.max(1, Math.ceil(seconds)));
}

/** What an HTTP answer means for the queue (Plan DV 5). Pure. */
export function classify(status: number, headers: Pick<Headers, 'get'>, bodyText: string, secrets: readonly string[]): SendOutcome {
  if (status >= 200 && status < 300) return { status: 'ok' };
  const detail = cleanWebhookError(bodyText, secrets);
  const why = (text: string) => (detail ? `${text} (${status}): ${detail}` : `${text} (${status}).`);
  if (status === 429) return { status: 'retry', error: why('Kênh đang giới hạn tốc độ'), afterSeconds: retryAfterSeconds(headers, bodyText), rateLimited: true };
  if (status >= 500) return { status: 'retry', error: why('Kênh đang lỗi') };
  if (status === 401 || status === 403 || status === 404 || status === 410) {
    return { status: 'dead', disable: true, error: why('Kênh từ chối hoặc không còn tồn tại, có thể webhook đã bị xoá hay token bị thu hồi') };
  }
  return { status: 'dead', disable: false, ...(status === 400 ? { malformed: true } : {}), error: why(status >= 300 && status < 400 ? 'Kênh chuyển hướng sang nơi khác' : 'Kênh không nhận tin này') };
}

/** `classify`, with Telegram's refusals said as what to do about them. */
function explain(provider: ChannelConfig['provider'], res: Response, text: string, secrets: readonly string[]): SendOutcome {
  const out = classify(res.status, res.headers, text, secrets);
  const hint = provider === 'telegram' && out.status !== 'ok' ? telegramProblem(res.status, text) : null;
  return hint && out.status !== 'ok' ? { ...out, error: hint } : out;
}

/** One message to one channel. Never throws: every way it can go wrong is an outcome. */
export async function sendToChannel(env: WebhookEnv, cfg: ChannelConfig, msg: WebhookMessage, fetchImpl: FetchLike = fetch): Promise<SendOutcome> {
  const secrets = [cfg.secret];
  const checked = checkTarget(env, cfg.provider, cfg.target, cfg.secret);
  if (!checked.ok) return { status: 'dead', disable: true, error: checked.error };
  const prepared = await prepare(env, { ...cfg, target: checked.target }, msg);
  if (!prepared) return { status: 'dead', disable: true, error: 'Địa chỉ kênh không hợp lệ.' };
  try {
    const res = await post(fetchImpl, prepared);
    const text = res.ok ? '' : (await res.text().catch(() => '')).slice(0, 500);
    if (res.ok) await res.body?.cancel().catch(() => undefined);
    return explain(cfg.provider, res, text, secrets);
  } catch (e) {
    const timeout = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
    return { status: 'retry', error: timeout ? `Kênh không trả lời trong ${SEND_TIMEOUT_MS / 1000} giây.` : 'Không kết nối được tới kênh.' };
  }
}

/** The groups that wrote to a Telegram bot lately, so an administrator picks one instead of hunting for its id. */
export async function findTelegramChatsWith(env: WebhookEnv, token: string, fetchImpl: FetchLike = fetch): Promise<{ chats: TelegramChatFound[]; error: string | null }> {
  const checked = checkTarget(env, 'telegram', { chatId: '0' }, token);
  if (!checked.ok) return { chats: [], error: checked.error };
  try {
    // offset=-100: the newest 100 updates even when more are waiting.
    const res = await fetchImpl(`${telegramBase(env)}/bot${token}/getUpdates?offset=-100&limit=100`, {
      method: 'GET', headers: { 'user-agent': USER_AGENT }, redirect: 'manual', signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    const text = await res.text().catch(() => '');
    if (!res.ok) {
      const out = explain('telegram', res, text, [token]);
      return { chats: [], error: out.status === 'ok' ? null : out.error };
    }
    const json = JSON.parse(text) as { ok?: boolean; result?: unknown };
    if (!json.ok) return { chats: [], error: 'Telegram không trả danh sách. Kiểm tra lại token bot.' };
    return { chats: chatsFromUpdates(json.result), error: null };
  } catch {
    return { chats: [], error: 'Không kết nối được tới Telegram.' };
  }
}
