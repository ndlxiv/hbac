import { describe, expect, it } from 'vitest';
import { formatFigure, parseFigure } from './motion';

describe('figures that count up', () => {
  it('reads plain and dot-grouped numbers, and what follows them', () => {
    expect(parseFigure('150+')).toEqual({ target: 150, grouped: false, rest: '+' });
    expect(parseFigure('325.000+')).toEqual({ target: 325000, grouped: true, rest: '+' });
    expect(parseFigure('4.300+')).toEqual({ target: 4300, grouped: true, rest: '+' });
  });
  it('leaves years and words alone', () => {
    expect(parseFigure('2019')).toBeNull();
    expect(parseFigure('Top 5')).toBeNull();
    expect(parseFigure('0')).toBeNull();
  });
  it('writes a count on its way up the way the figure is written', () => {
    expect(formatFigure(12345, true)).toBe('12.345');
    expect(formatFigure(999, true)).toBe('999');
    expect(formatFigure(12345, false)).toBe('12345');
  });
});
