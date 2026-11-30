import { describe, expect, it } from 'vitest';
import { claimedWhen } from './approval-groups';

describe('claimedWhen', () => {
  const now = Date.parse('2026-10-17T10:00:00+07:00');
  it('today, yesterday, another day, as the canvas writes them', () => {
    expect(claimedWhen('2026-10-17T09:12:00+07:00', now)).toBe('09:12 hôm nay');
    expect(claimedWhen('2026-10-16T21:05:00+07:00', now)).toBe('hôm qua 21:05');
    expect(claimedWhen('2026-10-15T10:02:00+07:00', now)).toBe('15/10, 10:02');
  });
  it('shorter on a phone', () => {
    expect(claimedWhen('2026-10-17T09:12:00+07:00', now, true)).toBe('09:12');
    expect(claimedWhen('2026-10-16T21:05:00+07:00', now, true)).toBe('hôm qua');
    expect(claimedWhen('2026-10-15T10:02:00+07:00', now, true)).toBe('15/10');
  });
  it('is the Vietnam day, not UTC: 00:30 on the 17th is today', () => {
    expect(claimedWhen('2026-10-17T00:30:00+07:00', now)).toBe('00:30 hôm nay');
  });
  it('says nothing without a time', () => {
    expect(claimedWhen(null, now)).toBe('');
  });
});
