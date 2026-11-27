import { describe, expect, it, vi } from 'vitest';
import { sanitizeMailSender } from '@hbac/contract';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';

// The provider stands in for the SMTP server: an account whose user is "full@…" answers with Gmail's limit.
const sentFrom: Array<{ user: string; to: string; replyTo?: string; fromName?: string }> = [];
vi.mock('../src/mail/smtp', () => ({
  readSmtpConfig: (e: Record<string, string>) => ({ user: e.SMTP_USER, from: e.MAIL_FROM }),
  SmtpProvider: class {
    readonly name = 'smtp';
    constructor(private readonly c: { user: string }) {}
    async send(m: { to: string; replyTo?: string; fromName?: string }) {
      if (this.c.user.startsWith('full@')) throw new Error('550 5.4.5 Daily user sending limit exceeded');
      sentFrom.push({ user: this.c.user, to: m.to, replyTo: m.replyTo, fromName: m.fromName });
    }
  },
}));

import { mailProblem, openMailSession } from '../src/mail/send';
import { accountPauseKey } from '../src/db/mail-config';
import { compileCampaign, mailBudget } from '../src/domain/campaigns';
import type { Env } from '../src/env';

/** Plan CG 3 to 5: two sending accounts, each counted on its own, and who a mail is from and how it ends. */

function setup(one: string, two: string | null, budgets: { one?: number; two?: number } = {}) {
  sentFrom.length = 0;
  const db = sqliteD1();
  const set = (k: string, v: string) => db.raw.prepare('INSERT INTO system_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, v);
  for (const [suffix, user] of [['', one], ['_2', two]] as const) {
    if (!user) continue;
    set(`MAIL_PROVIDER${suffix}`, 'smtp');
    set(`MAIL_FROM_ADDRESS${suffix}`, user);
    set(`MAIL_FROM_NAME${suffix}`, suffix ? 'HBAC dự phòng' : 'HBAC');
    set(`SMTP_HOST${suffix}`, 'smtp.gmail.com');
    set(`SMTP_PORT${suffix}`, '465');
    set(`SMTP_USER${suffix}`, user);
  }
  if (budgets.one) set('MAIL_DAILY_BUDGET', String(budgets.one));
  if (budgets.two) set('MAIL_DAILY_BUDGET_2', String(budgets.two));
  const env = { DB: db, CACHE: memoryKv(), ENVIRONMENT: 'production' } as unknown as Env;
  const hours = () => db.raw.prepare('SELECT account, SUM(n) AS n FROM mail_account_hours GROUP BY account ORDER BY account').all();
  return { env, hours };
}
const message = (to: string) => ({ to, subject: 's', html: '<p>h</p>', text: 'h' });

describe('two sending accounts', () => {
  it('moves to the second when the first answers with its limit: the same mail, once, and the first is held an hour', async () => {
    const { env, hours } = setup('full@hbac.vn', 'two@hbac.vn');
    const session = await openMailSession(env, { queue: true });
    expect(await session.send(message('a@x.vn'))).toMatchObject({ ok: true, account: 2 });
    expect(await session.send(message('b@x.vn'))).toMatchObject({ ok: true, account: 2 });
    await session.close();
    expect(sentFrom.map((x) => [x.user, x.to])).toEqual([['two@hbac.vn', 'a@x.vn'], ['two@hbac.vn', 'b@x.vn']]);
    expect(Number(await env.CACHE.get(accountPauseKey(1)))).toBeGreaterThan(Date.now());
    expect(hours()).toEqual([{ account: 2, n: 2 }]);
  });

  it('stops the queue only once every account is out', async () => {
    const { env } = setup('full@hbac.vn', 'full@two.vn');
    const session = await openMailSession(env, { queue: true });
    expect(await session.send(message('a@x.vn'))).toMatchObject({ ok: false, quotaExceeded: true });
    await session.close();
  });

  it('never sends the queue past an account budget, and goes on from the other', async () => {
    const { env } = setup('one@hbac.vn', 'two@hbac.vn', { one: 2 });
    const session = await openMailSession(env, { queue: true });
    const used = [];
    for (const to of ['a@x.vn', 'b@x.vn', 'c@x.vn']) used.push((await session.send(message(to))) as { account?: number });
    await session.close();
    expect(used.map((o) => o.account)).toEqual([1, 1, 2]);
  });

  it('keeps a campaign on the account it names, and holds it there when that one is out', async () => {
    const { env } = setup('one@hbac.vn', 'full@two.vn');
    const session = await openMailSession(env, { queue: true });
    expect(await session.send(message('a@x.vn'), { account: 2 })).toMatchObject({ ok: false, quotaExceeded: true });
    expect(await session.send(message('b@x.vn'), { account: 1 })).toMatchObject({ ok: true, account: 1 });
    await session.close();
    expect(sentFrom.map((x) => x.to)).toEqual(['b@x.vn']);
  });

  it('a sign-in code or a khoản mail is never stopped by a budget', async () => {
    const { env } = setup('one@hbac.vn', null, { one: 1 });
    const session = await openMailSession(env);
    expect(await session.send(message('a@x.vn'))).toMatchObject({ ok: true });
    expect(await session.send(message('b@x.vn'))).toMatchObject({ ok: true });
    await session.close();
  });

  it('counts each account on its own, and says when one with no room has room again', async () => {
    const { env } = setup('one@hbac.vn', 'two@hbac.vn', { one: 3, two: 10 });
    const hour = new Date(Date.now() + 7 * 3_600_000 - 5 * 3_600_000).toISOString().slice(0, 13).replace('T', ' ') + ':00:00';
    (env.DB as unknown as { raw: { exec(q: string): void } }).raw.exec(`INSERT INTO mail_account_hours (hour, account, n) VALUES ('${hour}', 1, 3), ('${hour}', 2, 4)`);
    const b = await mailBudget(env);
    expect(b).toMatchObject({ sent24h: 7, budget: 13, left: 6 });
    expect(b.accounts.map((a) => [a.account, a.address, a.left])).toEqual([[1, 'one@hbac.vn', 0], [2, 'two@hbac.vn', 6]]);
    expect(b.accounts[0]!.freeAt).toMatch(/\+07:00$/);
    expect(b.accounts[1]!.freeAt).toBeNull();
  });

  it('sends with the Reply-To and the name a campaign gives', async () => {
    const { env } = setup('one@hbac.vn', null);
    const session = await openMailSession(env);
    await session.send({ ...message('a@x.vn'), replyTo: 'ban-to-chuc@hbac.vn', fromName: 'Ban Đối ngoại' });
    await session.close();
    expect(sentFrom[0]).toMatchObject({ replyTo: 'ban-to-chuc@hbac.vn', fromName: 'Ban Đối ngoại' });
  });
});

describe('how a mail ends', () => {
  const ctx = { club: 'HBAC', base: '', contact: 'club@hbac.vn' };
  const body = '<!doctype html><html><body><p>Chào {{Họ tên}}</p></body></html>';

  it('adds the default line unless written or turned off, and the signature above it, escaped', () => {
    const plain = compileCampaign({ subject: 's', body, format: 'html' }, ctx)({ 'Họ tên': 'An' }).html;
    expect(plain).toContain('Bạn nhận mail này từ HBAC. Liên hệ: club@hbac.vn.');

    const own = sanitizeMailSender({ signature: 'Ban Đối ngoại\n<b>0901</b>', reasonLine: 'Bạn đăng ký HBAAC 2026.' });
    const html = compileCampaign({ subject: 's', body, format: 'html', sender: own }, ctx)({ 'Họ tên': 'An' }).html;
    expect(html).toContain('Ban Đối ngoại<br>&lt;b&gt;0901&lt;/b&gt;');
    expect(html).toContain('Bạn đăng ký HBAAC 2026.');
    expect(html).not.toContain('Bạn nhận mail này từ');
    expect(html.indexOf('0901')).toBeLessThan(html.indexOf('HBAAC 2026'));

    const off = compileCampaign({ subject: 's', body, format: 'html', sender: sanitizeMailSender({ reasonEnabled: false }) }, ctx)({}).html;
    expect(off).not.toContain('Bạn nhận mail này');
  });

  it('keeps a sender to what can be sent: a real account, an address for Reply-To, no header breaks', () => {
    // Plan CL 1: any account 1 to 6 is one; outside that, or not a whole number, it is "either".
    expect(sanitizeMailSender({ account: 7 }).account).toBe(7);
    expect(sanitizeMailSender({ account: 1.5 }).account).toBeNull();
    expect(sanitizeMailSender({ account: 0, replyTo: 'not an address', fromName: 'A\r\nBcc: x@y.vn <z>' })).toEqual({
      account: null, fromName: 'A Bcc: x@y.vn z', replyTo: '', signature: '', reasonEnabled: true, reasonLine: '',
    });
    expect(sanitizeMailSender({ account: 2, replyTo: 'ban@hbac.vn' })).toMatchObject({ account: 2, replyTo: 'ban@hbac.vn' });
  });
});

// Plan CN 7: on staging a campaign set to the backup account, which was not set up, answered "hết hạn mức hôm nay".
describe('a named account says what is really wrong', () => {
  it('not set up: says so and where to set it, and holds no queue (it is no limit)', async () => {
    const { env } = setup('one@hbac.vn', null);
    const session = await openMailSession(env, { queue: true });
    const out = await session.send(message('a@x.vn'), { account: 2 });
    await session.close();
    expect(out).toMatchObject({ ok: false, quotaExceeded: false });
    expect((out as { error: string }).error).toMatch(/dự phòng chưa được cài.*Cài đặt → Email/);
    expect(sentFrom).toEqual([]);
    expect(await mailProblem(env, 2)).toMatch(/dự phòng chưa được cài/);
    expect(await mailProblem(env, null)).toBeNull();
    expect(await mailProblem(env, 1)).toBeNull();
  });

  it('held after Gmail answered with its limit: says it rests an hour and how to send anyway', async () => {
    const { env } = setup('one@hbac.vn', 'two@hbac.vn');
    await env.CACHE.put(accountPauseKey(2), String(Date.now() + 3_600_000));
    const session = await openMailSession(env, { queue: true });
    const out = await session.send(message('a@x.vn'), { account: 2 });
    await session.close();
    expect(out).toMatchObject({ ok: false, quotaExceeded: true });
    expect((out as { error: string }).error).toMatch(/dự phòng đang tạm nghỉ một giờ.*Tự động/);
  });

  it('out of its 24 hours: says that account is out, not every one', async () => {
    const { env } = setup('one@hbac.vn', 'two@hbac.vn', { two: 1 });
    const session = await openMailSession(env, { queue: true });
    expect(await session.send(message('a@x.vn'), { account: 2 })).toMatchObject({ ok: true, account: 2 });
    const out = await session.send(message('b@x.vn'), { account: 2 });
    await session.close();
    expect((out as { error: string }).error).toBe('Tài khoản gửi dự phòng đã dùng hết lượt gửi trong 24 giờ.');
  });
});

// Plan CL 1: more than two accounts, in the club's order; the queue moves down the order as each is out.
describe('several sending accounts in the club order', () => {
  function setupN(users: Record<number, string>, order = '') {
    sentFrom.length = 0;
    const db = sqliteD1();
    const set = (k: string, v: string) => db.raw.prepare('INSERT INTO system_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, v);
    for (const [n, user] of Object.entries(users)) {
      const sfx = n === '1' ? '' : `_${n}`;
      for (const [k, v] of [['MAIL_PROVIDER', 'smtp'], ['MAIL_FROM_ADDRESS', user], ['MAIL_FROM_NAME', `HBAC ${n}`], ['SMTP_HOST', 'smtp.gmail.com'], ['SMTP_PORT', '465'], ['SMTP_USER', user]]) set(`${k}${sfx}`, v);
    }
    if (order) set('MAIL_ACCOUNTS', order);
    return { env: { DB: db, CACHE: memoryKv(), ENVIRONMENT: 'production' } as unknown as Env };
  }

  it('sends from the first in the order with room, moving to the third when the first two are out', async () => {
    const { env } = setupN({ 1: 'full@one.vn', 2: 'full@two.vn', 3: 'three@hbac.vn' });
    const session = await openMailSession(env, { queue: true });
    expect(await session.send(message('a@x.vn'))).toMatchObject({ ok: true, account: 3 });
    await session.close();
    expect(sentFrom.map((x) => x.user)).toEqual(['three@hbac.vn']);
    // Counted against account 3's own budget (mail_account_hours allowed only 1 and 2 before migration 0056).
    const counted = (env.DB as unknown as { raw: { prepare(q: string): { all(): unknown[] } } }).raw.prepare('SELECT account, SUM(n) AS n FROM mail_account_hours GROUP BY account').all();
    expect(counted).toEqual([{ account: 3, n: 1 }]);
  });

  it('follows the order the club set, not the numbers', async () => {
    const { env } = setupN({ 1: 'one@hbac.vn', 2: 'two@hbac.vn', 3: 'three@hbac.vn' }, '3,1,2');
    const session = await openMailSession(env, { queue: true });
    expect(await session.send(message('a@x.vn'))).toMatchObject({ ok: true, account: 3 });
    await session.close();
  });

  it('lists, orders and removes accounts; the first cannot be removed', async () => {
    const { listMailAccounts, setMailAccountOrder, removeMailAccount } = await import('../src/db/mail-config');
    const { env } = setupN({ 1: 'one@hbac.vn', 2: 'two@hbac.vn', 4: 'four@hbac.vn' });
    expect(await listMailAccounts(env)).toEqual({
      accounts: [
        { account: 1, fromAddress: 'one@hbac.vn', configured: true, enabled: true },
        { account: 2, fromAddress: 'two@hbac.vn', configured: true, enabled: true },
        { account: 4, fromAddress: 'four@hbac.vn', configured: true, enabled: true },
      ],
      next: 3,
    });
    await setMailAccountOrder(env, [4, 1, 2]);
    expect((await listMailAccounts(env)).accounts.map((a) => a.account)).toEqual([4, 1, 2]);
    await expect(setMailAccountOrder(env, [4, 1])).rejects.toThrow(/đủ mọi tài khoản/);
    await expect(removeMailAccount(env, 1)).rejects.toThrow(/không bỏ được/);
    await removeMailAccount(env, 4);
    expect((await listMailAccounts(env)).accounts.map((a) => a.account)).toEqual([1, 2]);
    expect(await mailProblem(env, 4)).toMatch(/dự phòng số 4 chưa được cài/);
  });
});


// Plan CL 2: the system's own mail (codes, notifications, a khoản's mail) has an account and a name of its own.
describe("the system's own sender", () => {
  function setupSys(users: Record<number, string>, extra: Record<string, string> = {}) {
    sentFrom.length = 0;
    const db = sqliteD1();
    const set = (k: string, v: string) => db.raw.prepare('INSERT INTO system_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, v);
    for (const [n, user] of Object.entries(users)) {
      const sfx = n === '1' ? '' : `_${n}`;
      for (const [k, v] of [['MAIL_PROVIDER', 'smtp'], ['MAIL_FROM_ADDRESS', user], ['MAIL_FROM_NAME', `HBAC ${n}`], ['SMTP_HOST', 'smtp.gmail.com'], ['SMTP_PORT', '465'], ['SMTP_USER', user]]) set(`${k}${sfx}`, v);
    }
    for (const [k, v] of Object.entries(extra)) set(k, v);
    return { DB: db, CACHE: memoryKv(), ENVIRONMENT: 'production' } as unknown as Env;
  }

  it('goes from the account chosen for it, with the name chosen for it; a campaign keeps the club order', async () => {
    const env = setupSys({ 1: 'one@hbac.vn', 2: 'two@hbac.vn' }, { MAIL_SYSTEM_ACCOUNT: '2', MAIL_SYSTEM_FROM_NAME: 'HBAC Hub' });
    const session = await openMailSession(env);
    expect(await session.send(message('a@x.vn'), { system: true })).toMatchObject({ ok: true, account: 2 });
    expect(await session.send(message('b@x.vn'))).toMatchObject({ ok: true, account: 1 });
    await session.close();
    expect(sentFrom.map((x) => [x.user, x.fromName])).toEqual([['two@hbac.vn', 'HBAC Hub'], ['one@hbac.vn', 'HBAC 1']]);
  });

  it('moves on to the others when its account is out: system mail is never stopped by one account', async () => {
    const env = setupSys({ 1: 'one@hbac.vn', 2: 'full@two.vn' }, { MAIL_SYSTEM_ACCOUNT: '2' });
    const session = await openMailSession(env);
    expect(await session.send(message('a@x.vn'), { system: true })).toMatchObject({ ok: true, account: 1 });
    await session.close();
  });
});
