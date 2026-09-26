import { describe, expect, it } from 'vitest';
import { formatVnd, prizeTotal, shortVnd } from './prizes';

const HBAAC_2026 = [
  { place: 'Quán quân', value: '10.000.000đ' },
  { place: 'Á quân', value: '5.000.000đ' },
  { place: 'Quý quân', value: '3.000.000đ' },
  { place: 'Giải Khuyến khích (2 đội)', value: '1.000.000đ/đội' },
  { place: 'Đội thi được yêu thích nhất', value: '1.000.000đ' },
];

describe('prizeTotal', () => {
  it('adds the amounts, a per-team prize once per team', () => {
    expect(prizeTotal(HBAAC_2026)).toBe(21_000_000);
  });

  it('accepts the usual ways of writing an amount', () => {
    expect(prizeTotal([{ place: 'A', value: '5,000,000 VND' }, { place: 'B', value: '2000000' }, { place: 'C', value: '1.000.000 ₫' }])).toBe(8_000_000);
  });

  it('counts a per-team prize once when the place names no team count', () => {
    expect(prizeTotal([{ place: 'Khuyến khích', value: '1.000.000đ/đội' }])).toBe(1_000_000);
  });

  it('gives up rather than guess when a prize is not an amount', () => {
    expect(prizeTotal([{ place: 'Quán quân', value: '10.000.000đ' }, { place: 'Á quân', value: 'Học bổng' }])).toBeNull();
    expect(prizeTotal([])).toBeNull();
  });
});

describe('formatting', () => {
  it('writes amounts the Vietnamese way', () => {
    expect(formatVnd(21_000_000)).toBe('21.000.000đ');
    expect(shortVnd(21_000_000)).toBe('21 triệu');
    expect(shortVnd(1_500_000)).toBe('1.500.000đ');
  });
});
