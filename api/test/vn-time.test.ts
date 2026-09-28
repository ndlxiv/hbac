import { vnDate, vnDaysSince, vnIso, vnMs, vnStamp } from '@hbac/contract';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { recentMonths } from '../src/domain/queries';

// 00:30 on 1 October 2026 in Vietnam = 17:30 UTC on 30 September: the hour where UTC is still "yesterday".
const EARLY = Date.parse('2026-09-30T17:30:00Z');

describe('Vietnam time helpers (Plan U, part 0)', () => {
  it('stamps and dates in Vietnam time, even between midnight and 07:00', () => {
    expect(vnStamp(EARLY)).toBe('2026-10-01 00:30:00');
    expect(vnDate(EARLY)).toBe('2026-10-01');
  });

  it('turns a stored time into ISO with +07:00 and back to the same instant', () => {
    expect(vnIso('2026-10-01 00:30:00')).toBe('2026-10-01T00:30:00+07:00');
    expect(vnMs('2026-10-01 00:30:00')).toBe(EARLY);
    expect(vnIso('2026-10-01T19:05')).toBe('2026-10-01T19:05:00+07:00');
    expect(vnIso(null)).toBeNull();
    expect(vnIso('2026-10-01T00:30:00+07:00')).toBe('2026-10-01T00:30:00+07:00');
  });

  it('counts overdue days on the Vietnam calendar', () => {
    expect(vnDaysSince('2026-10-01', EARLY)).toBe(0);
    expect(vnDaysSince('2026-09-30', EARLY)).toBe(1);
    expect(vnDaysSince('2026-09-01', EARLY)).toBe(30);
  });

  it('puts the 1st of the month after midnight in the new month', () => {
    expect(recentMonths(2, new Date(EARLY))).toEqual(['2026-09', '2026-10']);
  });
});

describe('nothing is written or compared in UTC any more', () => {
  const files = (dir: string): string[] =>
    readdirSync(new URL(dir, import.meta.url), { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? files(`${dir}${e.name}/`) : e.name.endsWith('.ts') ? [`${dir}${e.name}`] : [],
    );
  const src = files('../src/').map((f) => [f, readFileSync(new URL(f, import.meta.url), 'utf8')] as const);

  it("every datetime/julianday/date/strftime of 'now' in the code adds 7 hours", () => {
    const bad = src.flatMap(([f, s]) =>
      [...s.matchAll(/(datetime|julianday|date|strftime)\(([^)]*'now'[^)]*)\)/g)].filter((m) => !m[2].includes("'+7 hours'")).map((m) => `${f}: ${m[0]}`),
    );
    expect(bad).toEqual([]);
  });

  it('no stored time is sent out as UTC (the old `…Z` suffix)', () => {
    const bad = src.filter(([, s]) => /replace\(' ', 'T'\)\}Z`|\+ 'Z'/.test(s)).map(([f]) => f);
    expect(bad).toEqual([]);
  });

  it('migrations from 0021 on only default to Vietnam time', () => {
    const dir = new URL('../migrations/', import.meta.url);
    const late = readdirSync(dir).filter((f) => f.endsWith('.sql') && f >= '0021');
    expect(late.length).toBeGreaterThan(0);
    for (const f of late) {
      const sql = readFileSync(new URL(f, dir), 'utf8');
      expect([...sql.matchAll(/DEFAULT \((datetime|date)\('now'\)\)/g)], f).toEqual([]);
    }
  });
});
