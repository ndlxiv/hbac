import { describe, expect, it } from 'vitest';
import { roundDone, roundStalled } from './campaign-pump';

describe('roundStalled (Plan CK)', () => {
  it('never holds back the first round', () => {
    expect(roundStalled(null, { sent: 0, failed: 0 })).toBe(false);
  });
  it('rests after a round that moved nothing past the one before', () => {
    expect(roundStalled(40, { sent: 38, failed: 2 })).toBe(true);
    expect(roundStalled(40, { sent: 30, failed: 5 })).toBe(true);
  });
  it('goes straight on while rounds move, failures counted as moved', () => {
    expect(roundStalled(40, { sent: 60, failed: 0 })).toBe(false);
    expect(roundStalled(40, { sent: 40, failed: 1 })).toBe(false);
  });
  it('counts sent and failed together', () => {
    expect(roundDone({ sent: 7, failed: 3 })).toBe(10);
  });
});
