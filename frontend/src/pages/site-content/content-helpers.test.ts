import { vnTime } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { moveItem, recruitmentStatus, remaining, removeItem, replaceItem } from './content-helpers';

describe('list helpers', () => {
  it('moves an item up and down, and ignores moves off either end', () => {
    expect(moveItem(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moveItem(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    expect(moveItem(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    expect(moveItem(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
  });

  it('replaces and removes without mutating the input', () => {
    const src = [{ q: 'x' }, { q: 'y' }];
    expect(replaceItem(src, 1, { q: 'z' })).toEqual([{ q: 'x' }, { q: 'z' }]);
    expect(removeItem(src, 0)).toEqual([{ q: 'y' }]);
    expect(src).toEqual([{ q: 'x' }, { q: 'y' }]);
  });
});

describe('remaining', () => {
  it.each([
    [3 * 86_400_000 - 5_000, 'còn 3 ngày'],
    [36 * 3_600_000, 'còn 2 ngày'],
    [5 * 3_600_000 + 60_000, 'còn 5 giờ'],
    [20 * 60_000, 'còn dưới 1 giờ'],
  ])('%i ms → %s', (ms, want) => {
    expect(remaining(ms)).toBe(want);
  });
});

describe('recruitmentStatus', () => {
  const r = { enabled: true, opensAt: '2026-09-01T00:00', closesAt: '2026-09-16T23:59' };
  it.each([
    [{ ...r, enabled: false }, '2026-09-10T00:00', 'off', 'Đang tắt'],
    [r, '2026-08-29T00:00', 'waiting', 'còn 3 ngày'],
    [r, '2026-09-13T12:00', 'open', 'còn 3 ngày'],
    [r, '2026-09-16T20:00', 'open', 'còn 4 giờ'],
    [r, '2026-09-13T23:59:00'.slice(0, 16), 'open', 'còn 3 ngày'],
    [r, '2026-09-20T00:00', 'closed', 'nên tắt'],
  ])('%j at %s → %s', (content, now, tone, text) => {
    const s = recruitmentStatus(content, vnTime(now));
    expect(s.tone).toBe(tone);
    expect(s.text).toContain(text);
  });
});
