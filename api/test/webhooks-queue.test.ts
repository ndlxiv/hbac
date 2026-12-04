import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';
import { deleteAnnouncement, deliver, deliverEach, sendAnnouncement } from '../src/domain/inbox';
import { remindEventsDue } from '../src/domain/event-reminders';
import { eventCreated } from '../src/domain/events';
import { WEBHOOKS_NOW, deleteWebhookChannel, drainWebhooks, listWebhookChannels, purgeWebhooks, queueWebhooks, saveWebhookChannel, testWebhookChannel, webhookPayload } from '../src/domain/webhooks';
import { mailTick } from '../src/scheduled';
import type { Env } from '../src/env';

/** Plan DV 2: one message per event and channel, only for the club's kinds, retried, switched off when refused. */

const HOOK = 'https://hooks.example.com/in';
const admin = { memberId: '1', fullName: 'Quản trị', email: 'a@x.vn', permissions: [], roles: [{ id: 1, name: 'Quản trị viên', isSystem: true }] } as never;
let calls: Array<{ url: string; body: string; headers: Record<string, string> }>;
let answers: Array<number | 'throw'>;

function setup(over: Partial<Env> = {}) {
  const db = sqliteD1();
  for (const [k, v] of [['PUBLIC_APP_URL', 'https://hbac.io.vn/'], ['CLUB_NAME', 'HBAC']]) db.raw.prepare('INSERT INTO system_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, v);
  for (let i = 1; i <= 4; i++) db.raw.prepare('INSERT INTO members (id, full_name, email) VALUES (?, ?, ?)').run(i, `Thành viên ${i}`, `m${i}@x.vn`);
  const env = { DB: db, CACHE: memoryKv(), ENVIRONMENT: 'production', CONFIG_ENCRYPTION_KEY: 'k'.repeat(40), ...over } as unknown as Env;
  const channel = async (name = 'Kênh chung', kinds: string[] = ['ANNOUNCEMENT', 'EVENT_NEW', 'REIMBURSE_TO_PAY', 'BILL_PENDING_APPROVAL']) =>
    (await saveWebhookChannel(env, admin, { name, provider: 'generic', target: { url: HOOK }, secret: 'khoa-ky-bi-mat', kinds, enabled: true })).id;
  const outbox = () => db.raw.prepare('SELECT id, channel_id, event_key, status, attempts, error, payload_json FROM webhook_outbox ORDER BY id').all() as Array<{ id: number; channel_id: number; event_key: string; status: string; attempts: number; error: string | null; payload_json: string }>;
  const chan = (id: number) => db.raw.prepare('SELECT * FROM webhook_channels WHERE id = ?').get(id) as { enabled: number; failures: number; disabled_reason: string | null; last_error: string | null; last_sent_at: string | null };
  const due = () => db.raw.exec("UPDATE webhook_outbox SET next_at = datetime('now', '+7 hours', '-1 minute'), claimed_at = NULL WHERE status = 'pending'");
  return { env, db, channel, outbox, chan, due };
}

beforeEach(() => {
  calls = [];
  answers = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push({ url, body: String(init.body), headers: init.headers as Record<string, string> });
    const a = answers.shift() ?? 200;
    if (a === 'throw') throw new TypeError('fetch failed');
    return new Response(a === 429 ? '{"retry_after": 12}' : '', { status: a });
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('what leaves, and what never does', () => {
  it('only the club kinds; the news ones only for the whole club; work kinds carry no text', () => {
    const base = { title: 'T', body: 'nội dung', link: '/x' };
    expect(webhookPayload({ ...base, kind: 'EVENT_NEW', audience: { kind: 'all' } })).toMatchObject({ kind: 'EVENT_NEW', body: 'nội dung', link: '/x' });
    expect(webhookPayload({ ...base, kind: 'EVENT_NEW', audience: { kind: 'roles', roleIds: [1] } })).toBeNull();
    expect(webhookPayload({ ...base, kind: 'EVENT_NEW' })).toBeNull();
    expect(webhookPayload({ ...base, kind: 'PAYMENT_APPROVED', audience: { kind: 'all' } })).toBeNull();
    expect(webhookPayload({ ...base, kind: 'TASK_ASSIGNED', audience: { kind: 'all' } })).toBeNull();
    expect(webhookPayload({ ...base, kind: 'TASK_SUBMITTED' })).toMatchObject({ body: '' });
    expect(webhookPayload({ title: 'Cần hoàn 500.000 đ cho An', body: 'chi tiết', link: '//evil.example', kind: 'REIMBURSE_TO_PAY' })).toEqual({ kind: 'REIMBURSE_TO_PAY', title: 'Có khoản chờ hoàn tiền', body: '', link: '/' });
    expect(webhookPayload({ ...base, body: 'x'.repeat(900), kind: 'ANNOUNCEMENT', audience: { kind: 'all' } })!.body.length).toBe(300);
    expect(webhookPayload({ ...base, title: 'Mua đồ cho Lê An', kind: 'BILL_PENDING_APPROVAL' })).toMatchObject({ title: 'Có khoản chờ duyệt', body: '' });
    expect(webhookPayload({ ...base, body: 'Gọi 090 123 4567, gửi tới tv@example.com hoặc https://example.com/qr', kind: 'ANNOUNCEMENT', audience: { kind: 'all' } })?.body).toBe('Gọi …, gửi tới … hoặc …');
  });
});

describe('what is taken out of club news (Plan DX 2)', () => {
  const excerpt = (text: string) => webhookPayload({ title: text, body: text, link: '/', kind: 'ANNOUNCEMENT', audience: { kind: 'all' } })!;

  it.each([
    'Tuyển Gen 2026-2027',
    'Năm học 2025 - 2026',
    'Hạn nộp 2026-12-05',
    'Từ 2026-12-05 - 2026-12-10',
    'Từ 05/12/2026 đến 10/12/2026',
    'Đợt 05.12.2026 - 10.12.2026',
    'Đợt 05-12-2026 - 10-12-2026',
    'Họp 19:00 - 21:30, 07h00 - 11h00',
    'Phòng 302 - 303 - 304',
    'Phí 500.000 đ cho 30 người',
    'Giải thưởng 100000 đ',
    'Khoá 2025 2026',
    'Phòng 302 303 304',
  ])('keeps years, dates, times and rooms: %s', (text) => {
    expect(excerpt(text)).toMatchObject({ title: text, body: text });
  });

  it.each([
    ['Gọi 0901234567 nhé', 'Gọi … nhé'],
    ['Gọi 090 123 4567 nhé', 'Gọi … nhé'],
    ['Gọi 090.123.4567 nhé', 'Gọi … nhé'],
    ['Gọi 090-123-4567 nhé', 'Gọi … nhé'],
    ['Gọi 090 - 123 - 4567 nhé', 'Gọi … nhé'],
    ['Gọi (090) 123 4567 nhé', 'Gọi … nhé'],
    ['Gọi +84 90 123 4567 nhé', 'Gọi … nhé'],
    ['Gọi (+84) 90-123-4567 nhé', 'Gọi … nhé'],
    ['Gọi +84901234567 nhé', 'Gọi … nhé'],
    ['Máy bàn 024 3869 2008', 'Máy bàn …'],
    ['Gọi 090 123 4567 - 091 234 5678', 'Gọi … - …'],
    ['Số tài khoản 1903123456 tại TCB', 'Số tài khoản … tại TCB'],
    ['Mã 1234567', 'Mã …'],
    ['STK 1903 1234 5678 tại TCB', 'STK … tại TCB'],
    ['STK 1234 567 890', 'STK …'],
    ['STK 1903123456 78 nhé', 'STK … nhé'],
    ['Chuyển 100 000 000 000 đ', 'Chuyển … đ'],
    ['Chuyển 1.500.000 đ', 'Chuyển … đ'],
    ['Quỹ còn 12.345.678đ', 'Quỹ còn …đ'],
  ])('takes out a phone, a long number or a grouped amount: %s', (text, expected) => {
    expect(excerpt(text)).toMatchObject({ title: expected, body: expected });
  });
});

describe('queueing from the inbox', () => {
  it('a delivery to many people is one message for each channel that wants it, and goes out once', async () => {
    const { env, channel, outbox } = setup();
    const a = await channel('A');
    const b = await channel('B');
    await deliver(env, [1, 2, 3, 4], { kind: 'EVENT_NEW', title: 'Sự kiện mới: Dã ngoại', body: 'Bạn được mời lúc 19:00', link: '/home', audience: { kind: 'all' } });
    // Channel A wants no EVENT_NEW in this setup beyond the defaults, both do: two channels, one message each.
    expect(outbox().map((r) => [r.channel_id, r.status])).toEqual([[a, 'sent'], [b, 'sent']]);
    expect(new Set(outbox().map((r) => r.event_key)).size).toBe(1);
    expect(calls).toHaveLength(2);
    const sent = JSON.parse(calls[0]!.body) as { title: string; url: string; body: string };
    expect(sent).toMatchObject({ title: 'Sự kiện mới: Dã ngoại', url: 'https://hbac.io.vn/home', body: 'Bạn được mời lúc 19:00' });
    // The same event again (a retried write) queues nothing new.
    await queueWebhooks(env, [{ key: outbox()[0]!.event_key, kind: 'EVENT_NEW', title: 'x', body: '', link: '/', audience: { kind: 'all' } }]);
    expect(outbox()).toHaveLength(2);
  });

  it('a notice to a role, a Ban, a few people, or one person leaves nothing', async () => {
    const { env, channel, outbox } = setup();
    await channel();
    await deliver(env, [1, 2], { kind: 'EVENT_NEW', title: 'Sự kiện', body: '', link: '/home', audience: { kind: 'roles', roleIds: [3] } });
    await deliver(env, [1, 2], { kind: 'EVENT_NEW', title: 'Sự kiện', body: '', link: '/home', audience: { kind: 'teams', teamIds: [3] } });
    await deliver(env, [1, 2], { kind: 'EVENT_NEW', title: 'Sự kiện', body: '', link: '/home' });
    await deliver(env, [1], { kind: 'PAYMENT_APPROVED', title: 'Đã duyệt', body: '200.000 đ', link: '/home' });
    expect(outbox()).toEqual([]);
    expect(calls).toEqual([]);
  });

  it('a work kind goes with its title and link only, even when the app text holds an amount and a name', async () => {
    const { env, channel } = setup();
    await channel();
    await deliver(env, [2, 3], { kind: 'REIMBURSE_TO_PAY', title: 'Cần hoàn 500.000 đ cho Lê An', body: 'Mua nước cho buổi họp', link: '/bills?section=work&bill=abc' });
    expect(calls).toHaveLength(1);
    const sent = JSON.parse(calls[0]!.body) as { title: string; body: string; url: string };
    expect(sent.title).toBe('Có khoản chờ hoàn tiền');
    expect(sent.body).toBe('');
    expect(JSON.stringify(sent)).not.toMatch(/500|Lê An|nước/);
    expect(sent.url).toBe('https://hbac.io.vn/bills?section=work&bill=abc');
  });

  it('deliverEach with the same notice for many people is one message', async () => {
    const { env, channel, outbox } = setup();
    await channel();
    const item = (memberId: number) => ({ memberId, kind: 'EVENT_NEW' as const, title: 'Sự kiện mới: Họp', body: 'b', link: '/home', audience: { kind: 'all' as const } });
    await deliverEach(env, [item(1), item(2), item(3)]);
    expect(outbox()).toHaveLength(1);
    expect(calls).toHaveLength(1);
  });

  it('deliverEach gives different notices to the same member different outbox keys', async () => {
    const { env, channel, outbox } = setup();
    await channel();
    await deliverEach(env, ['Họp', 'Dã ngoại'].map((title) => ({
      memberId: 1, kind: 'EVENT_NEW', title, body: '', link: '/home', audience: { kind: 'all' },
    })));
    expect(outbox().map((r) => r.event_key)).toEqual(['n:1', 'n:2']);
  });

  it('an event for the whole club goes to the channels; one for a Ban does not', async () => {
    const { env, channel, outbox } = setup();
    await channel();
    await eventCreated(env, { title: 'Dã ngoại', startsAt: '2026-12-20T08:00', location: null, audience: { kind: 'all' } }, [1, 2, 3], '4');
    await eventCreated(env, { title: 'Họp ban', startsAt: '2026-12-21T08:00', location: null, audience: { kind: 'teams', teamIds: [1] } }, [1], '4');
    expect(outbox()).toHaveLength(1);
    expect((JSON.parse(calls[0]!.body) as { title: string }).title).toBe('Sự kiện mới: Dã ngoại');
  });

  it('an announcement goes only when it is for everyone, keyed by the announcement', async () => {
    const { env, channel, outbox } = setup();
    await channel();
    await sendAnnouncement(env, admin, { title: 'Họp toàn CLB', body: 'Tối thứ Sáu', audience: { kind: 'all' } });
    await sendAnnouncement(env, admin, { title: 'Chỉ vài người', body: '', audience: { kind: 'members', memberIds: ['2', '3'] } });
    expect(outbox().map((r) => r.event_key)).toEqual(['a:1']);
    expect(calls).toHaveLength(1);
  });

  it('withdrawing an announcement drops its waiting messages and keeps the sent ones (Plan DX 3)', async () => {
    const { env, channel, outbox, due } = setup();
    await channel('A', ['ANNOUNCEMENT']);
    await channel('B', ['ANNOUNCEMENT']);
    answers = [200, 500];
    await sendAnnouncement(env, admin, { title: 'Sẽ thu hồi', body: '', audience: { kind: 'all' } });
    await sendAnnouncement(env, admin, { title: 'Giữ lại', body: '', audience: { kind: 'all' } });
    const before = outbox().filter((r) => r.event_key === 'a:1').map((r) => r.status);
    expect(before.sort()).toEqual(['pending', 'sent']);
    await deleteAnnouncement(env, admin, 1);
    expect(outbox().filter((r) => r.event_key === 'a:1').map((r) => r.status)).toEqual(['sent']);
    expect(outbox().filter((r) => r.event_key === 'a:2')).toHaveLength(2);
    const sentBefore = calls.length;
    due();
    await drainWebhooks(env, { limit: 10 });
    expect(calls.slice(sentBefore).map((c) => c.body).join()).not.toContain('Sẽ thu hồi');
  });

  it('an event reminder is one message for its moment, however many runs reach it (Plan DX 4)', async () => {
    const { env, db, channel, outbox } = setup();
    await channel('Nhắc', ['EVENT_REMINDER']);
    db.raw.prepare("INSERT INTO events (id, title, kind, location, starts_at, audience, created_by) VALUES (7, 'Họp CLB', 'meeting', '', '2026-11-28T19:00', '{\"kind\":\"all\"}', 1)").run();
    const now = Date.UTC(2026, 10, 28, 11, 0); // 18:00 in Vietnam, an hour before
    expect((await remindEventsDue(env, now)).people).toBe(4);
    // Someone invited later in the same moment: their own inbox row and no second message.
    db.raw.prepare("INSERT INTO members (id, full_name, email) VALUES (5, 'Mới', 'moi@x.vn')").run();
    expect((await remindEventsDue(env, now + 5 * 60_000)).people).toBe(1);
    expect(outbox().map((r) => r.event_key)).toEqual(['ev:7:60:2026-11-28T19:00']);
    expect(calls).toHaveLength(1);
    expect((db.raw.prepare("SELECT COUNT(*) AS n FROM notifications WHERE kind = 'EVENT_REMINDER'").get() as { n: number }).n).toBe(5);
    // Moved to another hour, it is a new message.
    db.raw.prepare("UPDATE events SET starts_at = '2026-11-28T19:30' WHERE id = 7").run();
    db.raw.prepare("INSERT INTO members (id, full_name, email) VALUES (6, 'Sau nữa', 'sau@x.vn')").run();
    expect((await remindEventsDue(env, now + 35 * 60_000)).people).toBe(1);
    expect(outbox().map((r) => r.event_key)).toEqual(['ev:7:60:2026-11-28T19:00', 'ev:7:60:2026-11-28T19:30']);
  });

  it('a channel that does not list the kind, or is switched off, gets nothing; so does the whole feature when it is off', async () => {
    const { env, db, channel, outbox } = setup();
    const only = await channel('Chỉ việc', ['TASK_SUBMITTED']);
    const off = await channel('Tắt', ['EVENT_NEW']);
    db.raw.prepare('UPDATE webhook_channels SET enabled = 0 WHERE id = ?').run(off);
    await deliver(env, [1], { kind: 'EVENT_NEW', title: 'S', body: '', link: '/home', audience: { kind: 'all' } });
    expect(outbox()).toEqual([]);
    db.raw.prepare("UPDATE system_config SET value = 'false' WHERE key = 'WEBHOOKS_ENABLED'").run();
    await deliver(env, [1], { kind: 'TASK_SUBMITTED', title: 'Chờ duyệt: A', body: 'b', link: '/tasks' });
    expect(outbox()).toEqual([]);
    expect(only).toBeGreaterThan(0);
  });

  it('never throws out of deliver, even when the channel is down or the table is gone', async () => {
    const { env, db, channel } = setup();
    await channel();
    answers = ['throw'];
    await expect(deliver(env, [1], { kind: 'EVENT_NEW', title: 'S', body: '', link: '/home', audience: { kind: 'all' } })).resolves.toBeUndefined();
    db.raw.exec('DROP TABLE webhook_outbox');
    await expect(deliver(env, [1], { kind: 'EVENT_NEW', title: 'S2', body: '', link: '/home', audience: { kind: 'all' } })).resolves.toBeUndefined();
    const inbox = db.raw.prepare('SELECT COUNT(*) AS n FROM notifications').get() as { n: number };
    expect(inbox.n).toBe(2);
  });

  it('sends in the background when the request has defer, and the first run takes at most 5', async () => {
    const pending: Promise<unknown>[] = [];
    const { env, channel, outbox } = setup({ defer: (w) => void pending.push(w) });
    await channel();
    const keys = Array.from({ length: 8 }, (_, i) => ({ key: `n:${i + 1}`, kind: 'ANNOUNCEMENT', title: `T${i}`, body: '', link: '/', audience: { kind: 'all' as const } }));
    await queueWebhooks(env, keys);
    expect(calls).toHaveLength(0);
    await Promise.all(pending);
    expect(calls).toHaveLength(WEBHOOKS_NOW);
    expect(outbox().filter((r) => r.status === 'sent')).toHaveLength(5);
    // The minute job takes the rest, ten at a time, and leaves a message younger than a minute to the run that queued it.
    await mailTick(env);
    expect(calls).toHaveLength(5);
  });

  it('prefixes staging, and the signature header is on a channel with a key', async () => {
    const { env, channel } = setup({ ENVIRONMENT: 'staging' });
    await channel();
    await deliver(env, [1], { kind: 'ANNOUNCEMENT', title: 'Họp', body: '', link: '/notifications', audience: { kind: 'all' } });
    expect((JSON.parse(calls[0]!.body) as { title: string }).title).toBe('[Staging] Họp');
    expect(calls[0]!.headers['x-hbac-signature']).toMatch(/^sha256=[0-9a-f]{64}$/);
  });
});

describe('claiming, retrying and switching off', () => {
  async function queued(extra: Partial<Env> = {}) {
    const s = setup(extra);
    const id = await s.channel();
    answers = [500];
    await deliver(s.env, [1], { kind: 'ANNOUNCEMENT', title: 'Họp', body: '', link: '/notifications', audience: { kind: 'all' } });
    return { ...s, id };
  }

  it('two runs at once send a message once', async () => {
    const s = setup();
    await s.channel();
    await s.db.prepare("INSERT INTO webhook_outbox (channel_id, event_key, payload_json) VALUES (1, 'n:1', ?)").bind(JSON.stringify({ kind: 'ANNOUNCEMENT', title: 'Họp', body: '', link: '/' })).run();
    const [a, b] = await Promise.all([drainWebhooks(s.env, { limit: 5 }), drainWebhooks(s.env, { limit: 5 })]);
    expect(a.sent + b.sent).toBe(1);
    expect(calls).toHaveLength(1);
    expect((await drainWebhooks(s.env, { limit: 5 })).sent).toBe(0);
  });

  it('a server error is tried again after 1, then 5, then 15 minutes, then failed', async () => {
    const { env, db, outbox, due, chan, id } = await queued();
    const wait = () => Math.round((db.raw.prepare("SELECT (julianday(next_at) - julianday(datetime('now', '+7 hours'))) * 86400 AS s FROM webhook_outbox").get() as { s: number }).s);
    expect(outbox()[0]).toMatchObject({ status: 'pending', attempts: 1 });
    expect(wait()).toBeGreaterThan(55);
    expect(wait()).toBeLessThanOrEqual(60);
    expect(chan(id).last_error).toContain('500');
    // Not due yet: the minute job leaves it.
    expect((await drainWebhooks(env, { limit: 10 })).sent).toBe(0);
    for (const [attempt, seconds] of [[2, 300], [3, 900]] as const) {
      answers = [502];
      due();
      await drainWebhooks(env, { limit: 10 });
      expect(outbox()[0]).toMatchObject({ status: 'pending', attempts: attempt });
      expect(Math.abs(wait() - seconds)).toBeLessThanOrEqual(5);
    }
    answers = [503];
    due();
    await drainWebhooks(env, { limit: 10 });
    expect(outbox()[0]).toMatchObject({ status: 'failed', attempts: 4 });
    expect(chan(id).enabled).toBe(1);
    // A later success clears the failure count and the last error.
    await deliver(env, [1], { kind: 'ANNOUNCEMENT', title: 'Khác', body: '', link: '/notifications', audience: { kind: 'all' } });
    expect(chan(id)).toMatchObject({ failures: 0, last_error: null });
    expect(chan(id).last_sent_at).toBeTruthy();
  });

  it('a network error is a retry whose error holds no address', async () => {
    const s = setup();
    await s.channel();
    answers = ['throw'];
    await deliver(s.env, [1], { kind: 'ANNOUNCEMENT', title: 'Họp', body: '', link: '/notifications', audience: { kind: 'all' } });
    expect(s.outbox()[0]).toMatchObject({ status: 'pending', attempts: 1 });
    expect(s.outbox()[0]!.error).not.toContain('hooks.example.com');
  });

  it('a 429 waits as told and is not a try', async () => {
    const s = setup();
    await s.channel();
    answers = [429];
    await deliver(s.env, [1], { kind: 'ANNOUNCEMENT', title: 'Họp', body: '', link: '/notifications', audience: { kind: 'all' } });
    expect(s.outbox()[0]).toMatchObject({ status: 'pending', attempts: 0 });
    const row = s.db.raw.prepare("SELECT (julianday(next_at) - julianday(datetime('now', '+7 hours'))) * 86400 AS s FROM webhook_outbox").get() as { s: number };
    expect(row.s).toBeGreaterThan(5);
    expect(row.s).toBeLessThan(15);
    await deliver(s.env, [1], { kind: 'ANNOUNCEMENT', title: 'Tin tiếp theo', body: '', link: '/notifications', audience: { kind: 'all' } });
    expect((await drainWebhooks(s.env, { limit: 10 })).sent).toBe(0);
    expect(calls).toHaveLength(1);
  });

  it.each([401, 403, 404, 410])('a %i switches the channel off at once, says why and logs it', async (status) => {
    const s = setup();
    const id = await s.channel();
    answers = [status];
    await deliver(s.env, [1], { kind: 'ANNOUNCEMENT', title: 'Họp', body: '', link: '/notifications', audience: { kind: 'all' } });
    expect(s.chan(id)).toMatchObject({ enabled: 0 });
    expect(s.chan(id).disabled_reason).toContain(String(status));
    expect(s.outbox()[0]).toMatchObject({ status: 'failed' });
    const log = s.db.raw.prepare("SELECT level, details FROM system_log WHERE action = 'WEBHOOK_DISABLED'").get() as { level: string; details: string };
    expect(log.level).toBe('WARN');
    expect(log.details).not.toContain('khoa-ky-bi-mat');
    // Nothing more is sent to it.
    await deliver(s.env, [1], { kind: 'ANNOUNCEMENT', title: 'Sau đó', body: '', link: '/notifications', audience: { kind: 'all' } });
    expect(calls).toHaveLength(1);
  });

  it('a 400 fails only its message, five in a row switch the channel off, and a success starts the count again', async () => {
    const s = setup();
    const id = await s.channel();
    const send = async (title: string, status: number) => {
      answers = [status];
      await deliver(s.env, [1], { kind: 'ANNOUNCEMENT', title, body: '', link: '/notifications', audience: { kind: 'all' } });
    };
    for (let i = 0; i < 4; i++) await send(`Bị từ chối ${i}`, 400);
    expect(s.chan(id)).toMatchObject({ enabled: 1, failures: 4 });
    await send('Chuyển hướng', 302);
    expect(s.chan(id)).toMatchObject({ enabled: 1, failures: 0 });
    await send('Bị từ chối', 400);
    await send('Được nhận', 200);
    expect(s.chan(id)).toMatchObject({ enabled: 1, failures: 0 });
    for (let i = 0; i < 5; i++) await send(`Lại bị từ chối ${i}`, 400);
    expect(s.chan(id)).toMatchObject({ enabled: 0 });
    expect(s.chan(id).disabled_reason).toContain('5 tin liên tiếp');
  });

  it('the hourly clean-up drops what was done 14 days ago and gives up on what waited a day', async () => {
    const s = setup();
    await s.channel();
    const put = (key: string, status: string, age: string) =>
      s.db.raw.prepare("INSERT INTO webhook_outbox (channel_id, event_key, payload_json, status, created_at) VALUES (1, ?, '{}', ?, datetime('now', '+7 hours', ?))").run(key, status, age);
    put('old-sent', 'sent', '-15 days');
    put('old-failed', 'failed', '-15 days');
    put('recent-sent', 'sent', '-2 days');
    put('stuck', 'pending', '-2 days');
    await purgeWebhooks(s.env);
    expect(s.outbox().map((r) => [r.event_key, r.status])).toEqual([['recent-sent', 'sent'], ['stuck', 'failed']]);
  });
});

describe('the channels, as the settings screen reads them', () => {
  it('never returns a secret or what is in it, only that one is saved and its end', async () => {
    const s = setup();
    const secret = 'https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz_-ABCDEF';
    const saved = await saveWebhookChannel(s.env, admin, { name: 'Discord', provider: 'discord', target: {}, secret, kinds: ['ANNOUNCEMENT'], enabled: true });
    expect(saved).toMatchObject({ hasSecret: true, secretTail: 'CDEF', provider: 'discord' });
    const list = JSON.stringify(await listWebhookChannels(s.env));
    expect(list).not.toContain('abcdefghijklmnopqrstuvwxyz');
    expect(list).not.toContain('123456789012345678');
    const stored = s.db.raw.prepare('SELECT secret_enc, target_json FROM webhook_channels').get() as { secret_enc: string; target_json: string };
    expect(stored.secret_enc).toMatch(/^v1\./);
    expect(stored.secret_enc + stored.target_json).not.toContain('abcdefghijklmnop');
    const log = s.db.raw.prepare("SELECT details FROM system_log WHERE action = 'WEBHOOK_SAVE'").get() as { details: string };
    expect(log.details).not.toContain('discord.com');
  });

  it('an empty secret keeps the saved one, a new one replaces it, and a changed provider does not inherit it', async () => {
    const s = setup();
    const id = await s.channel();
    const before = (s.db.raw.prepare('SELECT secret_enc FROM webhook_channels').get() as { secret_enc: string }).secret_enc;
    const edited = await saveWebhookChannel(s.env, admin, { id, name: 'Đổi tên', provider: 'generic', target: { url: HOOK }, secret: '', kinds: ['ANNOUNCEMENT'], enabled: true });
    expect(edited).toMatchObject({ name: 'Đổi tên', hasSecret: true });
    expect((s.db.raw.prepare('SELECT secret_enc FROM webhook_channels').get() as { secret_enc: string }).secret_enc).toBe(before);
    await saveWebhookChannel(s.env, admin, { id, name: 'Đổi tên', provider: 'generic', target: { url: HOOK }, secret: 'khoa-moi', kinds: ['ANNOUNCEMENT'], enabled: true });
    expect((await listWebhookChannels(s.env)).channels[0]!.secretTail).toBe('-moi');
    await expect(saveWebhookChannel(s.env, admin, { id, name: 'Telegram', provider: 'telegram', target: { chatId: '-100123' }, secret: '', kinds: ['ANNOUNCEMENT'], enabled: true })).rejects.toThrow(/Token bot/);
  });

  it('never sends a saved ntfy token to another server (Plan DX 1)', async () => {
    const s = setup();
    const base = { name: 'ntfy', provider: 'ntfy', kinds: ['ANNOUNCEMENT'], enabled: true };
    const id = (await saveWebhookChannel(s.env, admin, { ...base, target: { origin: 'https://ntfy.example.com', topic: 'clb' }, secret: 'tk_saved_token' })).id;
    const auth = () => calls[calls.length - 1]!.headers.authorization;

    // The same server written another way: the token stays.
    await testWebhookChannel(s.env, { id, provider: 'ntfy', target: { origin: 'HTTPS://NTFY.Example.com/', topic: 'clb' } });
    expect(auth()).toBe('Bearer tk_saved_token');
    // A test send to another server goes without it; one with a typed token uses that one.
    await testWebhookChannel(s.env, { id, provider: 'ntfy', target: { origin: 'https://other.example.org', topic: 'clb' } });
    expect(calls[calls.length - 1]!.url).toBe('https://other.example.org/');
    expect(auth()).toBeUndefined();
    await testWebhookChannel(s.env, { id, provider: 'ntfy', target: { origin: 'https://other.example.org', topic: 'clb' }, secret: 'tk_typed' });
    expect(auth()).toBe('Bearer tk_typed');

    // Saved with the same server written another way: kept.
    expect(await saveWebhookChannel(s.env, admin, { ...base, id, target: { origin: 'https://NTFY.example.com/', topic: 'clb' }, secret: '' })).toMatchObject({ hasSecret: true, secretTail: 'oken' });
    // Saved with another server and no token typed: the old one is not kept.
    expect(await saveWebhookChannel(s.env, admin, { ...base, id, target: { origin: 'https://other.example.org', topic: 'clb' }, secret: '' })).toMatchObject({ hasSecret: false, secretTail: '' });
    expect((s.db.raw.prepare('SELECT secret_enc FROM webhook_channels WHERE id = ?').get(id) as { secret_enc: string }).secret_enc).toBe('');
    calls = [];
    await deliver(s.env, [1], { kind: 'ANNOUNCEMENT', title: 'Họp', body: '', link: '/notifications', audience: { kind: 'all' } });
    expect(calls[0]!.url).toBe('https://other.example.org/');
    expect(auth()).toBeUndefined();
  });

  it('refuses a bad address, no kind, no name and a missing encryption key', async () => {
    const s = setup();
    const base = { name: 'K', provider: 'generic', target: { url: HOOK }, kinds: ['ANNOUNCEMENT'], enabled: true };
    await expect(saveWebhookChannel(s.env, admin, { ...base, target: { url: 'http://127.0.0.1/x' } })).rejects.toThrow(/https/);
    await expect(saveWebhookChannel(s.env, admin, { ...base, kinds: [] })).rejects.toThrow(/ít nhất một loại/);
    await expect(saveWebhookChannel(s.env, admin, { ...base, kinds: ['PAYMENT_APPROVED'] })).rejects.toThrow(/ít nhất một loại/);
    await expect(saveWebhookChannel(s.env, admin, { ...base, name: ' ' })).rejects.toThrow(/Tên kênh/);
    await expect(saveWebhookChannel({ ...s.env, CONFIG_ENCRYPTION_KEY: undefined } as Env, admin, { ...base, secret: 'x1234567' })).rejects.toThrow(/CONFIG_ENCRYPTION_KEY/);
  });

  it('a test message says what went wrong in words, with no address or token in them', async () => {
    const s = setup();
    const id = await s.channel();
    expect(await testWebhookChannel(s.env, { id, provider: 'generic', target: { url: HOOK } })).toEqual({ ok: true, error: null });
    expect(calls[0]!.headers['x-hbac-signature']).toBeTruthy();
    answers = [404];
    const failed = await testWebhookChannel(s.env, { id, provider: 'generic', target: { url: HOOK } });
    expect(failed.ok).toBe(false);
    expect(failed.error).toContain('404');
    expect(failed.error).not.toContain('hooks.example.com');
    expect((await testWebhookChannel(s.env, { provider: 'generic', target: { url: 'https://10.0.0.1/x' } })).error).toMatch(/tên miền công khai/);
    // A test writes nothing: the channel's own record is as it was.
    expect(s.chan(id).last_error).toBeNull();
  });

  it('a test that gets through clears the last error of the saved channel, not one of an edited form (Plan DX 7)', async () => {
    const s = setup();
    const id = await s.channel();
    const broken = () => s.db.raw.prepare("UPDATE webhook_channels SET last_error = 'Kênh đang lỗi (500).' WHERE id = ?").run(id);
    const form = { id, provider: 'generic', target: { url: HOOK } };
    broken();
    for (const edited of [{ ...form, target: { url: `${HOOK}/khac` } }, { ...form, secret: 'khoa-khac' }]) {
      expect((await testWebhookChannel(s.env, edited)).ok).toBe(true);
      expect(s.chan(id).last_error).toContain('500');
    }
    answers = [500];
    expect((await testWebhookChannel(s.env, form)).ok).toBe(false);
    expect(s.chan(id).last_error).toContain('500');
    expect((await testWebhookChannel(s.env, form)).ok).toBe(true);
    expect(s.chan(id).last_error).toBeNull();
  });

  it('deleting a channel takes its queue with it and is logged without a secret', async () => {
    const s = setup();
    const id = await s.channel();
    answers = [500];
    await deliver(s.env, [1], { kind: 'ANNOUNCEMENT', title: 'Họp', body: '', link: '/notifications', audience: { kind: 'all' } });
    expect(s.outbox()).toHaveLength(1);
    await deleteWebhookChannel(s.env, admin, id);
    expect(s.outbox()).toEqual([]);
    await expect(deleteWebhookChannel(s.env, admin, id)).rejects.toThrow(/Không tìm thấy/);
  });
});
