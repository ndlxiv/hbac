import type { GenRef } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { genChips, genLabelText, genNumber, gensText, wasInGen } from './gen-chips';

const GENS: GenRef[] = [
  { id: '1', name: 'Gen hiện tại', current: false },
  { id: '4', name: 'Gen 5', current: false },
  { id: '7', name: 'Gen 6', current: true },
];

describe('gen labels (Plan CD)', () => {
  it('reads the number in a gen name, or none', () => {
    expect(genNumber('Gen 5')).toBe('5');
    expect(genNumber('Khoá 12')).toBe('12');
    expect(genNumber('K5')).toBe('5');
    expect(genNumber('Gen 2026')).toBe('2026');
    expect(genNumber('Gen hiện tại')).toBeNull();
  });

  it('one label per gen, in the order the gens were made, the current one marked', () => {
    expect(genChips(['7', '4'], GENS)).toEqual([
      { id: '4', label: '5', name: 'Gen 5', current: false },
      { id: '7', label: '6', name: 'Gen 6', current: true },
    ]);
  });

  it('a gen without a number keeps its whole name, and an unknown gen is left out', () => {
    expect(genChips(['1', '99'], GENS)).toEqual([{ id: '1', label: 'Gen hiện tại', name: 'Gen hiện tại', current: false }]);
    expect(genChips([], GENS)).toEqual([]);
  });

  it('says them in words for a screen reader or a CSV cell', () => {
    expect(gensText(genChips(['4', '7'], GENS))).toBe('Gen 5, Gen 6');
  });

  it('counts someone who joined in 5 and stayed as in 6', () => {
    expect(wasInGen(['4', '7'], '7')).toBe(true);
    expect(wasInGen(['4'], '7')).toBe(false);
  });

  it('reads as one label: "Gen 5", "Gen 5, 6", a gen without a number by its name (Plan CN 7)', () => {
    expect(genLabelText(genChips(['4'], GENS))).toBe('Gen 5');
    expect(genLabelText(genChips(['7', '4'], GENS))).toBe('Gen 5, 6');
    expect(genLabelText(genChips(['1', '4'], GENS))).toBe('Gen 5, Gen hiện tại');
    expect(genLabelText(genChips(['1'], GENS))).toBe('Gen hiện tại');
    expect(genLabelText([])).toBe('');
  });
});
