import { describe, expect, it } from 'vitest';
import { joinNames, nameListParts } from './name-list';

describe('a list of names in a sentence (Plan CP 2)', () => {
  it('shows a few, then counts the rest', () => {
    const names = ['An', 'Bình', 'Cúc', 'Dũng', 'Em', 'Giang'];
    expect(nameListParts(names)).toEqual({ shown: ['An', 'Bình', 'Cúc'], rest: 3 });
  });
  it('never hides just one name', () => {
    expect(nameListParts(['An', 'Bình', 'Cúc', 'Dũng'])).toEqual({ shown: ['An', 'Bình', 'Cúc', 'Dũng'], rest: 0 });
    expect(nameListParts(['An'])).toEqual({ shown: ['An'], rest: 0 });
  });
  it('joins them as Vietnamese writes them', () => {
    expect(joinNames([])).toBe('');
    expect(joinNames(['An'])).toBe('An');
    expect(joinNames(['An', 'Bình'])).toBe('An và Bình');
    expect(joinNames(['An', 'Bình', 'Cúc'])).toBe('An, Bình và Cúc');
  });
});
