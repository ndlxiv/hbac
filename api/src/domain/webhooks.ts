import {
  CLUB_WEBHOOK_KINDS, WEBHOOK_BODY_MAX, WEBHOOK_PROVIDERS, isWebhookKind, ntfyServer, vnIso,
  type Audience, type Me, type Ok, type TelegramChat, type WebhookChannel, type WebhookChannelInput, type WebhookChannelList, type WebhookDraft,
  type WebhookKind, type WebhookProvider, type WebhookTarget, type WebhookTestResult,
} from '@hbac/contract';
import { getConfigValue } from '../db/config';
import { logEvent } from '../db/log';
import {
  claimWebhooks, clearChannelError, countRefusal, releaseWebhooks, deleteChannelRow, disableChannel, enqueueWebhooks, failWebhook, getChannelRow, insertChannel, listChannelRows, listEnabledChannels,
  deletePendingWebhooks, markWebhookSent, pendingByChannel, purgeWebhookRows, rescheduleWebhook, updateChannel, type ChannelRow, type ClaimedWebhook, type QueuedWebhook,
} from '../db/webhooks';
import type { Env } from '../env';
import { canStoreSecrets, decryptSecret, encryptSecret } from '../lib/config-secrets';
import { badRequest, notFound } from '../lib/errors';
import { checkTarget, cleanWebhookError, sanitizeChannelName } from '../webhooks/safety';
import { findTelegramChatsWith, sendToChannel } from '../webhooks/send';
import { cut, type ChannelConfig, type WebhookMessage } from '../webhooks/types';

/**
 * Plan DV: the club's notifications pushed to ntfy, Discord, Telegram or a generic webhook. Send only. A message is a
 * row of `webhook_outbox`, one per event and channel (never one per recipient), written beside the inbox rows and sent
 * in the background, like mail: claimed by one UPDATE ... RETURNING, retried, and never allowed to fail the write that
 * caused it.
 */

export const WEBHOOKS_SWITCH = 'WEBHOOKS_ENABLED';
/** The most a write sends itself (Workers Free: 50 subrequests a run, mail needs room); the minute job takes the rest. */
export const WEBHOOKS_NOW = 5;
export const WEBHOOKS_PER_TICK = 10;
/** Tries in all: the first, then after 1, 5 and 15 minutes. */
export const WEBHOOK_MAX_ATTEMPTS = 4;
const RETRY_SECONDS = [60, 300, 900];
/** Messages in a row a channel may refuse as malformed before it is switched off. */
export const REFUSALS_BEFORE_OFF = 5;
const CHANNELS_MAX = 20;

const switchedOn = async (env: Env): Promise<boolean> => (await getConfigValue(env.DB, WEBHOOKS_SWITCH, 'true')) !== 'false';

// --- The channels (settings.manage) ----------------------------------------------------------------------------------

function targetOf(row: ChannelRow): WebhookTarget {
  try {
    const t = JSON.parse(row.target_json) as unknown;
    return t && typeof t === 'object' ? (t as WebhookTarget) : {};
  } catch {
    return {};
  }
}

const kindsOf = (stored: string): WebhookKind[] => stored.split(',').filter(isWebhookKind);

async function toChannel(env: Env, row: ChannelRow, pending: Map<number, number>): Promise<WebhookChannel> {
  // The screen learns that a secret exists and how it ends, never the secret.
  const secret = row.secret_enc ? await decryptSecret(env, row.secret_enc) : '';
  return {
    id: row.id,
    name: row.name,
    provider: row.provider as WebhookProvider,
    target: targetOf(row),
    hasSecret: row.secret_enc !== '',
    secretTail: secret.length >= 8 ? secret.slice(-4) : '',
    kinds: kindsOf(row.kinds),
    enabled: row.enabled === 1,
    disabledReason: row.disabled_reason,
    failures: row.failures,
    lastSentAt: vnIso(row.last_sent_at),
    lastError: row.last_error,
    pending: pending.get(row.id) ?? 0,
  };
}

export async function listWebhookChannels(env: Env): Promise<WebhookChannelList> {
  const [rows, pending, on] = await Promise.all([listChannelRows(env.DB), pendingByChannel(env.DB), switchedOn(env)]);
  return { channels: await Promise.all(rows.map((r) => toChannel(env, r, pending))), canStore: canStoreSecrets(env), enabled: on };
}

/** The provider's name, kinds and address from what a form sent, or why not. Pure but for the address rules. */
export function sanitizeChannelInput(env: Pick<Env, 'ENVIRONMENT' | 'WEBHOOK_TEST_ORIGIN'>, raw: unknown, savedSecret: string): {
  name: string; provider: WebhookProvider; target: WebhookTarget; secret: string; kinds: WebhookKind[]; enabled: boolean;
} {
  const d = (raw ?? {}) as Partial<Record<keyof WebhookChannelInput, unknown>>;
  const name = sanitizeChannelName(d.name);
  if (!name) throw badRequest('Tên kênh cần có và dài tối đa 80 ký tự.');
  const provider = String(d.provider ?? '') as WebhookProvider;
  if (!WEBHOOK_PROVIDERS.includes(provider)) throw badRequest('Chọn nền tảng của kênh.');
  const kinds = [...new Set(Array.isArray(d.kinds) ? (d.kinds as unknown[]).map(String).filter(isWebhookKind) : [])];
  if (kinds.length === 0) throw badRequest('Chọn ít nhất một loại thông báo cho kênh.');
  // An empty secret field keeps the one saved (and only for the same provider).
  const typed = String(d.secret ?? '').trim();
  const secret = typed || savedSecret;
  const checked = checkTarget(env, provider, (d.target ?? {}) as WebhookTarget, secret);
  if (!checked.ok) throw badRequest(checked.error);
  return { name, provider, target: checked.target, secret, kinds, enabled: d.enabled !== false };
}

/**
 * The saved secret an empty field stands for: only the same provider's, and an ntfy token only for the server it was
 * saved with. The token travels to whatever server the channel names, so a new address never gets the old one
 * (Plan DX 1).
 */
async function keptSecret(env: Env, row: ChannelRow | null, provider: unknown, target: unknown): Promise<string> {
  if (!row || row.provider !== provider || !row.secret_enc) return '';
  if (row.provider === 'ntfy' && ntfyServer((target as WebhookTarget | null)?.origin) !== ntfyServer(targetOf(row).origin)) return '';
  return decryptSecret(env, row.secret_enc);
}

export async function saveWebhookChannel(env: Env, me: Me, raw: unknown): Promise<WebhookChannel> {
  const id = Number((raw as { id?: unknown } | null)?.id ?? 0) || 0;
  const existing = id ? await getChannelRow(env.DB, id) : null;
  if (id && !existing) throw notFound('Không tìm thấy kênh.');
  const sent = raw as { provider?: unknown; target?: unknown } | null;
  const savedSecret = await keptSecret(env, existing, sent?.provider, sent?.target);
  const input = sanitizeChannelInput(env, raw, savedSecret);
  if (input.secret && !canStoreSecrets(env)) throw badRequest('Hệ thống chưa có CONFIG_ENCRYPTION_KEY nên chưa lưu được khoá hay token.');
  if (!existing && (await listChannelRows(env.DB)).length >= CHANNELS_MAX) throw badRequest(`Tối đa ${CHANNELS_MAX} kênh.`);
  const write = {
    name: input.name,
    provider: input.provider,
    targetJson: JSON.stringify(input.target),
    secretEnc: input.secret ? (input.secret === savedSecret && existing ? existing.secret_enc : await encryptSecret(env, input.secret)) : '',
    kinds: input.kinds.join(','),
    enabled: input.enabled,
  };
  let channelId = id;
  if (existing) {
    const changed = existing.target_json !== write.targetJson || existing.provider !== write.provider || input.secret !== savedSecret;
    await updateChannel(env.DB, id, write, changed);
  } else {
    channelId = await insertChannel(env.DB, write, Number(me.memberId));
  }
  // Names and the provider only: never an address or a secret.
  await logEvent(env.DB, 'INFO', 'WEBHOOK_SAVE', `${existing ? 'sửa' : 'tạo'} "${input.name}" (${input.provider}), ${input.kinds.length} loại`, me.fullName);
  const row = (await getChannelRow(env.DB, channelId))!;
  return toChannel(env, row, await pendingByChannel(env.DB));
}

export async function deleteWebhookChannel(env: Env, me: Me, id: number): Promise<Ok> {
  const row = await deleteChannelRow(env.DB, id);
  if (!row) throw notFound('Không tìm thấy kênh.');
  await logEvent(env.DB, 'INFO', 'WEBHOOK_DELETE', `"${row.name}" (${row.provider})`, me.fullName);
  return { success: true };
}

/** A form as it stands, with the saved secret behind an empty field: what a test or a Telegram search reads. */
async function draftConfig(env: Env, raw: unknown): Promise<{ cfg: ChannelConfig | null; error: string | null; secrets: string[] }> {
  const d = (raw ?? {}) as Partial<WebhookDraft>;
  const provider = String(d.provider ?? '') as WebhookProvider;
  if (!WEBHOOK_PROVIDERS.includes(provider)) return { cfg: null, error: 'Chọn nền tảng của kênh.', secrets: [] };
  const typed = String(d.secret ?? '').trim();
  const secret = typed || (d.id ? await keptSecret(env, await getChannelRow(env.DB, Number(d.id)), provider, d.target) : '');
  const checked = checkTarget(env, provider, (d.target ?? {}) as WebhookTarget, secret);
  if (!checked.ok) return { cfg: null, error: checked.error, secrets: [secret] };
  return { cfg: { provider, target: checked.target, secret }, error: null, secrets: [secret] };
}

export async function testWebhookChannel(env: Env, raw: unknown): Promise<WebhookTestResult> {
  const { cfg, error, secrets } = await draftConfig(env, raw);
  if (!cfg) return { ok: false, error };
  const msg: WebhookMessage = {
    id: `test:${Date.now()}`,
    kind: 'TEST',
    title: stagingPrefix(env, 'Tin thử từ HBAC'),
    body: 'Nếu bạn đọc được tin này, kênh đã nối thành công.',
    url: await appUrl(env, '/'),
    occurredAt: new Date().toISOString(),
    club: await getConfigValue(env.DB, 'CLUB_NAME', 'HBAC'),
  };
  const out = await sendToChannel(env, cfg, msg);
  if (out.status !== 'ok') return { ok: false, error: cleanWebhookError(out.error, secrets) };
  await forgetErrorIfSaved(env, Number((raw as Partial<WebhookDraft> | null)?.id ?? 0), cfg);
  return { ok: true, error: null };
}

/**
 * A test that got through, to exactly what is saved (same provider, address and secret), answers the channel's "last
 * error" (Plan DX 7). A form edited and not saved says nothing about the saved channel.
 */
async function forgetErrorIfSaved(env: Env, id: number, cfg: ChannelConfig): Promise<void> {
  const row = id ? await getChannelRow(env.DB, id) : null;
  if (!row?.last_error || row.provider !== cfg.provider || row.target_json !== JSON.stringify(cfg.target)) return;
  if ((row.secret_enc ? await decryptSecret(env, row.secret_enc) : '') !== cfg.secret) return;
  await clearChannelError(env.DB, row.id);
}

export async function findTelegramChats(env: Env, raw: unknown): Promise<{ chats: TelegramChat[] }> {
  const d = (raw ?? {}) as Partial<WebhookDraft>;
  const typed = String(d.secret ?? '').trim();
  let token = typed;
  if (!typed && d.id) {
    const row = await getChannelRow(env.DB, Number(d.id));
    if (row && row.provider === 'telegram' && row.secret_enc) token = await decryptSecret(env, row.secret_enc);
  }
  const found = await findTelegramChatsWith(env, token);
  if (found.error) throw badRequest(cleanWebhookError(found.error, [token]));
  return { chats: found.chats };
}

// --- Queueing (from the inbox) ---------------------------------------------------------------------------------------

export interface WebhookSource {
  /**
   * `n:<first inbox row of the delivery>`, `a:<announcement id>` or `ev:<event>:<moment>:<start>` (a reminder): one
   * event, one key, however many recipients.
   */
  key: string;
  kind: string;
  title: string;
  body: string;
  link: string | null;
  /** Who the notification went to; the news kinds leave only when it is the whole club. */
  audience?: Audience;
}

export interface WebhookPayload {
  kind: WebhookKind;
  title: string;
  body: string;
  link: string;
}

/** A calendar date with its year (2026-12-05, 05/12/2026, 05.12.2026): digits and separators, but nobody's number. */
const DATE = /(?<!\d|\d[./-])(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}([./-])\d{1,2}\1\d{4})(?!\d|[./-]\d)/g;
/**
 * A phone number: starts with 0 or +, 9 to 12 digits, written together or with spaces, dots, dashes or parentheses.
 * " - " before a 0 or a + is not part of it: that is where a second number starts.
 */
const PHONE = /(?<!\d|\d[.-])\(?(?:\+ ?\d|0)(?:(?: - (?![0+(])|[ .()-]{0,2})\d){8,11}(?!\d)/g;
/** An amount grouped by dots from a million up (1.500.000), and any unbroken run of 7 digits or more (an account). */
const GROUPED_NUMBER = /(?<![\d.])\d{1,3}(?:\.\d{3}){2,}(?!\d|\.\d)/g;
const LONG_NUMBER = /\d{7,}/g;
/**
 * Digits written in groups with spaces (1903 1234 5678), taken out from 10 digits up, so two years beside each other
 * stay. Never from the middle of a run, nor one starting with 0 or +: those are PHONE's, which runs after, so that an
 * amount (100 000 000 000) is not half read as a phone number.
 */
const SPACED_NUMBER = /(?<![\d+]|\d[ \u00a0])[1-9]\d*(?:[ \u00a0]{1,2}\d+)+/g;
/** Where a date is set aside while numbers are taken out: private-use characters, which no number pattern reads. */
const HELD = 0xe000;

/**
 * Club news can contain free text. Keep contact details, links and account-like numbers typed into it out of the
 * excerpt; years, dates, times and room numbers stay (Plan DX 2).
 */
function externalExcerpt(text: string, max: number): string {
  const dates: string[] = [];
  const redacted = text
    .replace(/(?:https?:\/\/|www\.)[^\s<>]+/gi, '…')
    .replace(/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu, '…')
    .replace(DATE, (date) => String.fromCharCode(HELD + dates.push(date) - 1))
    .replace(SPACED_NUMBER, (run) => (run.replace(/\D/g, '').length >= 10 ? '…' : run))
    .replace(PHONE, '…')
    .replace(GROUPED_NUMBER, '…')
    .replace(LONG_NUMBER, '…')
    .replace(/[\ue000-\uf8ff]/g, (mark) => dates[mark.charCodeAt(0) - HELD] ?? mark);
  return cut(redacted.trim(), max);
}

/**
 * What a notification becomes on a club channel, or null when it must not leave (Plan DV 2). The news kinds go only
 * when the whole club is the audience; the work kinds carry their title and link and no text, since the text holds
 * amounts and names. Pure.
 */
export function webhookPayload(src: Pick<WebhookSource, 'kind' | 'title' | 'body' | 'link' | 'audience'>): WebhookPayload | null {
  if (!isWebhookKind(src.kind)) return null;
  const info = CLUB_WEBHOOK_KINDS[src.kind];
  if (info.needsClubAudience && src.audience?.kind !== 'all') return null;
  return {
    kind: src.kind,
    title: externalExcerpt(info.fixedTitle ?? src.title, 200),
    body: info.withBody ? externalExcerpt(src.body, WEBHOOK_BODY_MAX) : '',
    link: src.link && src.link.startsWith('/') && !src.link.startsWith('//') ? src.link : '/',
  };
}

/** Collapses a delivery's notifications into one source per (kind, link, title), keyed by its first inbox row. Pure. */
export function groupSources<T extends { kind: string; title: string; link: string | null }>(items: readonly T[], keyOf: (item: T) => string | null): Array<{ item: T; key: string }> {
  const seen = new Map<string, { item: T; key: string }>();
  for (const item of items) {
    const group = `${item.kind}\u0000${item.link ?? ''}\u0000${item.title}`;
    const key = keyOf(item);
    if (key && !seen.has(group)) seen.set(group, { item, key });
  }
  return [...seen.values()];
}

/**
 * Queues the messages these notifications make for every channel that wants their kind, then sends the first few.
 * NEVER throws: a channel that is down must not make a payment, an announcement or an event fail. Done after the
 * answer (`env.defer`) where there is one.
 */
export async function queueWebhooks(env: Env, sources: readonly WebhookSource[]): Promise<void> {
  const todo = sources.flatMap((s) => {
    const payload = webhookPayload(s);
    return payload ? [{ key: s.key, payload }] : [];
  });
  if (todo.length === 0) return;
  const run = (async () => {
    try {
      if (!(await switchedOn(env))) return;
      const channels = (await listEnabledChannels(env.DB)).map((c) => ({ id: c.id, kinds: kindsOf(c.kinds) }));
      const rows: QueuedWebhook[] = todo.flatMap(({ key, payload }) =>
        channels.filter((c) => c.kinds.includes(payload.kind)).map((c) => ({ channelId: c.id, eventKey: key, payloadJson: JSON.stringify(payload) })),
      );
      if (rows.length === 0) return;
      await enqueueWebhooks(env.DB, rows);
      if (!env.queueWebhooksOnly) await drainWebhooks(env, { limit: WEBHOOKS_NOW });
    } catch (e) {
      await logEvent(env.DB, 'WARN', 'WEBHOOK_QUEUE_FAILED', cleanWebhookError(String(e))).catch(() => undefined);
    }
  })();
  if (env.defer) env.defer(run);
  else await run;
}

/**
 * What still waits for an event that was taken back (a withdrawn announcement, Plan DX 3) never goes out; what was
 * sent stays on record. NEVER throws: the withdrawal has already happened.
 */
export async function dropQueuedWebhooks(env: Env, eventKey: string): Promise<void> {
  try {
    await deletePendingWebhooks(env.DB, eventKey);
  } catch (e) {
    await logEvent(env.DB, 'WARN', 'WEBHOOK_QUEUE_FAILED', cleanWebhookError(String(e))).catch(() => undefined);
  }
}

// --- Sending ---------------------------------------------------------------------------------------------------------

export const stagingPrefix = (env: Pick<Env, 'ENVIRONMENT'>, title: string): string => (env.ENVIRONMENT === 'staging' ? `[Staging] ${title}` : title);

async function appUrl(env: Env, path: string): Promise<string> {
  const base = (await getConfigValue(env.DB, 'PUBLIC_APP_URL', 'https://hbac.io.vn')).replace(/\/+$/, '');
  return `${base}${path}`;
}

export interface WebhookDrain {
  sent: number;
  retried: number;
  failed: number;
  disabled: number;
}

/**
 * Sends what is due: claims rows with one UPDATE ... RETURNING and sends each to its channel (different channels at
 * once, one channel's messages in order). 429 waits as told and is not a try; 5xx, a timeout or a network error is
 * tried again after 1, 5 and 15 minutes, then failed; 401, 403, 404, 410 switch the channel off; a 400 five times in
 * a row switches it off too. Never throws.
 */
export async function drainWebhooks(env: Env, opts: { limit: number; minAgeSeconds?: number }): Promise<WebhookDrain> {
  const out: WebhookDrain = { sent: 0, retried: 0, failed: 0, disabled: 0 };
  try {
    if (!(await switchedOn(env))) return out;
    const claimed = await claimWebhooks(env.DB, opts.limit, opts.minAgeSeconds ?? 0);
    if (claimed.length === 0) return out;
    const club = await getConfigValue(env.DB, 'CLUB_NAME', 'HBAC');
    const base = await appUrl(env, '');
    const byChannel = new Map<number, ClaimedWebhook[]>();
    for (const r of claimed) byChannel.set(r.channel_id, [...(byChannel.get(r.channel_id) ?? []), r]);
    await Promise.all([...byChannel].map(async ([channelId, rows]) => {
      const channel = await getChannelRow(env.DB, channelId);
      const secret = channel?.secret_enc ? await decryptSecret(env, channel.secret_enc) : '';
      for (const row of rows) {
        const res = await sendOne(env, channel, secret, row, club, base);
        out.sent += res.sent;
        out.retried += res.retried;
        out.failed += res.failed;
        out.disabled += res.disabled;
        if (res.stop) {
          // Claimed for this run and not reached: back to the queue untouched.
          await releaseWebhooks(env.DB, rows.slice(rows.indexOf(row) + 1).map((r) => r.id));
          break;
        }
      }
    }));
    if (out.failed || out.disabled) {
      await logEvent(env.DB, 'WARN', 'WEBHOOKS', `sent=${out.sent} retried=${out.retried} failed=${out.failed} disabled=${out.disabled}`);
    }
  } catch (e) {
    await logEvent(env.DB, 'WARN', 'WEBHOOKS_FAILED', cleanWebhookError(String(e))).catch(() => undefined);
  }
  return out;
}

async function sendOne(env: Env, channel: ChannelRow | null, secret: string, row: ClaimedWebhook, club: string, base: string): Promise<WebhookDrain & { stop: boolean }> {
  const res = { sent: 0, retried: 0, failed: 0, disabled: 0, stop: false };
  if (!channel) {
    await failWebhook(env.DB, row.id, row.channel_id, 'Kênh đã bị xoá.');
    return { ...res, failed: 1 };
  }
  const payload = JSON.parse(row.payload_json) as WebhookPayload;
  const msg: WebhookMessage = {
    id: row.event_key,
    kind: payload.kind,
    title: stagingPrefix(env, payload.title),
    body: payload.body,
    url: `${base}${payload.link}`,
    occurredAt: vnIso(row.created_at),
    club,
  };
  const outcome = await sendToChannel(env, { provider: channel.provider as WebhookProvider, target: targetOf(channel), secret }, msg);
  if (outcome.status === 'ok') {
    await markWebhookSent(env.DB, row.id, channel.id);
    return { ...res, sent: 1 };
  }
  const error = cleanWebhookError(outcome.error, [secret]);
  if (outcome.status === 'retry') {
    if (outcome.rateLimited) {
      await rescheduleWebhook(env.DB, row.id, channel.id, outcome.afterSeconds ?? 60, error, false);
      return { ...res, retried: 1, stop: true };
    }
    if (row.attempts >= WEBHOOK_MAX_ATTEMPTS) {
      await failWebhook(env.DB, row.id, channel.id, error);
      return { ...res, failed: 1 };
    }
    await rescheduleWebhook(env.DB, row.id, channel.id, RETRY_SECONDS[Math.min(row.attempts, RETRY_SECONDS.length) - 1] ?? 900, error, true);
    return { ...res, retried: 1 };
  }
  await failWebhook(env.DB, row.id, channel.id, error, outcome.malformed);
  let switchOff = outcome.disable ? error : null;
  if (!switchOff && outcome.malformed && (await countRefusal(env.DB, channel.id)) >= REFUSALS_BEFORE_OFF) switchOff = `Kênh từ chối ${REFUSALS_BEFORE_OFF} tin liên tiếp nên đã tự tắt. ${error}`;
  if (switchOff) {
    await disableChannel(env.DB, channel.id, switchOff);
    await logEvent(env.DB, 'WARN', 'WEBHOOK_DISABLED', `"${channel.name}" (${channel.provider}): ${switchOff}`);
    return { ...res, failed: 1, disabled: 1, stop: true };
  }
  return { ...res, failed: 1 };
}

/** The hourly clean-up (Plan DV 1). */
export async function purgeWebhooks(env: Env): Promise<void> {
  await purgeWebhookRows(env.DB);
}
