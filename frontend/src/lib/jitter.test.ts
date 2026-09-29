import { describe, expect, it } from 'vitest';
import { every, jitter, spreadFor } from './jitter';

describe('jitter', () => {
  it('stays within ±20%', () => {
    expect(jitter(60_000, 0.2, () => 0)).toBe(48_000);
    expect(jitter(60_000, 0.2, () => 1)).toBe(72_000);
    for (let i = 0; i < 200; i++) {
      const v = spreadFor(15_000, Date.now() + i * 997);
      expect(v).toBeGreaterThanOrEqual(12_000);
      expect(v).toBeLessThanOrEqual(18_000);
    }
  });
  it('gives the same interval for the same last fetch, so re-renders never restart the timer', () => {
    const q = { state: { dataUpdatedAt: 1_759_100_000_123 } };
    const poll = every(15_000);
    expect(new Set(Array.from({ length: 50 }, () => poll(q))).size).toBe(1);
  });
  it('spreads different fetches apart', () => {
    const poll = every(15_000);
    const values = new Set(Array.from({ length: 50 }, (_, i) => poll({ state: { dataUpdatedAt: 1_759_100_000_000 + i * 1013 } })));
    expect(values.size).toBeGreaterThan(40);
  });
});
