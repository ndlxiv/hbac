import { describe, expect, it } from 'vitest';

// Every choice from a list is Select (Plan CZ, 29/11/2026), held by reading the source: a bare `<select>` would draw
// Windows' own list again, with none of the club's look.
const sources = import.meta.glob(['../../**/*.tsx', '!../../**/*.test.tsx'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const files = Object.entries(sources).map(([k, v]) => [new URL(k, 'file:///src/components/ui/').pathname.slice('/src/'.length), v] as const);

describe('one select', () => {
  it('finds the sources', () => {
    expect(files.length).toBeGreaterThan(100);
  });

  it('no file but Select.tsx writes a <select>', () => {
    const own = files.filter(([f, s]) => /<select\b/.test(s) && f !== 'components/ui/Select.tsx').map(([f]) => f);
    expect(own).toEqual([]);
  });
});
