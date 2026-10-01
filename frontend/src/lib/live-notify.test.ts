import { describe, expect, it } from 'vitest';
import { parseAppLive, popsUp, staleAfter } from './live-notify';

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
