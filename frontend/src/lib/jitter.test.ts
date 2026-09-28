import { describe, expect, it } from 'vitest';
import { every, jitter } from './jitter';

describe('jitter', () => {
  it('stays within ±20%', () => {
    expect(jitter(60_000, 0.2, () => 0)).toBe(48_000);
    expect(jitter(60_000, 0.2, () => 1)).toBe(72_000);
    for (let i = 0; i < 200; i++) {
      const v = every(15_000)();
      expect(v).toBeGreaterThanOrEqual(12_000);
      expect(v).toBeLessThanOrEqual(18_000);
    }
  });
});
