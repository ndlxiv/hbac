import { LIVE_TOPICS } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { parseAppLive, popsUp, staleAfter, billStale, MONEY_KEYS, TOPIC_KEYS, topicStale } from './live-notify';
import { qk } from '../services/keys';

const note = (over: Record<string, unknown> = {}) => JSON.stringify({ kind: 'notification', notificationKind: 'TASK_ASSIGNED', title: 'Việc mới: Poster', body: 'An giao cho bạn.', link: '/tasks?task=3', ...over });

describe('parseAppLive', () => {
  it('reads one\'s own notification', () => {
    expect(parseAppLive(note())).toEqual({ kind: 'notification', notificationKind: 'TASK_ASSIGNED', title: 'Việc mới: Poster', body: 'An giao cho bạn.', link: '/tasks?task=3' });
  });

  it('keeps only an in-app link', () => {
    for (const link of ['https://evil.example', '//evil.example', 'javascript:alert(1)', 42]) {
      expect((parseAppLive(note({ link })) as { link: string | null }).link).toBeNull();
    }
  });

  it('still reads board changes, and drops anything else', () => {
    expect(parseAppLive(JSON.stringify({ kind: 'refresh', rev: 3 }))).toEqual({ kind: 'refresh', rev: 3 });
    for (const bad of ['pong', '{bad', note({ title: 5 }), JSON.stringify({ kind: 'other' })]) expect(parseAppLive(bad), bad).toBeNull();
  });
});

describe('staleAfter', () => {
  it('reads money again after bill and payment news, access after role news', () => {
    expect(staleAfter('PAYMENT_APPROVED')).toContainEqual(['approvals', 'payments']);
    expect(staleAfter('BILL_NEW')).toContainEqual(['me', 'debts']);
    expect(staleAfter('REIMBURSED')).toContainEqual(['approvals', 'reimbursements']);
    expect(staleAfter('ROLE_GRANTED')).toEqual([['me', 'profile'], ['app-data']]);
    expect(staleAfter('TASK_COMMENT')).toEqual([]);
  });

  it('never reads the counts twice, the profile for money news, or receipt bytes (Plan AU 3)', () => {
    for (const k of ['BILL_NEW', 'PAYMENT_APPROVED', 'DEBT_REMINDER', 'REIMBURSED', 'ROLE_GRANTED']) {
      const keys = staleAfter(k);
      // ['approvals'] alone, ['me'] alone or ['bills'] would cover the counts, every 'me' query or receipts.
      for (const wide of [['approvals'], ['me'], ['bills']]) expect(keys).not.toContainEqual(wide);
      expect(keys).not.toContainEqual(['approvals', 'counts']);
    }
    expect(staleAfter('BILL_NEW')).not.toContainEqual(['me', 'profile']);
  });
});

describe('which notifications pop up', () => {
  it('interrupts for news with an action, never for the chat of a task', () => {
    for (const k of ['TASK_ASSIGNED', 'TASK_SUBMITTED', 'TASK_APPROVED', 'TASK_RETURNED', 'TASK_DUE', 'TASK_UPDATED', 'BILL_APPROVED', 'ANNOUNCEMENT']) {
      expect(popsUp(k)).toBe(true);
    }
    expect(popsUp('TASK_COMMENT')).toBe(false);
  });
});

describe('a bill signal (Plan BM)', () => {
  it('is read only with a bill number and a known kind', () => {
    expect(parseAppLive(JSON.stringify({ kind: 'bill', billId: 18, what: 'money' }))).toEqual({ kind: 'bill', billId: 18, what: 'money' });
    expect(parseAppLive(JSON.stringify({ kind: 'bill', billId: 18, what: 'mail' }))).toEqual({ kind: 'bill', billId: 18, what: 'mail' });
    for (const bad of [{ kind: 'bill', billId: '18', what: 'money' }, { kind: 'bill', billId: 0, what: 'money' }, { kind: 'bill', billId: 18, what: 'all' }]) {
      expect(parseAppLive(JSON.stringify(bad))).toBeNull();
    }
  });

  it('reads the bill again, never its receipts, and every money list unless only its mail moved', () => {
    const money = billStale({ kind: 'bill', billId: 18, what: 'money' });
    expect(money[0]).toEqual({ key: ['bills', 18], exact: true });
    expect(money.map((k) => k.key[0])).toEqual(expect.arrayContaining(['me', 'approvals', 'dashboard', 'reports', 'activity']));
    const mail = billStale({ kind: 'bill', billId: 18, what: 'mail' });
    expect(mail).toEqual([{ key: ['bills', 18], exact: true }, { key: ['me', 'bills'] }]);
  });

  it('covers every money screen the app reads', () => {
    const keys = MONEY_KEYS.map((k) => JSON.stringify(k.key));
    for (const k of [qk.myDebts, qk.myCreatedBills, qk.unsettled, qk.pendingBills, qk.pendingPayments('all'), qk.reimbursements, qk.dashboard, qk.unpaidDebts, qk.clubActivity('gen'), qk.memberStanding('4')]) {
      expect(keys.some((p) => JSON.stringify(k).startsWith(p.slice(0, -1)))).toBe(true);
    }
  });
});

describe('read again (Plan LIVE)', () => {
  it('takes a stale frame with known topics only, each once', () => {
    expect(parseAppLive('{"kind":"stale","topics":["docs","docs","nope"]}')).toEqual({ kind: 'stale', topics: ['docs'] });
    expect(parseAppLive('{"kind":"stale","topics":["nope"]}')).toBeNull();
    expect(parseAppLive('{"kind":"stale","topics":"docs"}')).toBeNull();
  });

  it('reads again what each topic shows, each key once', () => {
    const keys = topicStale({ kind: 'stale', topics: ['posts', 'site'] }).map((k) => k.key);
    expect(keys).toEqual([['posts'], ['media'], ['site-content']]);
    expect(topicStale({ kind: 'stale', topics: ['members'] }).map((k) => k.key)).toContainEqual(['app-data']);
  });

  it('covers every topic the contract names', () => {
    for (const t of LIVE_TOPICS) expect(TOPIC_KEYS[t].length).toBeGreaterThan(0);
  });
});
