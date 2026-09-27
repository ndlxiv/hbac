import { describe, expect, it } from 'vitest';
import { formatVnd, shares, summary, toAmount } from './bill-form';

describe('amounts', () => {
  it('reads digits only, however they are typed', () => {
    expect(toAmount('1.250.000')).toBe(1_250_000);
    expect(toAmount('1 250 000 đ')).toBe(1_250_000);
    expect(toAmount('')).toBe(0);
    expect(toAmount('abc')).toBe(0);
  });

  it('writes Vietnamese thousands separators, and nothing for zero', () => {
    expect(formatVnd(1_250_000)).toBe('1.250.000');
    expect(formatVnd(0)).toBe('');
  });
});

describe('shares and the summary line', () => {
  it('previews an equal split exactly as the server stores it, remainder to the first picked', () => {
    expect([...shares(100_000, ['3', '1', '2'], 1, {}).entries()]).toEqual([
      ['3', 33_334],
      ['1', 33_333],
      ['2', 33_333],
    ]);
    expect(summary(90_000, ['1', '2', '3'], 1, {})).toEqual({ text: '3 người · mỗi người 30.000 đ', off: false });
    expect(summary(100_000, ['1', '2', '3'], 1, {}).text).toBe('3 người · mỗi người 33.333 đến 33.334 đ');
  });

  it('says how far a custom split is from the total', () => {
    expect(summary(100_000, ['1', '2'], 2, { 1: 30_000, 2: 50_000 })).toEqual({ text: 'Còn thiếu 20.000 đ', off: true });
    expect(summary(100_000, ['1', '2'], 2, { 1: 60_000, 2: 50_000 })).toEqual({ text: 'Chia thừa 10.000 đ', off: true });
    expect(summary(100_000, ['1', '2'], 2, { 1: 50_000, 2: 50_000 })).toEqual({ text: '2 người · đã chia đủ 100.000 đ', off: false });
  });
});
