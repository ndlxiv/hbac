import { describe, expect, it, vi } from 'vitest';
import { PERMISSION_NAMES, type Me } from '@hbac/contract';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';

const sent: Array<{ to: string; subject: string; replyTo?: string; headers?: Record<string, string>; account?: number | null }> = [];
vi.mock('../src/mail/send', () => ({
  openMailSession: async () => ({
    parallel: async () => 1,
    send: async (m: { to: string; subject: string; replyTo?: string; headers?: Record<string, string> }, choice?: { account?: number | null }) => {
      sent.push({ ...m, account: choice?.account });
      return { ok: true, provider: 'test', account: 1 };
    },
    close: async () => undefined,
  }),
}));
const notified: unknown[] = [];
vi.mock('../src/domain/events', () => ({ mailReplied: async (_e: unknown, r: unknown) => void notified.push(r), mailArrived: async (_e: unknown, r: unknown) => void notified.push({ arrived: r }) }));

import { replyToken, verifyReplyToken } from '../src/lib/crypto';
import { archiveMailThread, failsAuthentication, getMailThread, listMailThreads, purgeOldThreads, receiveReply, replyAddressFor, replyMailThread } from '../src/domain/mail-replies';
import type { Env } from '../src/env';

/** Plan CG 7: replies to a campaign filed under their recipient, read and answered on the web. */

const SECRET = 'a-test-secret-that-is-long-enough-123456';
const admin = { memberId: '1', fullName: 'Quản trị', email: 'admin@hbac.vn', permissions: [...PERMISSION_NAMES] } as unknown as Me;

function setup(inbox = 'phanhoi@hbac.io.vn') {
  sent.length = 0;
  notified.length = 0;
  const db = sqliteD1();
  const stored = new Map<string, Uint8Array>();
  const MEDIA = {
    put: async (k: string, v: Uint8Array) => void stored.set(k, v),
    get: async (k: string) => (stored.has(k) ? { arrayBuffer: async () => stored.get(k)!.buffer } : null),
    delete: async (k: string) => void stored.delete(k),
  };
  const env = { DB: db, CACHE: memoryKv(), MEDIA, AUTH_SECRET: SECRET, ENVIRONMENT: 'production' } as unknown as Env;
  const sql = (q: string) => db.raw.exec(q);
  sql("INSERT INTO members (id, full_name, email, active) VALUES (1, 'Quản trị', 'admin@hbac.vn', 1)");
  sql(`INSERT INTO system_config (key, value) VALUES ('MAIL_REPLY_INBOX', '${inbox}'), ('MAIL_REPLY_FORWARD_TO', 'clb@gmail.com')
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`);
  sql("INSERT INTO mail_campaigns (id, name, subject, body, created_by, account, from_name, signature) VALUES (7, 'Mời HBAAC', 'Mời', '<p>x</p>', 1, 2, 'Ban Đối ngoại', 'Ban Đối ngoại HBAC')");
  sql("INSERT INTO mail_recipients (id, campaign_id, email, fields, status) VALUES (41, 7, 'an@x.vn', '{}', 'sent')");
  return { env, sql, stored, count: (q: string) => (db.raw.prepare(q).get() as { n: number }).n };
}

function rawMail(parts: { from?: string; subject?: string; body?: string; html?: string; messageId?: string; attachment?: boolean }): string {
  const boundary = 'b1';
  const lines = [
    `From: ${parts.from ?? 'An Nguyễn <an@x.vn>'}`,
    'To: phanhoi@hbac.io.vn',
    `Subject: ${parts.subject ?? 'Re: Mời'}`,
    `Message-ID: ${parts.messageId ?? '<m1@x.vn>'}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: multipart/alternative; boundary="b2"',
    '',
    '--b2',
    'Content-Type: text/plain; charset=utf-8',
    '',
    parts.body ?? 'Em đăng ký ạ',
    '--b2',
    'Content-Type: text/html; charset=utf-8',
    '',
    parts.html ?? `<p>${parts.body ?? 'Em đăng ký ạ'}</p><script>alert(1)</script><img src="https://track.x/p.gif">`,
    '--b2--',
  ];
  if (parts.attachment) {
    lines.push(`--${boundary}`, 'Content-Type: application/pdf; name="cv.pdf"', 'Content-Disposition: attachment; filename="cv.pdf"', 'Content-Transfer-Encoding: base64', '', btoa('%PDF-1.4 test'));
  }
  lines.push(`--${boundary}--`, '');
  return lines.join('\r\n');
}

function incoming(to: string, raw: string, headers: Record<string, string> = { 'arc-authentication-results': 'i=1; mx.cloudflare.net; dkim=pass; spf=pass' }) {
  const bytes = new TextEncoder().encode(raw);
  const forwarded: string[] = [];
  return {
    forwarded,
    message: {
      from: 'an@x.vn',
      to,
      raw: new ReadableStream<Uint8Array>({ start(c) { c.enqueue(bytes); c.close(); } }),
      headers: new Headers(headers),
      rawSize: bytes.byteLength,
      forward: async (addr: string) => void forwarded.push(addr),
    },
  };
}

describe('the reply token', () => {
  it('names its recipient, and nothing else passes', async () => {
    const t = await replyToken(SECRET, 41);
    expect(t).toMatch(/^41x[0-9a-f]{16}$/);
    expect(await verifyReplyToken(SECRET, t)).toBe(41);
    expect(await verifyReplyToken(SECRET, t.toUpperCase())).toBe(41);
    expect(await verifyReplyToken(SECRET, t.replace(/^41/, '42'))).toBeNull();
    expect(await verifyReplyToken('another-secret-that-is-long-enough-00000', t)).toBeNull();
    expect(await verifyReplyToken(SECRET, '41')).toBeNull();
  });

  it('rides the inbox address, and there is none while replies are off', async () => {
    const { env } = setup();
    expect(await replyAddressFor(env, 41)).toMatch(/^phanhoi\+41x[0-9a-f]{16}@hbac\.io\.vn$/);
    const off = setup('');
    expect(await replyAddressFor(off.env, 41)).toBeNull();
  });
});

describe('a reply arriving', () => {
  it('is filed under its campaign recipient, made safe, its file kept, its creator told, and forwarded', async () => {
    const { env, stored } = setup();
    const to = await replyAddressFor(env, 41);
    const { message, forwarded } = incoming(to!, rawMail({ attachment: true }));
    expect(await receiveReply(env, message)).toBe('filed');
    expect(forwarded).toEqual(['clb@gmail.com']);
    const list = await listMailThreads(env);
    expect(list.enabled).toBe(true);
    expect(list.threads).toMatchObject([{ campaignId: 7, campaignName: 'Mời HBAAC', email: 'an@x.vn', name: 'An Nguyễn', unread: 1, lastText: 'Em đăng ký ạ' }]);
    const t = await getMailThread(env, list.threads[0]!.id);
    expect(t.messages[0]!.html).toContain('Em đăng ký ạ');
    expect(t.messages[0]!.html).not.toContain('<script');
    expect(t.messages[0]!.files).toEqual([{ index: 0, name: 'cv.pdf', type: 'application/pdf', size: 13 }]);
    expect([...stored.keys()][0]).toMatch(/^inbox\/[0-9a-f]{64}\.pdf$/);
    expect(notified).toEqual([{ threadId: list.threads[0]!.id, campaignName: 'Mời HBAAC', from: 'An Nguyễn', to: 1 }]);
  });

  it('a second reply joins the same conversation', async () => {
    const { env, count } = setup();
    const to = (await replyAddressFor(env, 41))!;
    await receiveReply(env, incoming(to, rawMail({})).message);
    await receiveReply(env, incoming(to, rawMail({ messageId: '<m2@x.vn>', body: 'Thêm một câu' })).message);
    expect(count('SELECT COUNT(*) AS n FROM mail_threads')).toBe(1);
    expect((await listMailThreads(env)).threads[0]).toMatchObject({ unread: 2, lastText: 'Thêm một câu' });
  });

  it('without a good token is only forwarded; one that fails SPF and DKIM is dropped', async () => {
    const { env, count } = setup();
    const bad = incoming('phanhoi+41x0000000000000000@hbac.io.vn', rawMail({}));
    expect(await receiveReply(env, bad.message)).toBe('forwarded');
    expect(bad.forwarded).toEqual(['clb@gmail.com']);
    const spoofed = incoming((await replyAddressFor(env, 41))!, rawMail({}), { 'arc-authentication-results': 'dkim=fail; spf=fail' });
    expect(await receiveReply(env, spoofed.message)).toBe('dropped');
    expect(count('SELECT COUNT(*) AS n FROM mail_messages')).toBe(0);
    const log = await env.DB.prepare("SELECT details FROM system_log WHERE action = 'MAIL_REPLY_DROPPED'").first<{ details: string }>();
    expect(log?.details).toContain('SPF');
    expect(log?.details).not.toContain(spoofed.message.from);
  });

  it('reads Email Routing\'s checks: refused only when SPF failed and DKIM did not pass', () => {
    expect(failsAuthentication(new Headers({ 'arc-authentication-results': 'dkim=pass; spf=fail' }))).toBe(false);
    expect(failsAuthentication(new Headers({ 'received-spf': 'softfail (x)' }))).toBe(true);
    expect(failsAuthentication(new Headers({}))).toBe(false);
  });
});

describe('answering from the web', () => {
  it('goes from the campaign account and name, threaded under the reply, its Reply-To the same token', async () => {
    const { env } = setup();
    const to = (await replyAddressFor(env, 41))!;
    await receiveReply(env, incoming(to, rawMail({ messageId: '<m1@x.vn>' })).message);
    const id = (await listMailThreads(env)).threads[0]!.id;
    const t = await replyMailThread(env, admin, id, 'Chào em,\n\nBan đã nhận được.');
    expect(sent[0]).toMatchObject({ to: 'an@x.vn', subject: 'Re: Mời', replyTo: to, account: 2 });
    expect(sent[0]!.headers).toMatchObject({ 'In-Reply-To': '<m1@x.vn>', References: '<m1@x.vn>' });
    expect(sent[0]!.headers!['Message-ID']).toMatch(/^<[0-9a-f-]{36}@hbac\.io\.vn>$/);
    expect(t.messages.at(-1)).toMatchObject({ direction: 'out', sentByName: 'Quản trị' });
    expect(t.thread.unread).toBe(0);
    await expect(replyMailThread(env, admin, id, '   ')).rejects.toThrow(/Viết nội dung/);
  });

  it('quiet conversations go after 90 days, with their files', async () => {
    const { env, sql, stored, count } = setup();
    await receiveReply(env, incoming((await replyAddressFor(env, 41))!, rawMail({ attachment: true })).message);
    sql("UPDATE mail_threads SET last_at = '2020-01-01 00:00:00'");
    await purgeOldThreads(env);
    expect(count('SELECT COUNT(*) AS n FROM mail_threads')).toBe(0);
    expect(stored.size).toBe(0);
  });
});

// Plan CL 4: mail sent straight to the inbox address is filed too, as Thư đến, one conversation per sender.
describe('mail sent straight to the inbox', () => {
  it('is filed as Thư đến, made safe, the club told, and forwarded; a second one joins the same conversation', async () => {
    const { env, count } = setup();
    const first = incoming('phanhoi@hbac.io.vn', rawMail({ from: 'Công ty X <doitac@x.vn>', subject: 'Hợp tác tài trợ' }));
    expect(await receiveReply(env, first.message)).toBe('filed');
    expect(first.forwarded).toEqual(['clb@gmail.com']);
    const list = await listMailThreads(env);
    expect(list.threads).toHaveLength(1);
    expect(list.threads[0]).toMatchObject({ source: 'direct', email: 'doitac@x.vn', name: 'Công ty X', subject: 'Hợp tác tài trợ', campaignId: null, unread: 1 });
    expect(notified).toEqual([{ arrived: { threadId: list.threads[0]!.id, from: 'Công ty X', subject: 'Hợp tác tài trợ' } }]);
    const thread = await getMailThread(env, list.threads[0]!.id);
    expect(thread.messages[0]!.html).not.toContain('<script');

    const again = incoming('PhanHoi@hbac.io.vn', rawMail({ from: 'Công ty X <doitac@x.vn>', subject: 'Re: Hợp tác tài trợ', messageId: '<m2@x.vn>' }));
    expect(await receiveReply(env, again.message)).toBe('filed');
    expect(count('SELECT COUNT(*) AS n FROM mail_threads')).toBe(1);
    expect(count('SELECT COUNT(*) AS n FROM mail_messages')).toBe(2);
  });

  it('one failing SPF and DKIM is dropped; one to another address is only forwarded', async () => {
    const { env, count } = setup();
    const spoofed = incoming('phanhoi@hbac.io.vn', rawMail({}), { 'arc-authentication-results': 'dkim=fail; spf=fail' });
    expect(await receiveReply(env, spoofed.message)).toBe('dropped');
    const elsewhere = incoming('lienhe@hbac.io.vn', rawMail({}));
    expect(await receiveReply(env, elsewhere.message)).toBe('forwarded');
    expect(count('SELECT COUNT(*) AS n FROM mail_threads')).toBe(0);
  });

  it('is answered from the web with the inbox address as Reply-To, so the talk goes on here', async () => {
    const { env } = setup();
    await receiveReply(env, incoming('phanhoi@hbac.io.vn', rawMail({ from: 'Ứng viên <ungvien@x.vn>', subject: 'Hỏi lịch phỏng vấn' })).message);
    const id = (await listMailThreads(env)).threads[0]!.id;
    await replyMailThread(env, admin, id, 'Chào bạn, lịch phỏng vấn là thứ Bảy.');
    expect(sent.at(-1)).toMatchObject({ to: 'ungvien@x.vn', subject: 'Re: Hỏi lịch phỏng vấn', replyTo: 'phanhoi@hbac.io.vn' });
  });
});



it('archives a conversation, sends an answer from the chosen account, and restores it on new mail', async () => {
  const { env } = setup();
  const address = 'phanhoi@hbac.io.vn';
  await receiveReply(env, incoming(address, rawMail({ subject: 'Mở đầu' })).message);
  const [thread] = (await listMailThreads(env)).threads;
  await archiveMailThread(env, thread!.id, true);
  expect((await listMailThreads(env)).threads).toEqual([]);
  expect((await listMailThreads(env, true)).threads).toMatchObject([{ id: thread!.id, archived: true }]);
  await replyMailThread(env, admin, thread!.id, 'Xin chào', 3);
  expect(sent.at(-1)).toMatchObject({ to: 'an@x.vn', account: 3 });
  await receiveReply(env, incoming(address, rawMail({ subject: 'Tiếp theo', messageId: '<m2@x.vn>' })).message);
  expect((await listMailThreads(env)).threads).toMatchObject([{ id: thread!.id, archived: false, unread: 1 }]);
  expect((await listMailThreads(env, true)).threads).toEqual([]);
});
