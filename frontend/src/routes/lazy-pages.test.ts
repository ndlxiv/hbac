import { describe, expect, it } from 'vitest';
import { connectionIsPoor } from './lazy-pages';

describe('connectionIsPoor (Plan DL 5)', () => {
  it('skips warming on a saving or 2G connection', () => {
    expect(connectionIsPoor({ saveData: true })).toBe(true);
    expect(connectionIsPoor({ effectiveType: '2g' })).toBe(true);
    expect(connectionIsPoor({ effectiveType: 'slow-2g' })).toBe(true);
  });
  it('warms on anything else, and where the browser does not say', () => {
    expect(connectionIsPoor({ effectiveType: '4g' })).toBe(false);
    expect(connectionIsPoor({ effectiveType: '3g' })).toBe(false);
    expect(connectionIsPoor(undefined)).toBe(false);
  });
});
