import { describe, expect, it } from 'vitest';
import { allIn, lockedKind, pickable, prune, someIn, toggleAll, toggleKey } from './selection';

describe('choosing rows', () => {
  it('toggles one key in and out without touching the set it was given', () => {
    const base = new Set([1]);
    const withTwo = toggleKey(base, 2);
    expect([...withTwo].sort()).toEqual([1, 2]);
    expect([...base]).toEqual([1]);
    expect([...toggleKey(withTwo, 1)]).toEqual([2]);
  });

  it('knows all and some of a list, and an empty list is never all', () => {
    expect(allIn(new Set([1, 2]), [1, 2])).toBe(true);
    expect(allIn(new Set([1]), [1, 2])).toBe(false);
    expect(allIn(new Set<number>(), [])).toBe(false);
    expect(someIn(new Set([2]), [1, 2])).toBe(true);
    expect(someIn(new Set([3]), [1, 2])).toBe(false);
  });

  it('chooses all of what is shown, and takes them out again, leaving the others alone', () => {
    const hidden = new Set(['x']);
    const all = toggleAll(hidden, ['a', 'b']);
    expect([...all].sort()).toEqual(['a', 'b', 'x']);
    expect([...toggleAll(all, ['a', 'b'])]).toEqual(['x']);
    // Some in already: choosing all brings in the rest.
    expect([...toggleAll(new Set(['a']), ['a', 'b'])].sort()).toEqual(['a', 'b']);
  });

  it('drops a row that went away', () => {
    expect([...prune(new Set([1, 2, 3]), [2, 3, 4])].sort()).toEqual([2, 3]);
  });
});

describe('the kind a choice is locked to', () => {
  const rows = [
    { id: 1, kind: 'report' as const },
    { id: 2, kind: 'cash' as const },
    { id: 3, kind: null },
  ];
  const lock = (picked: number[]) => lockedKind(new Set(picked), rows, (r) => r.id, (r) => r.kind);

  it('is nothing while nothing is chosen', () => {
    expect(lock([])).toBeNull();
  });

  it('is the kind of the row chosen, and lets only that kind in', () => {
    expect(lock([2])).toBe('cash');
    expect(pickable('cash', 'cash')).toBe(true);
    expect(pickable('cash', 'report')).toBe(false);
  });

  it('lets any row with a kind in while nothing is locked, and never one without', () => {
    expect(pickable(null, 'report')).toBe(true);
    expect(pickable(null, null)).toBe(false);
    expect(pickable('report', null)).toBe(false);
  });
});
