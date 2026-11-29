import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PERMISSION_NAMES, type Me } from '@hbac/contract';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';

/** Plan CA: the campaign queue on a real SQLite, so the SQL itself is what is tested. */

const mail = vi.hoisted(() => ({
  problem: null as string | null,
  answer: (_to: string): { ok: boolean; error?: string; quotaExceeded?: boolean } => ({ ok: true }),
  sentTo: [] as string[],
  /** The account a mail went from (Plan CL 1: up to six). */
  account: 1,
  /** How many sends the session runs at once (Plan CV: 5 on Cloudflare), and the most seen in flight. */
  width: 1,
  inFlight: 0,
  most: 0,
}));
vi.mock('../src/mail/send', () => ({
  mailProblem: async () => mail.problem,
  openMailSession: async () => ({
    parallel: async () => mail.width,
    async send(m: { to: string }) {
      mail.inFlight++;
      mail.most = Math.max(mail.most, mail.inFlight);
      await Promise.resolve();
      mail.inFlight--;
      const a = mail.answer(m.to);
      if (a.ok) mail.sentTo.push(m.to);
      return a.ok ? { ok: true, provider: 'test', account: mail.account } : { ok: false, provider: 'test', error: a.error ?? 'x', quotaExceeded: Boolean(a.quotaExceeded) };
    },
    async close() {},
  }),
}));

import { MAIL_PAUSE_KEY, decideCampaign, requestCampaignApproval, withdrawCampaignApproval, deleteCampaign, drainQueue, duplicateCampaign, getCampaign, mailBudget, moveCampaignRest, purgeOldRecipients, releaseDueCampaigns, retryCampaign, saveCampaign, scheduleCampaign, sendCampaign, sendCampaignRound, setCampaignRecipients, unscheduleCampaign } from '../src/domain/campaigns';
import type { Env } from '../src/env';

vi.mock('../src/domain/events', () => ({
  campaignNotStarted: async (_e: unknown, c: { id: number }, why: string) => void told.push([c.id, why]),
  campaignDone: async (_e: unknown, c: { publicId: string; createdBy: number }, failed: number) => void ended.push(['done', c.createdBy, String(failed)]),
  campaignPaused: async (_e: unknown, c: { publicId: string; createdBy: number }, why: string) => void ended.push(['paused', c.createdBy, why]),
  campaignPending: async (_e: unknown, c: { name: string }) => void approvals.push(['pending', c.name]),
  campaignDecided: async (_e: unknown, c: { name: string; approved: boolean; note: string }) => void approvals.push([c.approved ? 'approved' : 'rejected', c.note]),
  campaignSelfSent: async (_e: unknown, c: { name: string; by: string }) => void approvals.push(['self', c.by]),
}));
const approvals = vi.hoisted(() => [] as Array<[string, string]>);
const told = vi.hoisted(() => [] as Array<[number, string]>);
const ended = vi.hoisted(() => [] as Array<[string, number, string]>);

// An administrator: these tests are about sending; approval (Plan CL 5) has its own below.
const actor = { memberId: '1', fullName: 'An', email: 'an@x.vn', permissions: [...PERMISSION_NAMES], roles: [] } as unknown as Me;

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
  mail.account = 1;
  mail.width = 1;
  mail.most = 0;
  told.length = 0;
  ended.length = 0;
  approvals.length = 0;
});

describe('a screen keeps a campaign going, round after round (Plan CI)', () => {
  it('sends a round now and says where it stands; a paused or finished one sends nothing', async () => {
    const { env, campaign, statusOf } = setup();
    const people = Array.from({ length: 30 }, (_, i): [string, string] => [`p${i}@x.vn`, 'pending']);
    campaign('sending', people);
    const r = await sendCampaignRound(env, 7);
    expect(r).toMatchObject({ status: 'done', sent: 30, failed: 0, pending: 0 });
    expect(statusOf()).toBe('done');
    expect(mail.sentTo).toHaveLength(30);

    campaign('paused', [['q@x.vn', 'held']], 8);
    expect(await sendCampaignRound(env, 8)).toMatchObject({ status: 'paused', sent: 0, pending: 0 });
    expect(mail.sentTo).toHaveLength(30);
  });

  it('never mails anyone twice when two rounds run together', async () => {
    const { env, campaign } = setup();
    campaign('sending', Array.from({ length: 25 }, (_, i): [string, string] => [`t${i}@x.vn`, 'pending']));
    await Promise.all([sendCampaignRound(env, 7), sendCampaignRound(env, 7), drainQueue(env, 200)]);
    expect(mail.sentTo).toHaveLength(25);
    expect(new Set(mail.sentTo).size).toBe(25);
  });
});

describe('a round that died (Plan CI, staging 27/11/2026)', () => {
  it('gives its claimed mails back after 3 minutes, never sooner', async () => {
    const { env, campaign, sql, rows } = setup();
    campaign('sending', [['fresh@x.vn', 'pending'], ['stale@x.vn', 'pending']]);
    sql("UPDATE mail_recipients SET claimed_at = datetime('now', '+7 hours', '-1 minutes') WHERE email = 'fresh@x.vn'");
    sql("UPDATE mail_recipients SET claimed_at = datetime('now', '+7 hours', '-4 minutes') WHERE email = 'stale@x.vn'");
    await drainQueue(env, 50);
    expect(rows()).toEqual({ 'fresh@x.vn': 'pending', 'stale@x.vn': 'sent' });
  });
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

describe('changing the mail for those who have not had it', () => {
  it('moves them to a new draft and ends the campaign, in one go', async () => {
    const { env, campaign, statusOf, rows } = setup();
    campaign('paused', [['a@x.vn', 'sent'], ['b@x.vn', 'failed'], ['c@x.vn', 'held'], ['d@x.vn', 'held']]);
    const { id, moved } = await moveCampaignRest(env, actor, 7);
    expect(moved).toBe(2);
    expect(statusOf()).toBe('done');
    expect(statusOf(id)).toBe('draft');
    expect(rows()).toEqual({ 'a@x.vn': 'sent', 'b@x.vn': 'failed' });
    expect(rows(id)).toEqual({ 'c@x.vn': 'held', 'd@x.vn': 'held' });
  });

  it('nobody gets both: sending the new draft mails only those moved', async () => {
    const { env, campaign } = setup();
    campaign('paused', [['a@x.vn', 'sent'], ['c@x.vn', 'held']]);
    const { id } = await moveCampaignRest(env, actor, 7);
    await sendCampaign(env, actor, id);
    expect(mail.sentTo).toEqual(['c@x.vn']);
  });

  it('takes those the budget left queued too', async () => {
    const { env, campaign, rows } = setup();
    campaign('paused', [['c@x.vn', 'pending']]);
    const { id } = await moveCampaignRest(env, actor, 7);
    expect(rows(id)).toEqual({ 'c@x.vn': 'held' });
  });

  it('needs the campaign paused, and someone left, and leaves no empty draft', async () => {
    const { env, campaign } = setup();
    campaign('sending', [['c@x.vn', 'pending']], 7);
    await expect(moveCampaignRest(env, actor, 7)).rejects.toThrow(/Tạm dừng/);
    campaign('paused', [['a@x.vn', 'sent']], 8);
    await expect(moveCampaignRest(env, actor, 8)).rejects.toThrow(/Không còn ai/);
    const { results } = await env.DB.prepare('SELECT COUNT(*) AS n FROM mail_campaigns').all<{ n: number }>();
    expect(results[0]!.n).toBe(2);
  });
});

describe('empty cells', () => {
  it('are remembered with the list, for the screen to warn of', async () => {
    const { env, campaign } = setup();
    campaign('draft', []);
    await setCampaignRecipients(env, 7, 'Họ tên,Email\nAn,a@x.vn\n,b@x.vn');
    expect((await getCampaign(env, 7)).blankCounts).toEqual({ 'Họ tên': 1 });
  });
});

describe('the budget', () => {
  const hour = (ms = Date.now()) => new Date(ms + 7 * 3_600_000).toISOString().slice(0, 13).replace('T', ' ') + ':00:00';

  it('reads what was counted in the last 24 hours, not older', async () => {
    const { env, sql } = setup();
    sql(`INSERT INTO mail_account_hours (hour, account, n) VALUES ('${hour()}', 1, 30), ('${hour(Date.now() - 23 * 3_600_000)}', 1, 5), ('${hour(Date.now() - 26 * 3_600_000)}', 1, 100)`);
    expect(await mailBudget(env)).toMatchObject({ sent24h: 35, budget: 500, left: 465 });
  });

  it('is not given back when a campaign is deleted, and one that reached anyone cannot be', async () => {
    const { env, campaign, sql } = setup();
    campaign('done', [['a@x.vn', 'sent']]);
    sql(`INSERT INTO mail_account_hours (hour, account, n) VALUES ('${hour()}', 1, 1)`);
    await expect(deleteCampaign(env, actor, 7)).rejects.toThrow(/đã đến 1 người, không xoá được/);
    sql("UPDATE mail_recipients SET status = 'failed'");
    await deleteCampaign(env, actor, 7);
    expect((await mailBudget(env)).sent24h).toBe(1);
  });

  it('forgets old hours', async () => {
    const { env, sql } = setup();
    sql(`INSERT INTO mail_account_hours (hour, account, n) VALUES ('2020-01-01 00:00:00', 1, 9), ('${hour()}', 1, 1)`);
    await purgeOldRecipients(env);
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM mail_account_hours').first<{ n: number }>())!.n).toBe(1);
  });
});

describe('sending at a chosen time', () => {
  const NOW = Date.parse('2026-11-06T10:00:00+07:00');
  const later = (days = 1) => new Date(Date.now() + 7 * 3_600_000 + days * 86_400_000).toISOString().slice(0, 16);

  it('waits as a draft, sends nothing, and refuses a list or a body changed meanwhile', async () => {
    const { env, campaign, statusOf, rows } = setup();
    campaign('draft', [['a@x.vn', 'held']]);
    const out = await scheduleCampaign(env, actor, 7, later());
    expect(out.scheduledAt).toMatch(/\+07:00$/);
    expect(statusOf()).toBe('draft');
    expect(rows()).toEqual({ 'a@x.vn': 'held' });
    await expect(saveCampaign(env, 7, { name: 'x', subject: 'y', body: 'z', format: 'html' })).rejects.toThrow(/hẹn giờ/);
    await expect(setCampaignRecipients(env, 7, 'Email\nb@x.vn')).rejects.toThrow(/hẹn giờ/);
    await drainQueue(env, 40);
    expect(mail.sentTo).toEqual([]);
  });

  it('asks what Gửi asks', async () => {
    const { env, campaign, sql } = setup();
    campaign('draft', [], 7);
    await expect(scheduleCampaign(env, actor, 7, later())).rejects.toThrow(/Chưa có người nhận/);
    campaign('draft', [['a@x.vn', 'held']], 8);
    sql("UPDATE mail_campaigns SET subject = ' ' WHERE id = 8");
    await expect(scheduleCampaign(env, actor, 8, later())).rejects.toThrow(/Thiếu tiêu đề/);
    campaign('done', [['b@x.vn', 'sent']], 9);
    await expect(scheduleCampaign(env, actor, 9, later())).rejects.toThrow(/đã bắt đầu gửi/);
    campaign('draft', [['c@x.vn', 'held']], 10);
    await expect(scheduleCampaign(env, actor, 10, '2020-01-01T08:00')).rejects.toThrow(/sau bây giờ/);
    await expect(scheduleCampaign(env, actor, 10, later(61))).rejects.toThrow(/60 ngày/);
    mail.problem = 'Chưa cấu hình';
    await expect(scheduleCampaign(env, actor, 10, later())).rejects.toThrow(/Chưa cấu hình/);
  });

  it('goes when its time comes, not before, each person once', async () => {
    const { env, campaign, sql, statusOf } = setup();
    campaign('draft', [['a@x.vn', 'held'], ['b@x.vn', 'held']]);
    sql("UPDATE mail_campaigns SET scheduled_at = '2026-11-06 10:05:00' WHERE id = 7");
    expect(await releaseDueCampaigns(env, NOW)).toBe(0);
    expect(statusOf()).toBe('draft');
    expect(await releaseDueCampaigns(env, NOW + 5 * 60_000)).toBe(1);
    expect(statusOf()).toBe('sending');
    expect(await releaseDueCampaigns(env, NOW + 6 * 60_000)).toBe(0);
    await Promise.all([drainQueue(env, 40), drainQueue(env, 40)]);
    expect(mail.sentTo.sort()).toEqual(['a@x.vn', 'b@x.vn']);
    expect((await getCampaign(env, 7)).scheduledAt).toBeNull();
    expect(statusOf()).toBe('done');
  });

  it('with no way to send it pauses, says why and tells its creator', async () => {
    const { env, campaign, sql, statusOf, rows } = setup();
    campaign('draft', [['a@x.vn', 'held']]);
    sql("UPDATE mail_campaigns SET scheduled_at = '2026-11-06 09:00:00' WHERE id = 7");
    mail.problem = 'Chưa cấu hình email.';
    await releaseDueCampaigns(env, NOW);
    expect(statusOf()).toBe('paused');
    expect(rows()).toEqual({ 'a@x.vn': 'held' });
    expect((await getCampaign(env, 7)).pausedReason).toContain('Chưa cấu hình email.');
    expect(told).toEqual([[7, 'Chưa cấu hình email.']]);
    // Set up later, Gửi tiếp sends it.
    mail.problem = null;
    await sendCampaign(env, actor, 7);
    expect(mail.sentTo).toEqual(['a@x.vn']);
  });

  it('huỷ hẹn makes it an ordinary draft, which the job leaves alone', async () => {
    const { env, campaign, sql, statusOf } = setup();
    campaign('draft', [['a@x.vn', 'held']]);
    await scheduleCampaign(env, actor, 7, later());
    await unscheduleCampaign(env, actor, 7);
    await saveCampaign(env, 7, { name: 'Đổi', subject: 'y', body: '<p>z</p>', format: 'html' });
    sql("UPDATE mail_campaigns SET updated_at = updated_at WHERE id = 7");
    expect(await releaseDueCampaigns(env, Date.now() + 100 * 86_400_000)).toBe(0);
    expect(statusOf()).toBe('draft');
    await expect(unscheduleCampaign(env, actor, 7)).rejects.toThrow(/không còn/);
  });

  it('a draft started again from another template remembers it; a plain save keeps the one it had (Plan CE C)', async () => {
    const { env, campaign, sql } = setup();
    campaign('draft', []);
    sql("INSERT INTO mail_templates (id, name, subject, body, format, created_by) VALUES (41, 'Mẫu thử CE', 's', '<p>b</p>', 'html', 1)");
    await saveCampaign(env, 7, { name: 'Đổi', subject: 's', body: '<p>b</p>', format: 'html', templateId: 41 });
    expect(await env.DB.prepare('SELECT template_id FROM mail_campaigns WHERE id = 7').first()).toEqual({ template_id: 41 });
    await saveCampaign(env, 7, { name: 'Đổi lần nữa', subject: 's', body: '<p>b</p>', format: 'html' });
    expect(await env.DB.prepare('SELECT template_id FROM mail_campaigns WHERE id = 7').first()).toEqual({ template_id: 41 });
    await expect(saveCampaign(env, 7, { name: 'x', subject: 's', body: '<p>b</p>', format: 'html', templateId: 999 })).rejects.toThrow(/mẫu mail/);
    await saveCampaign(env, 7, { name: 'Khung', subject: 's', body: '<p>b</p>', format: 'html', templateId: null });
    expect(await env.DB.prepare('SELECT template_id FROM mail_campaigns WHERE id = 7').first()).toEqual({ template_id: null });
  });

  it('Gửi ngay takes the time off and sends', async () => {
    const { env, campaign, statusOf } = setup();
    campaign('draft', [['a@x.vn', 'held']]);
    await scheduleCampaign(env, actor, 7, later());
    await sendCampaign(env, actor, 7);
    expect(mail.sentTo).toEqual(['a@x.vn']);
    expect(statusOf()).toBe('done');
    expect((await getCampaign(env, 7)).scheduledAt).toBeNull();
  });

  it('a copy does not take the time with it', async () => {
    const { env, campaign } = setup();
    campaign('draft', [['a@x.vn', 'held']]);
    await scheduleCampaign(env, actor, 7, later());
    const { id } = await duplicateCampaign(env, actor, 7);
    expect((await getCampaign(env, id)).scheduledAt).toBeNull();
  });
});

describe('a run short of time', () => {
  it('marks what went and hands the rest back at once, so nobody waits on a dead claim or gets a second mail', async () => {
    const { env, campaign, statusOf } = setup();
    const people = Array.from({ length: 12 }, (_, i) => [`p${i}@x.vn`, 'pending'] as [string, string]);
    campaign('sending', people);
    const out = await drainQueue(env, 40, undefined, undefined, 0);
    // One chunk, then the clock stops it.
    expect(out.sent).toBe(5);
    const rows = (await env.DB.prepare('SELECT status, claimed_at FROM mail_recipients WHERE campaign_id = 7').all<{ status: string; claimed_at: string | null }>()).results;
    expect(rows.filter((r) => r.status === 'sent')).toHaveLength(5);
    expect(rows.filter((r) => r.status === 'pending' && r.claimed_at === null)).toHaveLength(7);
    expect(statusOf()).toBe('sending');
    await drainQueue(env, 40);
    expect(new Set(mail.sentTo).size).toBe(12);
    expect(mail.sentTo).toHaveLength(12);
  });
});

describe('the creator is told when a campaign ends or stops by itself (Plan CN 2)', () => {
  it('finished: told once with the number that failed', async () => {
    const { env, campaign } = setup();
    campaign('sending', [['a@x.vn', 'pending'], ['fail@x.vn', 'pending']]);
    mail.answer = (to) => (to.startsWith('fail') ? { ok: false, error: 'mailbox unavailable' } : { ok: true });
    await drainQueue(env, 50);
    expect(ended).toEqual([['done', 1, '1']]);
    await drainQueue(env, 50);
    expect(ended).toHaveLength(1);
  });

  it('paused by the account limit: told once, with the reason', async () => {
    const { env, campaign } = setup();
    campaign('sending', [['a@x.vn', 'pending'], ['b@x.vn', 'pending']]);
    mail.answer = () => ({ ok: false, error: 'limit', quotaExceeded: true });
    await drainQueue(env, 50);
    expect(ended).toHaveLength(1);
    expect(ended[0]![0]).toBe('paused');
    expect(ended[0]![1]).toBe(1);
    expect(ended[0]![2]).toContain('giới hạn');
  });

  it('paused by failures in a row: told', async () => {
    const { env, campaign } = setup();
    campaign('sending', Array.from({ length: 12 }, (_, i): [string, string] => [`x${i}@x.vn`, 'pending']));
    mail.answer = () => ({ ok: false, error: 'bad credentials' });
    await drainQueue(env, 50);
    expect(ended.filter((e) => e[0] === 'paused')).toHaveLength(1);
    expect(ended[0]![2]).toContain('gửi lỗi');
  });
});

// Plan CL 5, Plan DG B: a campaign written by a holder of mail.draft waits for a holder of mail.campaigns, who approves and sends.
describe('approval before sending', () => {
  const writer = { memberId: '2', fullName: 'Bình', email: 'binh@x.vn', permissions: ['mail.draft'], roles: [] } as unknown as Me;
  const approver = { memberId: '3', fullName: 'Chi', email: 'chi@x.vn', permissions: ['mail.campaigns'], roles: [] } as unknown as Me;
  const ready = () => {
    const t = setup();
    t.sql("INSERT INTO members (id, full_name, email, active) VALUES (2, 'Bình', 'binh@x.vn', 1), (3, 'Chi', 'chi@x.vn', 1)");
    t.campaign('draft', [['a@x.vn', 'held'], ['b@x.vn', 'held']]);
    return t;
  };

  it('a writer with mail.draft only cannot send or schedule a draft; they ask, it locks, the approvers are told', async () => {
    const { env, statusOf } = ready();
    await expect(sendCampaign(env, writer, 7)).rejects.toThrow(/cần được duyệt/);
    const asked = await requestCampaignApproval(env, writer, 7);
    expect(asked.approval).toMatchObject({ state: 'requested', requestedByName: 'Bình' });
    expect(approvals).toEqual([['pending', 'Đợt thử']]);
    await expect(saveCampaign(env, 7, { name: 'x', subject: 'y', body: '<p>z</p>', format: 'html' })).rejects.toThrow(/chờ duyệt/);
    await expect(sendCampaign(env, writer, 7)).rejects.toThrow(/đang chờ duyệt/);
    expect(statusOf()).toBe('draft');
  });

  it('approved, it goes at once and the writer is told; refused, it says why and is a draft again', async () => {
    const { env, statusOf, campaign } = ready();
    await requestCampaignApproval(env, writer, 7);
    await expect(decideCampaign(env, approver, 7, false, '')).rejects.toThrow(/lý do/);
    const refused = await decideCampaign(env, approver, 7, false, 'Thiếu link đăng ký.');
    expect(refused.approval).toMatchObject({ state: 'rejected', note: 'Thiếu link đăng ký.', decidedByName: 'Chi' });
    await saveCampaign(env, 7, { name: 'Đợt thử', subject: 'Tiêu đề', body: '<p>Có link</p>', format: 'html' });
    await requestCampaignApproval(env, writer, 7);
    const sent = await decideCampaign(env, approver, 7, true, '');
    expect(sent.status).not.toBe('draft');
    expect(approvals.map((a) => a[0])).toEqual(['pending', 'rejected', 'pending', 'approved']);
    expect(statusOf()).not.toBe('draft');
    campaign('draft', [['c@x.vn', 'held']], 8);
    await expect(decideCampaign(env, approver, 8, true, '')).rejects.toThrow(/không chờ duyệt/);
  });

  it('an edit after approval takes it back; a request can be withdrawn to edit', async () => {
    const { env, sql } = ready();
    await requestCampaignApproval(env, writer, 7);
    await withdrawCampaignApproval(env, writer, 7);
    sql("UPDATE mail_campaigns SET approval_state = 'approved' WHERE id = 7");
    await setCampaignRecipients(env, 7, 'Email\nz@x.vn');
    await expect(sendCampaign(env, writer, 7)).rejects.toThrow(/cần được duyệt/);
  });

  it('an approver sends their own at once; the other approvers are told', async () => {
    const { env, statusOf } = ready();
    await sendCampaign(env, approver, 7);
    expect(statusOf()).not.toBe('draft');
    expect(approvals).toEqual([['self', 'Chi']]);
  });

  it("with MAIL_APPROVAL_REQUIRED off, a writer sends as before", async () => {
    const { env, sql, statusOf } = ready();
    sql("INSERT INTO system_config (key, value) VALUES ('MAIL_APPROVAL_REQUIRED', 'false')");
    await sendCampaign(env, writer, 7);
    expect(statusOf()).not.toBe('draft');
    expect(approvals).toEqual([]);
  });
});

// Ultrareview of Plan CL (27/11/2026): what more than two accounts and a named account that is out must not do.
describe('more than two accounts in the campaign queue', () => {
  it('a mail sent from account 3 is marked sent and never mailed again', async () => {
    const { env, campaign, rows } = setup();
    campaign('sending', [['a@x.vn', 'pending'], ['b@x.vn', 'pending']]);
    mail.account = 3;
    await drainQueue(env, 40);
    expect(rows()).toEqual({ 'a@x.vn': 'sent', 'b@x.vn': 'sent' });
    await drainQueue(env, 40);
    expect(mail.sentTo).toEqual(['a@x.vn', 'b@x.vn']);
  });

  it("the job leaves a paused campaign's rows alone while its account is out, and resumes it once there is room", async () => {
    const { env, campaign, rows, sql, statusOf } = setup();
    campaign('paused', [['a@x.vn', 'pending']]);
    sql("UPDATE mail_campaigns SET account = 3 WHERE id = 7");
    await env.CACHE.put('mail:account-paused:3', String(Date.now() + 3_600_000));
    // Account 3 is not set up here, so mailBudget lists only account 1: the campaign's own account has no room.
    await drainQueue(env, 40);
    await drainQueue(env, 40);
    expect(mail.sentTo).toEqual([]);
    expect(ended).toEqual([]);
    sql('UPDATE mail_campaigns SET account = NULL WHERE id = 7');
    await drainQueue(env, 40);
    expect(statusOf()).toBe('sending');
    await drainQueue(env, 40);
    expect(rows()).toEqual({ 'a@x.vn': 'sent' });
  });
});


describe('a campaign on a Cloudflare account sends five at a time (Plan CV)', () => {
  it('sends each chunk together, and still one by one on SMTP', async () => {
    const { env, campaign } = setup();
    campaign('sending', Array.from({ length: 12 }, (_, i): [string, string] => [`cf${i}@x.vn`, 'pending']));
    mail.width = 5;
    await drainQueue(env, 200, 7);
    expect(mail.sentTo).toHaveLength(12);
    expect(mail.most).toBe(5);

    campaign('sending', Array.from({ length: 4 }, (_, i): [string, string] => [`s${i}@x.vn`, 'pending']), 8);
    mail.width = 1;
    mail.most = 0;
    await drainQueue(env, 200, 8);
    expect(mail.most).toBe(1);
  });

  it('a limit met beside mails that went: those stay sent, the limited one waits, nobody gets one twice', async () => {
    const { env, campaign, rows } = setup();
    campaign('sending', [['a@x.vn', 'pending'], ['b-limit@x.vn', 'pending'], ['c@x.vn', 'pending'], ['d@x.vn', 'pending'], ['e@x.vn', 'pending'], ['f@x.vn', 'pending']]);
    mail.width = 5;
    mail.answer = (to) => (to.includes('limit') ? { ok: false, quotaExceeded: true, error: 'E_DAILY_LIMIT_EXCEEDED' } : { ok: true });
    const r = await drainQueue(env, 200, 7);
    expect(r.paused).toBe(true);
    expect(mail.sentTo.sort()).toEqual(['a@x.vn', 'c@x.vn', 'd@x.vn', 'e@x.vn']);
    expect(rows()).toMatchObject({ 'a@x.vn': 'sent', 'c@x.vn': 'sent', 'd@x.vn': 'sent', 'e@x.vn': 'sent', 'b-limit@x.vn': 'pending', 'f@x.vn': 'pending' });
  });
});
