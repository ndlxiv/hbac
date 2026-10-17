import { describe, expect, it } from 'vitest';
import { updatedAgo } from './doc-time';

const now = Date.parse('2026-10-17T12:00:00+07:00');
const ago = (days: number) => new Date(now - days * 86_400_000).toISOString();

describe('updatedAgo', () => {
  it('days, then weeks, then months', () => {
    expect(updatedAgo(ago(2), now)).toBe('2 ngày trước');
    expect(updatedAgo(ago(8), now)).toBe('1 tuần trước');
    expect(updatedAgo(ago(22), now)).toBe('3 tuần trước');
    expect(updatedAgo(ago(40), now)).toBe('1 tháng trước');
    expect(updatedAgo(ago(400), now)).toBe('1 năm trước');
  });
  it('within the hour', () => expect(updatedAgo(new Date(now - 5 * 60_000).toISOString(), now)).toBe('5 phút trước'));
});
