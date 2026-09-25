import { describe, expect, it } from 'vitest';
import { timeAgo } from './time-ago';

const NOW = new Date('2026-09-25T12:00:00Z').getTime();
const ago = (ms: number) => new Date(NOW - ms).toISOString();

describe('timeAgo', () => {
  it.each([
    [ago(10_000), 'Vừa xong'],
    [ago(5 * 60_000), '5 phút trước'],
    [ago(3 * 3_600_000), '3 giờ trước'],
    [ago(2 * 86_400_000), '2 ngày trước'],
  ])('%s → %s', (iso, want) => {
    expect(timeAgo(iso, NOW)).toBe(want);
  });

  it('shows a date past a week, with the year only when it differs', () => {
    expect(timeAgo('2026-09-04T12:00:00Z', NOW)).toBe('04/09');
    expect(timeAgo('2025-09-04T12:00:00Z', NOW)).toBe('04/09/2025');
  });

  it('treats a clock slightly ahead as just now, and garbage as empty', () => {
    expect(timeAgo(ago(-5_000), NOW)).toBe('Vừa xong');
    expect(timeAgo('not a date', NOW)).toBe('');
  });
});
