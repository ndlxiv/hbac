import { describe, expect, it } from 'vitest';
import { newsPagePath, pageItems, parsePageParam } from './pagination';

describe('parsePageParam', () => {
  it('reads plain positive integers', () => {
    expect(parsePageParam(undefined)).toBe(1);
    expect(parsePageParam('1')).toBe(1);
    expect(parsePageParam('12')).toBe(12);
  });

  it('refuses anything else', () => {
    for (const raw of ['0', '-1', '01', '1.5', 'abc', '', '999999']) expect(parsePageParam(raw)).toBeNull();
  });
});

describe('newsPagePath', () => {
  it('uses /news for page 1 so there is one URL per page', () => {
    expect(newsPagePath(1)).toBe('/news');
    expect(newsPagePath(3)).toBe('/news/pages/3');
  });

  it('keeps the category filter', () => {
    expect(newsPagePath(1, 'events')).toBe('/news?category=events');
    expect(newsPagePath(2, 'events')).toBe('/news/pages/2?category=events');
  });
});

describe('pageItems', () => {
  it('lists every page when there are few', () => {
    expect(pageItems(1, 1)).toEqual([1]);
    expect(pageItems(2, 4)).toEqual([1, 2, 3, 4]);
  });

  it('collapses long runs into gaps around the current page', () => {
    expect(pageItems(1, 10)).toEqual([1, 2, 'gap', 10]);
    expect(pageItems(5, 10)).toEqual([1, 'gap', 4, 5, 6, 'gap', 10]);
    expect(pageItems(10, 10)).toEqual([1, 'gap', 9, 10]);
  });

  it('shows a single skipped page instead of a gap', () => {
    expect(pageItems(4, 10)).toEqual([1, 2, 3, 4, 5, 'gap', 10]);
  });

  it('can show only the current page between the ends (narrow screens)', () => {
    expect(pageItems(5, 10, 0)).toEqual([1, 'gap', 5, 'gap', 10]);
  });

  it('clamps an out-of-range current page', () => {
    expect(pageItems(99, 3)).toEqual([1, 2, 3]);
  });
});
