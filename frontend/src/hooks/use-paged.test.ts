import { describe, expect, it } from 'vitest';
import { pageWindow } from '../lib/paging';
import { isPartialLast } from './use-paged';

// A page is held at the tallest height seen so the bar under it stands still, except the last page
// when it is not full: held at a full page's height it left a blank under its few rows (Duyệt, page 2).
describe('which page is left at its own height', () => {
  it('is the last page when it holds fewer rows than a page', () => {
    expect(isPartialLast(pageWindow(23, 2, 20), 20)).toBe(true);
    expect(isPartialLast(pageWindow(21, 2, 20), 20)).toBe(true);
    expect(isPartialLast(pageWindow(45, 3, 20), 20)).toBe(true);
  });

  it('is not a page before the last one', () => {
    expect(isPartialLast(pageWindow(45, 1, 20), 20)).toBe(false);
    expect(isPartialLast(pageWindow(45, 2, 20), 20)).toBe(false);
  });

  it('is not a last page that is exactly full', () => {
    expect(isPartialLast(pageWindow(40, 2, 20), 20)).toBe(false);
  });

  it('is a page asked for past the end, which shows the last one', () => {
    expect(isPartialLast(pageWindow(23, 9, 20), 20)).toBe(true);
  });

  it('is a single short page too, which has nothing to hold anyway', () => {
    expect(isPartialLast(pageWindow(5, 1, 20), 20)).toBe(true);
  });
});
