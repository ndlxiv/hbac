import { createHmac } from 'node:crypto';
import { CLUB_WEBHOOK_KINDS, WEBHOOK_KINDS, type NotificationKind } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { buildDiscord } from '../src/webhooks/discord';
import { buildGeneric, signGeneric } from '../src/webhooks/generic';
import { buildNtfy } from '../src/webhooks/ntfy';
import { checkTarget, cleanWebhookError } from '../src/webhooks/safety';
import { classify, findTelegramChatsWith, retryAfterSeconds, sendToChannel, type FetchLike } from '../src/webhooks/send';
import { buildTelegram, chatsFromUpdates, escapeTelegramHtml } from '../src/webhooks/telegram';
import type { ChannelConfig, WebhookEnv, WebhookMessage } from '../src/webhooks/types';

/** Plan DV 1: the four adapters build what each provider takes, and nothing leaves for an address that is not allowed. */

const env: WebhookEnv = { ENVIRONMENT: 'production' };
const msg: WebhookMessage = {
  id: 'n:12',
  kind: 'ANNOUNCEMENT',
  title: 'Họp CLB <b>@everyone</b>',
  body: 'Thứ Bảy 19:00 & mang laptop',
  url: 'https://hbac.io.vn/notifications',
  occurredAt: '2026-12-03T10:00:00+07:00',
  club: 'HBAC',
};
const DISCORD = 'https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz_-ABCDEF';
const TG_TOKEN = '123456789:AAEhBOweik6ad9r_QXMENQjcrnTzlmBlfXY';

describe('what the club channel kinds are', () => {
  it('are notification kinds, grouped, and only the news group carries text', () => {
    const all: NotificationKind[] = WEBHOOK_KINDS;
    expect(all.sort()).toEqual(['ANNOUNCEMENT', 'BILL_PENDING_APPROVAL', 'CAMPAIGN_PENDING', 'DOC_UPDATED', 'EVENT_CANCELLED', 'EVENT_CHANGED', 'EVENT_NEW', 'EVENT_REMINDER', 'REIMBURSE_TO_PAY', 'TASK_SUBMITTED']);
    for (const k of WEBHOOK_KINDS) expect(CLUB_WEBHOOK_KINDS[k].withBody).toBe(CLUB_WEBHOOK_KINDS[k].group === 'news');
  });
  it('never include what goes to one person', () => {
    for (const personal of ['PAYMENT_CLAIMED', 'PAYMENT_APPROVED', 'BILL_NEW', 'ROLE_GRANTED', 'TASK_ASSIGNED', 'DEBT_REMINDER', 'BILL_APPROVED']) {
      expect(WEBHOOK_KINDS).not.toContain(personal);
    }
  });
});

describe('each provider gets its own shape', () => {
  it('ntfy: JSON with the topic, the click target and a token when there is one', () => {
    const cfg: ChannelConfig = { provider: 'ntfy', target: { origin: 'https://ntfy.sh', topic: 'hbac-clb' }, secret: 'tk_abc' };
    const p = buildNtfy(cfg, msg);
    expect(p.url).toBe('https://ntfy.sh/');
    expect(p.init.headers.authorization).toBe('Bearer tk_abc');
    const body = JSON.parse(p.init.body);
    expect(body).toMatchObject({ topic: 'hbac-clb', title: msg.title, message: msg.body, click: msg.url });
    expect(buildNtfy({ ...cfg, secret: '' }, msg).init.headers.authorization).toBeUndefined();
  });

  it('discord: an embed, wait=true, a thread, and no mention can fire', () => {
    const p = buildDiscord(env, { provider: 'discord', target: { threadId: '555' }, secret: DISCORD }, msg)!;
    const url = new URL(p.url);
    expect(url.origin + url.pathname).toBe(DISCORD);
    expect(url.searchParams.get('wait')).toBe('true');
    expect(url.searchParams.get('thread_id')).toBe('555');
    const body = JSON.parse(p.init.body);
    expect(body.allowed_mentions).toEqual({ parse: [] });
    expect(body.embeds[0]).toMatchObject({ title: msg.title, url: msg.url, description: msg.body, footer: { text: 'HBAC' } });
    expect(buildDiscord(env, { provider: 'discord', target: {}, secret: 'https://evil.example/api/webhooks/1/2' }, msg)).toBeNull();
  });

  it('telegram: HTML escaped, the button, the thread, always api.telegram.org', () => {
    expect(escapeTelegramHtml('a & <b> c')).toBe('a &amp; &lt;b&gt; c');
    const p = buildTelegram(env, { provider: 'telegram', target: { chatId: '-100123', threadId: '7' }, secret: TG_TOKEN }, msg);
    expect(p.url).toBe(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`);
    const body = JSON.parse(p.init.body);
    expect(body).toMatchObject({ chat_id: '-100123', parse_mode: 'HTML', message_thread_id: 7 });
    expect(body.text).toBe('<b>Họp CLB &lt;b&gt;@everyone&lt;/b&gt;</b>\nThứ Bảy 19:00 &amp; mang laptop');
    expect(body.reply_markup.inline_keyboard[0][0]).toEqual({ text: 'Mở trên HBAC', url: msg.url });
  });

  it('generic: signs <timestamp>.<body> with HMAC-SHA256 so a receiver can refuse an old one', async () => {
    const cfg: ChannelConfig = { provider: 'generic', target: { url: 'https://hooks.example.com/in' }, secret: 'khoa-ky' };
    const p = await buildGeneric(cfg, msg, 1_780_000_000);
    expect(p.init.headers['x-hbac-event']).toBe('ANNOUNCEMENT');
    expect(p.init.headers['x-hbac-timestamp']).toBe('1780000000');
    const expected = createHmac('sha256', 'khoa-ky').update(`1780000000.${p.init.body}`).digest('hex');
    expect(p.init.headers['x-hbac-signature']).toBe(`sha256=${expected}`);
    expect(await signGeneric('khoa-ky', '1780000000', p.init.body)).toBe(expected);
    expect(JSON.parse(p.init.body)).toEqual({ id: 'n:12', kind: 'ANNOUNCEMENT', title: msg.title, body: msg.body, url: msg.url, occurredAt: msg.occurredAt, club: 'HBAC' });
    expect((await buildGeneric({ ...cfg, secret: '' }, msg)).init.headers['x-hbac-signature']).toBeUndefined();
  });
});

describe('where a channel may send', () => {
  const ok = (provider: Parameters<typeof checkTarget>[1], target: Parameters<typeof checkTarget>[2], secret = '') => checkTarget(env, provider, target, secret);

  it('discord only to discord.com or discordapp.com webhooks', () => {
    expect(ok('discord', {}, DISCORD).ok).toBe(true);
    expect(ok('discord', {}, DISCORD.replace('discord.com', 'discordapp.com')).ok).toBe(true);
    for (const bad of [DISCORD.replace('discord.com', 'discord.com.evil.io'), DISCORD.replace('https', 'http'), 'https://discord.com/api/webhooks/1/2', DISCORD + '?x=1', 'https://user:p@discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz']) {
      expect(ok('discord', {}, bad).ok, bad).toBe(false);
    }
  });

  it('telegram takes a token and a chat, never an address', () => {
    expect(ok('telegram', { chatId: '-1001234567890' }, TG_TOKEN)).toEqual({ ok: true, target: { chatId: '-1001234567890' } });
    expect(ok('telegram', { chatId: '@hbac_club', threadId: '4' }, TG_TOKEN).ok).toBe(true);
    expect(ok('telegram', { chatId: 'abc' }, TG_TOKEN).ok).toBe(false);
    expect(ok('telegram', { chatId: '1' }, 'not-a-token').ok).toBe(false);
  });

  it('ntfy and generic: https, a public name, never an IP, an internal host, credentials or the club itself', () => {
    expect(ok('ntfy', { origin: 'https://ntfy.sh', topic: 'abc_DEF-1' })).toEqual({ ok: true, target: { origin: 'https://ntfy.sh', topic: 'abc_DEF-1' } });
    expect(ok('ntfy', { origin: 'https://ntfy.sh', topic: 'có dấu' }).ok).toBe(false);
    expect(ok('ntfy', { origin: 'https://ntfy.sh/path', topic: 'a' }).ok).toBe(false);
    for (const url of ['http://hooks.example.com/x', 'https://127.0.0.1/x', 'https://10.0.0.5/x', 'https://[::1]/x', 'https://localhost/x', 'https://printer.local/x', 'https://db.internal/x', 'https://intranet/x', 'https://u:p@hooks.example.com/x', 'https://hbac.io.vn/api', 'https://staging.hbac.io.vn/x', 'https://hooks.example.com:8443/x']) {
      expect(ok('generic', { url }).ok, url).toBe(false);
    }
    expect(ok('generic', { url: 'https://hooks.example.com/in?x=1' }).ok).toBe(true);
  });

  it('the local http stand-in works only in development and only for its own origin', () => {
    const dev: WebhookEnv = { ENVIRONMENT: 'development', WEBHOOK_TEST_ORIGIN: 'http://127.0.0.1:8797' };
    expect(checkTarget(dev, 'generic', { url: 'http://127.0.0.1:8797/hook' }, '').ok).toBe(true);
    expect(checkTarget(dev, 'generic', { url: 'http://127.0.0.1:9999/hook' }, '').ok).toBe(false);
    expect(checkTarget({ ...dev, ENVIRONMENT: 'production' }, 'generic', { url: 'http://127.0.0.1:8797/hook' }, '').ok).toBe(false);
    expect(checkTarget({ ...dev, ENVIRONMENT: 'staging' }, 'generic', { url: 'http://127.0.0.1:8797/hook' }, '').ok).toBe(false);
  });
});

describe('an error never carries what opens the channel', () => {
  it('removes the secret, addresses, bot tokens and long tokens', () => {
    const raw = `POST ${DISCORD} failed: token ${TG_TOKEN} and abcdefghijklmnopqrstuvwxyz0123456789 / Bearer tk_secret_value`;
    const clean = cleanWebhookError(raw, ['tk_secret_value', DISCORD]);
    for (const leak of ['discord.com', TG_TOKEN, 'abcdefghijklmnopqrstuvwxyz', 'tk_secret_value', '123456789012345678']) expect(clean).not.toContain(leak);
    expect(cleanWebhookError('x'.repeat(500)).length).toBeLessThanOrEqual(200);
  });
});

describe('what an answer means', () => {
  const h = (v: Record<string, string> = {}) => ({ get: (k: string) => v[k.toLowerCase()] ?? null });
  it('2xx sent; 429 waits as told without being a failure; 5xx retries', () => {
    expect(classify(204, h(), '', [])).toEqual({ status: 'ok' });
    expect(classify(429, h({ 'retry-after': '30' }), '', [])).toMatchObject({ status: 'retry', afterSeconds: 30, rateLimited: true });
    expect(retryAfterSeconds(h(), '{"retry_after": 2.2}')).toBe(3);
    expect(retryAfterSeconds(h(), '{"parameters":{"retry_after": 9}}')).toBe(9);
    expect(retryAfterSeconds(h({ 'retry-after': '99999' }), '')).toBe(3600);
    expect(classify(502, h(), '', [])).toMatchObject({ status: 'retry' });
  });
  it('401, 403, 404 and 410 switch the channel off; a plain 400 only fails the message', () => {
    for (const s of [401, 403, 404, 410]) expect(classify(s, h(), '', [])).toMatchObject({ status: 'dead', disable: true });
    expect(classify(400, h(), 'bad', [])).toMatchObject({ status: 'dead', disable: false });
    expect(classify(302, h(), '', [])).toMatchObject({ status: 'dead', disable: false });
  });
});

describe('sending', () => {
  const cfg: ChannelConfig = { provider: 'generic', target: { url: 'https://hooks.example.com/in' }, secret: 'khoa' };
  const answer = (status: number, body = ''): FetchLike => async (_u, init) => {
    expect(init.redirect).toBe('manual');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    return new Response(body, { status });
  };
  it('sends with no redirects and a timeout, and reports the outcome', async () => {
    expect(await sendToChannel(env, cfg, msg, answer(200))).toEqual({ status: 'ok' });
    expect(await sendToChannel(env, cfg, msg, answer(410, 'gone'))).toMatchObject({ status: 'dead', disable: true });
  });
  it('a network error or a timeout is a retry whose words hold no address', async () => {
    const boom: FetchLike = async () => { throw new TypeError('fetch failed https://hooks.example.com/in?token=abc'); };
    const out = await sendToChannel(env, cfg, msg, boom);
    expect(out).toMatchObject({ status: 'retry' });
    expect(JSON.stringify(out)).not.toContain('hooks.example.com');
    const slow: FetchLike = async () => { throw Object.assign(new Error('x'), { name: 'TimeoutError' }); };
    expect((await sendToChannel(env, cfg, msg, slow) as { error: string }).error).toContain('5 giây');
  });
  it('an address no longer allowed is not called at all', async () => {
    let called = false;
    const out = await sendToChannel(env, { ...cfg, target: { url: 'https://127.0.0.1/x' } }, msg, async () => { called = true; return new Response('', { status: 200 }); });
    expect(called).toBe(false);
    expect(out).toMatchObject({ status: 'dead', disable: true });
  });
  it('the bot token never comes back in what a failed Telegram call says', async () => {
    const tg: ChannelConfig = { provider: 'telegram', target: { chatId: '-1001' }, secret: TG_TOKEN };
    const out = await sendToChannel(env, tg, msg, answer(400, `Bad Request: chat not found for ${TG_TOKEN}`));
    expect(JSON.stringify(out)).not.toContain(TG_TOKEN);
  });
});

describe('what Telegram refuses, in words that say what to do (Plan DX 6)', () => {
  const tg: ChannelConfig = { provider: 'telegram', target: { chatId: '-1001' }, secret: TG_TOKEN };
  const refuse = (status: number, body: object): FetchLike => async () => new Response(JSON.stringify(body), { status });
  const notFound = { ok: false, error_code: 400, description: 'Bad Request: chat not found' };
  const migrated = { ok: false, error_code: 400, description: 'Bad Request: group chat was upgraded to a supergroup chat', parameters: { migrate_to_chat_id: -1002003004005 } };
  const hooked = { ok: false, error_code: 409, description: "Conflict: can't use getUpdates method while webhook is active; use deleteWebhook to delete the webhook first" };

  it('chat not found: the same outcome as any 400, with the thing to check', async () => {
    const out = await sendToChannel(env, tg, msg, refuse(400, notFound));
    expect(out).toMatchObject({ status: 'dead', disable: false, malformed: true });
    expect((out as { error: string }).error).toMatch(/không tìm thấy chat.*Chat ID/);
    expect((out as { error: string }).error).not.toContain('Bad Request');
  });
  it('a group that became a supergroup: the new Chat ID', async () => {
    const out = await sendToChannel(env, tg, msg, refuse(400, migrated));
    expect(out).toMatchObject({ status: 'dead', disable: false, malformed: true });
    expect((out as { error: string }).error).toContain('-1002003004005');
    expect(cleanWebhookError((out as { error: string }).error, [TG_TOKEN])).toContain('-1002003004005');
  });
  it('409: the bot has a webhook elsewhere', async () => {
    const found = await findTelegramChatsWith(env, TG_TOKEN, refuse(409, hooked));
    expect(found.error).toMatch(/bot đang bật webhook/i);
    expect(found.error).not.toContain('Conflict');
  });
  it('keeps the token out, and leaves other refusals and other providers as they were', async () => {
    const out = await sendToChannel(env, tg, msg, refuse(400, { description: `Bad Request: nothing ${TG_TOKEN}` }));
    expect((out as { error: string }).error).toContain('Kênh không nhận tin này');
    expect(JSON.stringify(out)).not.toContain(TG_TOKEN);
    const other = await sendToChannel(env, { provider: 'generic', target: { url: 'https://hooks.example.com/in' }, secret: '' }, msg, refuse(400, notFound));
    expect((other as { error: string }).error).toContain('Kênh không nhận tin này');
  });
});

describe('every request names itself (Plan DX 7)', () => {
  it('sends a User-Agent to each provider and to getUpdates', async () => {
    const seen: string[] = [];
    const record: FetchLike = async (_u, init) => {
      seen.push(new Headers(init.headers).get('user-agent') ?? '');
      return new Response(JSON.stringify({ ok: true, result: [] }), { status: 200 });
    };
    const channels: ChannelConfig[] = [
      { provider: 'ntfy', target: { origin: 'https://ntfy.sh', topic: 'a' }, secret: '' },
      { provider: 'discord', target: {}, secret: DISCORD },
      { provider: 'telegram', target: { chatId: '1' }, secret: TG_TOKEN },
      { provider: 'generic', target: { url: 'https://hooks.example.com/in' }, secret: 'k' },
    ];
    for (const c of channels) await sendToChannel(env, c, msg, record);
    await findTelegramChatsWith(env, TG_TOKEN, record);
    expect(seen).toEqual(Array(5).fill('HBAC-Webhook/1.0'));
  });
});

describe('finding the Telegram groups', () => {
  it('lists the groups that wrote to the bot, groups before private chats, with their topics', () => {
    const chats = chatsFromUpdates([
      { message: { chat: { id: 5, first_name: 'An', type: 'private' } } },
      { message: { chat: { id: -100123, title: 'CLB HBAC', type: 'supergroup' }, message_thread_id: 9, is_topic_message: true } },
      { my_chat_member: { chat: { id: -100123, title: 'CLB HBAC', type: 'supergroup' } } },
      { channel_post: { chat: { id: -100999, title: 'Tin', type: 'channel' } } },
    ]);
    expect(chats).toEqual([
      { chatId: '-100123', title: 'CLB HBAC', type: 'supergroup', threadIds: ['9'] },
      { chatId: '-100999', title: 'Tin', type: 'channel', threadIds: [] },
      { chatId: '5', title: 'An', type: 'private', threadIds: [] },
    ]);
  });
  it('reads getUpdates through the allowed host and keeps the token out of its errors', async () => {
    let seen = '';
    const fetchOk: FetchLike = async (u) => { seen = u; return new Response(JSON.stringify({ ok: true, result: [] }), { status: 200 }); };
    expect(await findTelegramChatsWith(env, TG_TOKEN, fetchOk)).toEqual({ chats: [], error: null });
    expect(seen.startsWith('https://api.telegram.org/bot')).toBe(true);
    // Plan DX 6: the newest 100 updates, however long the queue is.
    expect(new URL(seen).searchParams.get('offset')).toBe('-100');
    const r = await findTelegramChatsWith(env, TG_TOKEN, async () => new Response(`unauthorized ${TG_TOKEN}`, { status: 401 }));
    expect(r.error).toBeTruthy();
    expect(r.error).not.toContain(TG_TOKEN);
    expect((await findTelegramChatsWith(env, 'bad', fetchOk)).error).toBeTruthy();
  });
});
