import { describe, expect, it } from 'vitest';
import { parseAppLive, staleAfter } from './live-notify';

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
    expect(staleAfter('PAYMENT_APPROVED')).toContainEqual(['approvals']);
    expect(staleAfter('BILL_NEW')).toContainEqual(['me']);
    expect(staleAfter('ROLE_GRANTED')).toContainEqual(['app-data']);
    expect(staleAfter('TASK_COMMENT')).toEqual([]);
  });
});
