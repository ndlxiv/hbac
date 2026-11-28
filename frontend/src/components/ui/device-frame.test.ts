import { describe, expect, it } from 'vitest';
import { PHONE_SCREEN, deviceSize, fitDevice } from './device-frame';

describe('device screens (Plan CT)', () => {
  it('a computer is 16:9 at its width, a phone 9:16', () => {
    const d = deviceSize('desktop', 1440);
    expect(d).toEqual({ width: 1440, height: 810 });
    expect(d.width / d.height).toBeCloseTo(16 / 9, 2);
    const p = deviceSize('phone', 1440);
    expect(p).toEqual(PHONE_SCREEN);
    expect(p.width / p.height).toBeCloseTo(9 / 16, 2);
  });

  it('shrinks to the room, whichever side is short, and never grows', () => {
    expect(fitDevice({ width: 720, height: Infinity }, { width: 1440, height: 810 })).toBeCloseTo(0.5);
    expect(fitDevice({ width: 2000, height: 405 }, { width: 1440, height: 810 })).toBeCloseTo(0.5);
    expect(fitDevice({ width: 3000, height: 3000 }, { width: 390, height: 693 })).toBe(1);
    expect(fitDevice({ width: 0, height: 0 }, { width: 390, height: 693 })).toBe(1);
  });
});
