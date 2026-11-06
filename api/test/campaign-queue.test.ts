import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Me } from '@hbac/contract';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';

/** Plan CA: the campaign queue on a real SQLite, so the SQL itself is what is tested. */

const mail = vi.hoisted(() => ({
  problem: null as string | null,
  answer: (_to: string): { ok: boolean; error?: string; quotaExceeded?: boolean } => ({ ok: true }),
  sentTo: [] as string[],
}));
vi.mock('../src/mail/send', () => ({
  mailProblem: async () => mail.problem,
  openMailSession: async () => ({
    async send(m: { to: string }) {
      const a = mail.answer(m.to);
      if (a.ok) mail.sentTo.push(m.to);
      return a.ok ? { ok: true, provider: 'test' } : { ok: false, provider: 'test', error: a.error ?? 'x', quotaExceeded: Boolean(a.quotaExceeded) };
    },
    async close() {},
  }),
}));

import { MAIL_PAUSE_KEY, drainQueue, getCampaign, retryCampaign, sendCampaign } from '../src/domain/campaigns';
import type { Env } from '../src/env';

const actor = { memberId: '1', fullName: 'An', email: 'an@x.vn' } as Me;

function setup() {
  const db = sqliteD1();
  const env = { DB: db, CACHE: memoryKv() } as unknown as Env;
  const sql = (q: string) => db.raw.exec(q);
  sql("INSERT INTO members (id, full_name, email, active) VALUES (1, 'An', 'an@x.vn', 1)");
  const campaign = (status: string, people: Array<[string, string]>, id = 7) => {
    sql(`INSERT INTO mail_campaigns (id, name, subject, body, format, columns, email_column, status, created_by)
         VALUES (${id}, 'Đợt thử', 'Tiêu đề', '<p>Xin chào</p>', 'html', '["Email"]', 'Email', '${status}', 1)`);
    for (const [email, st] of people) {
      sql(`INSERT INTO mail_recipients (campaign_id, email, fields, status) VALUES (${id}, '${email}', '{"Email":"${email}"}', '${st}')`);
    }
    return id;
  };
  const statusOf = (id = 7) => (db.raw.prepare('SELECT status FROM mail_campaigns WHERE id = ?').get(id) as { status: string }).status;
  const rows = (id = 7) => Object.fromEntries((db.raw.prepare('SELECT email, status FROM mail_recipients WHERE campaign_id = ?').all(id) as Array<{ email: string; status: string }>).map((r) => [r.email, r.status]));
  return { env, sql, campaign, statusOf, rows };
}

beforeEach(() => {
  mail.problem = null;
  mail.answer = () => ({ ok: true });
  mail.sentTo.length = 0;
});

describe('sending again to the failed ones', () => {
  it('leaves a paused campaign paused: the held stay held and nothing goes out', async () => {
    const { env, campaign, statusOf, rows } = setup();
    campaign('paused', [['a@x.vn', 'sent'], ['b@x.vn', 'failed'], ['c@x.vn', 'held'], ['d@x.vn', 'held']]);
    await retryCampaign(env, actor, 7);
    expect(mail.sentTo).toEqual([]);
    expect(statusOf()).toBe('paused');
    expect(rows()).toEqual({ 'a@x.vn': 'sent', 'b@x.vn': 'held', 'c@x.vn': 'held', 'd@x.vn': 'held' });
  });

  it('goes out with the queue when the campaign was paused by the budget, whose rest is still queued', async () => {
    const { env, campaign, rows } = setup();
    campaign('paused', [['a@x.vn', 'failed'], ['b@x.vn', 'pending']]);
    await retryCampaign(env, actor, 7);
    expect(mail.sentTo.sort()).toEqual(['a@x.vn', 'b@x.vn']);
    expect(rows()).toEqual({ 'a@x.vn': 'sent', 'b@x.vn': 'sent' });
  });

  it('sends a finished campaign\'s failed ones, and it ends done again', async () => {
    const { env, campaign, statusOf, rows } = setup();
    campaign('done', [['a@x.vn', 'sent'], ['b@x.vn', 'failed']]);
    await retryCampaign(env, actor, 7);
    expect(mail.sentTo).toEqual(['b@x.vn']);
    expect(rows()['b@x.vn']).toBe('sent');
    expect(statusOf()).toBe('done');
  });

  it('a retry on a paused campaign waits, and Gửi tiếp then sends them', async () => {
    const { env, campaign, statusOf } = setup();
    campaign('paused', [['b@x.vn', 'failed'], ['c@x.vn', 'held']]);
    await retryCampaign(env, actor, 7);
    await sendCampaign(env, actor, 7);
    expect(mail.sentTo.sort()).toEqual(['b@x.vn', 'c@x.vn']);
    expect(statusOf()).toBe('done');
  });
});

describe('a campaign with nothing left to send', () => {
  it('Gửi tiếp finishes it instead of leaving it "Đang gửi"', async () => {
    const { env, campaign, statusOf } = setup();
    campaign('paused', [['a@x.vn', 'sent'], ['b@x.vn', 'failed']]);
    const out = await sendCampaign(env, actor, 7);
    expect(statusOf()).toBe('done');
    expect(out.status).toBe('done');
    expect(mail.sentTo).toEqual([]);
  });

  it('the 5-minute job frees one already stuck, even with an empty queue', async () => {
    const { env, campaign, statusOf } = setup();
    campaign('sending', [['a@x.vn', 'sent'], ['b@x.vn', 'failed']]);
    await drainQueue(env, 40);
    expect(statusOf()).toBe('done');
  });

  it('that job leaves alone a campaign holding people, and a draft', async () => {
    const { env, campaign, statusOf } = setup();
    campaign('paused', [['a@x.vn', 'held']], 7);
    campaign('draft', [['b@x.vn', 'held']], 8);
    campaign('draft', [], 9);
    await drainQueue(env, 40);
    expect([statusOf(7), statusOf(8), statusOf(9)]).toEqual(['paused', 'draft', 'draft']);
  });

  it('is left for later while the queue is on hold for the quota', async () => {
    const { env, campaign, statusOf } = setup();
    campaign('sending', [['b@x.vn', 'failed']]);
    await env.CACHE.put(MAIL_PAUSE_KEY, String(Date.now() + 3_600_000));
    await drainQueue(env, 40);
    expect(statusOf()).toBe('sending');
  });
});

describe('mail not set up', () => {
  beforeEach(() => { mail.problem = 'Chưa cấu hình địa chỉ gửi (Cài đặt → Email).'; });

  it('refuses to send, resume or retry, and changes nothing', async () => {
    const { env, campaign, statusOf, rows } = setup();
    campaign('draft', [['a@x.vn', 'held']], 7);
    campaign('paused', [['b@x.vn', 'failed']], 8);
    await expect(sendCampaign(env, actor, 7)).rejects.toThrow(/Chưa cấu hình/);
    await expect(sendCampaign(env, actor, 8)).rejects.toThrow(/Chưa cấu hình/);
    await expect(retryCampaign(env, actor, 8)).rejects.toThrow(/Chưa cấu hình/);
    expect([statusOf(7), statusOf(8)]).toEqual(['draft', 'paused']);
    expect(rows(7)).toEqual({ 'a@x.vn': 'held' });
    expect(rows(8)).toEqual({ 'b@x.vn': 'failed' });
  });

  it('the campaign says why, for the screen to block on', async () => {
    const { env, campaign } = setup();
    campaign('draft', [['a@x.vn', 'held']]);
    expect((await getCampaign(env, 7)).mailProblem).toMatch(/Chưa cấu hình/);
  });

  it('a finished campaign has nothing to say about it', async () => {
    const { env, campaign } = setup();
    campaign('done', [['a@x.vn', 'sent']]);
    expect((await getCampaign(env, 7)).mailProblem).toBeNull();
  });
});
