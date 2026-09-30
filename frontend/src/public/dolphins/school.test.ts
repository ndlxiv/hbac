import { describe, expect, it } from 'vitest';
import { burst, createSchool, resize, schoolSize, step, TUNING, type Dolphin, type School } from './school';

/** A repeatable random source, so a failing run can be replayed. */
function seeded(seed = 7) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const one = (x: number, y: number, vx = 60, vy = 0): Dolphin => ({ x, y, vx, vy, size: 24, alpha: 0.5, phase: 0 });
const world = (dolphins: Dolphin[], w = 1200, h = 800): School => ({ w, h, dolphins, bubbles: [], pointer: null, time: 0 });
const run = (s: School, seconds: number, rand = seeded()) => {
  for (let t = 0; t < seconds; t += 1 / 60) step(s, 1 / 60, rand);
};
const gap = (a: Dolphin, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe('the school', () => {
  it('is smaller on narrow screens', () => {
    expect(schoolSize(390)).toBeLessThan(schoolSize(800));
    expect(schoolSize(800)).toBeLessThan(schoolSize(1440));
  });

  it('keeps every dolphin between the slowest and the fastest speed', () => {
    const s = createSchool(40, 1200, 800, seeded(3));
    run(s, 4);
    for (const d of s.dolphins) {
      const v = Math.hypot(d.vx, d.vy);
      expect(v).toBeGreaterThanOrEqual(TUNING.minSpeed - 1e-6);
      expect(v).toBeLessThanOrEqual(TUNING.maxSpeed + 1e-6);
    }
  });

  it('never leaves the first screen', () => {
    const s = createSchool(50, 900, 600, seeded(11));
    run(s, 20);
    for (const d of s.dolphins) {
      expect(d.x).toBeGreaterThanOrEqual(0);
      expect(d.x).toBeLessThanOrEqual(900);
      expect(d.y).toBeGreaterThanOrEqual(0);
      expect(d.y).toBeLessThanOrEqual(600);
    }
  });

  it('keeps two dolphins from swimming into each other', () => {
    const a = one(600, 400), b = one(606, 402);
    const s = world([a, b]);
    run(s, 0.6);
    expect(gap(a, b)).toBeGreaterThan(12);
  });

  it('turns back before an edge', () => {
    const d = one(1150, 400, 100, 0);
    const s = world([d]);
    run(s, 2);
    expect(d.vx).toBeLessThan(0);
  });
});

describe('the pointer', () => {
  it('parts the school when it moves close', () => {
    const d = one(600, 400, 0, 0);
    const s = world([d]);
    s.pointer = { x: 560, y: 400, still: 0 };
    const before = gap(d, s.pointer);
    for (let t = 0; t < 0.5; t += 1 / 60) {
      s.pointer.still = 0; // still moving
      step(s, 1 / 60, seeded());
    }
    expect(gap(d, s.pointer)).toBeGreaterThan(before);
  });

  it('draws the curious ones in when it is left still', () => {
    const d = one(600, 400, 0, 60);
    const s = world([d]);
    s.pointer = { x: 380, y: 400, still: TUNING.curiousAfter + 0.1 };
    const before = gap(d, s.pointer);
    run(s, 2);
    expect(gap(d, s.pointer)).toBeLessThan(before);
    expect(gap(d, s.pointer)).toBeLessThan(TUNING.curiousR);
  });

  it('scatters the school from a press, with bubbles that rise and fade', () => {
    const d = one(620, 400, 0, 0);
    const s = world([d]);
    burst(s, 600, 400, seeded());
    expect(d.vx).toBeGreaterThan(0);
    expect(s.bubbles.length).toBeGreaterThan(0);
    const y0 = s.bubbles[0]!.y;
    step(s, 1 / 60, seeded());
    expect(s.bubbles[0]!.y).toBeLessThan(y0);
    run(s, 3);
    expect(s.bubbles).toHaveLength(0);
  });

  it('leaves far dolphins alone on a press', () => {
    const d = one(100, 100, 60, 0);
    const s = world([d]);
    burst(s, 1000, 700, seeded());
    expect(d.vx).toBe(60);
    expect(d.vy).toBe(0);
  });
});

it('pulls the school back inside when the screen shrinks', () => {
  const s = createSchool(10, 1400, 900, seeded(5));
  resize(s, 400, 300);
  for (const d of s.dolphins) {
    expect(d.x).toBeLessThanOrEqual(400);
    expect(d.y).toBeLessThanOrEqual(300);
  }
});
