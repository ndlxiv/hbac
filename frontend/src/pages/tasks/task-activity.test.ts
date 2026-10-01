import type { TaskActivity } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { activityTime, draftKey, groupActivity, readDraft, unconfirmed, writeDraft } from './task-activity';

const line = (id: number, who: string, at: string, kind: TaskActivity['kind'] = 'comment'): TaskActivity => ({
  id, kind, by: { memberId: who, fullName: who }, body: 'x', fromStatus: null, toStatus: null, at,
});

describe('groupActivity', () => {
  it("joins one person's comments however far apart, as in a chat", () => {
    const g = groupActivity([
      line(1, 'a', '2026-10-01T10:00:00+07:00'),
      line(2, 'a', '2026-10-01T10:04:59+07:00'),
      line(3, 'a', '2026-10-03T08:00:00+07:00'),
    ]);
    expect(g.map((x) => x.continued)).toEqual([false, true, true]);
  });

  it("brings the name back after someone else's comment or an event", () => {
    const g = groupActivity([
      line(1, 'a', '2026-10-01T10:00:00+07:00'),
      line(2, 'b', '2026-10-01T10:01:00+07:00'),
      line(3, 'a', '2026-10-01T10:02:00+07:00'),
      line(4, 'a', '2026-10-01T10:03:00+07:00', 'status'),
      line(5, 'a', '2026-10-01T10:04:00+07:00'),
      line(6, 'a', '2026-10-01T10:05:00+07:00'),
    ]);
    expect(g.map((x) => x.continued)).toEqual([false, false, false, false, false, true]);
  });
});

describe('unconfirmed', () => {
  const sent = (key: number, body: string, after: number, failed = false) => ({ key, body, after, failed });
  it('drops a pending comment once its own line is in, in that same render', () => {
    const activity = [line(10, 'me', '2026-10-01T10:00:00+07:00'), { ...line(11, 'me', '2026-10-01T10:01:00+07:00'), body: 'chào' }];
    expect(unconfirmed(activity, [sent(1, 'chào', 10)], 'me')).toEqual([]);
  });
  it('keeps it while the line is not there yet, or is older, or is someone else\'s', () => {
    const older = [{ ...line(9, 'me', '2026-10-01T10:00:00+07:00'), body: 'chào' }];
    expect(unconfirmed(older, [sent(1, 'chào', 10)], 'me')).toHaveLength(1);
    const theirs = [{ ...line(11, 'b', '2026-10-01T10:00:00+07:00'), body: 'chào' }];
    expect(unconfirmed(theirs, [sent(1, 'chào', 10)], 'me')).toHaveLength(1);
  });
  it('matches two identical comments one to one, and always keeps a failed one', () => {
    const one = [{ ...line(11, 'me', '2026-10-01T10:00:00+07:00'), body: 'ok' }];
    expect(unconfirmed(one, [sent(1, 'ok', 10), sent(2, 'ok', 10)], 'me').map((p) => p.key)).toEqual([2]);
    expect(unconfirmed(one, [sent(1, 'ok', 10, true)], 'me')).toHaveLength(1);
  });
});

describe('activityTime', () => {
  const now = new Date('2026-10-01T15:00:00+07:00');
  it('shows only the clock today, in Vietnam time', () => {
    expect(activityTime('2026-10-01T09:05:00+07:00', now)).toBe('09:05');
    // 23:30 UTC on 30/09 is 06:30 on 01/10 in Vietnam: today.
    expect(activityTime('2026-09-30T23:30:00Z', now)).toBe('06:30');
  });
  it('says Hôm qua for yesterday', () => {
    expect(activityTime('2026-09-30T23:59:00+07:00', now)).toBe('Hôm qua 23:59');
  });
  it('gives day and month this year, and the year before', () => {
    expect(activityTime('2026-09-28T11:41:00+07:00', now)).toBe('28/09, 11:41');
    expect(activityTime('2025-12-31T08:00:00+07:00', now)).toBe('31/12/2025, 08:00');
  });
  it('gives nothing for a broken date', () => {
    expect(activityTime('nope', now)).toBe('');
  });
});

describe('comment drafts', () => {
  const store = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
  };
  it('keeps one per member and task, and forgets an empty one', () => {
    const s = store();
    writeDraft(s, draftKey('3', 12), 'đang viết');
    expect(readDraft(s, draftKey('3', 12))).toBe('đang viết');
    expect(readDraft(s, draftKey('4', 12))).toBe('');
    writeDraft(s, draftKey('3', 12), '   ');
    expect(s.m.size).toBe(0);
  });
  it('never throws when storage does', () => {
    const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('full'); }, removeItem: () => { throw new Error('x'); } };
    expect(readDraft(broken, 'k')).toBe('');
    expect(() => writeDraft(broken, 'k', 'a')).not.toThrow();
    expect(readDraft(null, 'k')).toBe('');
  });
});
