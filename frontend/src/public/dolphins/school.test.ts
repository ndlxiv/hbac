import { describe, expect, it } from 'vitest';
import { burst, CALM, createSchool, resize, schoolSize, step, TUNING, type Dolphin, type School } from './school';

/** A repeatable random source, so a failing run can be replayed. */
function seeded(seed = 7) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const one = (x: number, y: number, vx = 60, vy = 0): Dolphin => {
  const angle = Math.atan2(vy, vx);
  const face = Math.cos(angle) < 0 ? -1 : 1;
  return { x, y, vx, vy, size: 24, alpha: 0.5, phase: 0, angle, face, flip: face, wander: 0, loop: face, spin: 0 };
};
const world = (dolphins: Dolphin[], w = 1200, h = 800): School => ({ w, h, dolphins, bubbles: [], pointer: null, time: 0, tuning: TUNING });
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

describe('what is drawn', () => {
  it('turns no faster than its turning rate, even pushed straight back', () => {
    const d = one(600, 400, 100, 0);
    const s = world([d]);
    s.pointer = { x: 660, y: 400, still: 0 }; // right ahead of it
    const before = Math.atan2(d.vy, d.vx);
    step(s, 1 / 60, seeded());
    const after = Math.atan2(d.vy, d.vx);
    expect(Math.abs(after - before)).toBeLessThanOrEqual(TUNING.maxTurn / 60 + 1e-9);
  });

  it('does not roll back and forth while heading straight up or down', () => {
    // Swimming up with its heading wavering either side of vertical.
    const d = one(600, 700, 2, -90);
    const s = world([d]);
    let rolls = 0;
    let face = d.face;
    for (let i = 0; i < 240; i++) {
      d.vx = (i % 2 ? 4 : -4);
      d.vy = -90;
      step(s, 1 / 60, seeded(i));
      if (d.face !== face) rolls++;
      face = d.face;
    }
    expect(rolls).toBe(0);
  });

  it('rolls over gradually when it does turn round', () => {
    const d = one(600, 400, 90, 0);
    const s = world([d]);
    d.vx = -90; // now heading left
    step(s, 1 / 60, seeded());
    step(s, 1 / 60, seeded());
    expect(d.flip).toBeGreaterThan(-1);
    run(s, 1);
    expect(d.face).toBe(-1);
    expect(d.flip).toBe(-1);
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

describe("a phone's school (02/10/2026): boids, each circling its own way round", () => {
  // The same phone screen and seeds for a computer's school and a phone's.
  const watch = (calm: boolean) => {
    let speed = 0, samples = 0, n = 0, ownWay = 0, otherWay = 0;
    for (const seed of [1, 2, 3]) {
      const s = createSchool(schoolSize(390, calm), 390, 700, seeded(seed), calm ? CALM : TUNING);
      n = s.dolphins.length;
      const prev = s.dolphins.map((d) => Math.atan2(d.vy, d.vx));
      const rand = seeded(seed + 9);
      for (let i = 0; i < 60 * 30; i++) {
        step(s, 1 / 30, rand);
        s.dolphins.forEach((d, j) => {
          const h = Math.atan2(d.vy, d.vx);
          let dh = h - prev[j]!;
          while (dh > Math.PI) dh -= 2 * Math.PI;
          while (dh < -Math.PI) dh += 2 * Math.PI;
          prev[j] = h;
          if (dh * d.loop > 0.002) ownWay++;
          else if (dh * d.loop < -0.002) otherWay++;
          speed += Math.hypot(d.vx, d.vy);
          samples++;
        });
      }
    }
    return { n, speed: speed / samples, ownWay: ownWay / samples, otherWay: otherWay / samples };
  };

  it('is a smaller, slower school', () => {
    const before = watch(false), calm = watch(true);
    expect(calm.n).toBeLessThan(before.n);
    expect(calm.speed).toBeLessThan(before.speed * 0.7);
  });

  it('turns its own way round most of the time: it swims in circles', () => {
    const calm = watch(true);
    expect(calm.ownWay).toBeGreaterThan(0.6);
    expect(calm.ownWay).toBeGreaterThan(calm.otherWay * 2);
  });

  it('circles the way its body arches: clockwise when it heads right, the other way when left', () => {
    const right = createSchool(40, 390, 700, seeded(2), CALM).dolphins;
    right.forEach((d) => expect(d.loop).toBe(d.face));
  });

  it('never jerks its head round, and swims where its head points', () => {
    const wrap = (a: number) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
    let worstChange = 0, worstSlide = 0;
    for (const seed of [1, 2, 3]) {
      const s = createSchool(schoolSize(390, true), 390, 700, seeded(seed), CALM);
      const last = s.dolphins.map((d) => d.angle), lastTurn = s.dolphins.map(() => 0);
      const rand = seeded(seed + 3);
      for (let i = 0; i < 60 * 30; i++) {
        step(s, 1 / 30, rand);
        s.dolphins.forEach((d, j) => {
          const t = wrap(d.angle - last[j]!);
          if (i > 0) worstChange = Math.max(worstChange, Math.abs(t - lastTurn[j]!));
          worstSlide = Math.max(worstSlide, Math.abs(wrap(Math.atan2(d.vy, d.vx) - d.angle)));
          last[j] = d.angle;
          lastTurn[j] = t;
        });
      }
    }
    // Its turn changes by well under a degree from one frame to the next.
    expect(worstChange).toBeLessThan((0.5 * Math.PI) / 180);
    expect(worstSlide).toBeLessThan(1e-9);
  });

  it("leaves a computer's school as it was: no circling", () => {
    expect(TUNING.curl).toBe(0);
  });
});

describe('a window that changes size (02/10/2026)', () => {
  it('keeps every swimmer in its place in proportion, not piled against the new edge', () => {
    const s = createSchool(50, 1366, 700, seeded(4));
    const before = s.dolphins.map((d) => [d.x / 1366, d.y / 700]);
    resize(s, 500, 700);
    const atEdge = s.dolphins.filter((d) => d.x >= 499).length;
    expect(atEdge).toBeLessThanOrEqual(2);
    s.dolphins.forEach((d, i) => expect(d.x / 500).toBeCloseTo(before[i]![0]!, 6));
    resize(s, 1366, 700);
    s.dolphins.forEach((d, i) => expect(d.x / 1366).toBeCloseTo(before[i]![0]!, 6));
  });

  it('grows or shrinks to the number the new width holds', () => {
    const s = createSchool(schoolSize(1366), 1366, 700, seeded(5));
    resize(s, 800, 700, schoolSize(800));
    expect(s.dolphins).toHaveLength(schoolSize(800));
    resize(s, 1920, 900, schoolSize(1920));
    expect(s.dolphins).toHaveLength(schoolSize(1920));
    expect(s.dolphins.every((d) => d.x >= 0 && d.x <= 1920 && d.y >= 0 && d.y <= 900)).toBe(true);
  });
});
