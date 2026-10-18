import { describe, expect, it } from 'vitest';
import { AUTO_MAX, AUTO_MIN, fitRows, pageWindow, parsePage, parseSize, pagingKeys, writePaging } from './paging';

describe('rows per page, automatic', () => {
  it('fits as many rows as the height left holds', () => {
    expect(fitRows(640, 64)).toBe(10);
    expect(fitRows(650, 64)).toBe(10);
    expect(fitRows(1300, 52)).toBe(25);
  });

  it('keeps a useful page on a short window and a bounded one on a tall one', () => {
    expect(fitRows(100, 64)).toBe(AUTO_MIN);
    expect(fitRows(-20, 64)).toBe(AUTO_MIN);
    expect(fitRows(100_000, 40)).toBe(AUTO_MAX);
    expect(fitRows(500, 0)).toBe(AUTO_MIN);
  });
});

describe('the page shown', () => {
  it('slices the rows of a page', () => {
    expect(pageWindow(117, 2, 20)).toEqual({ page: 2, pages: 6, start: 20, end: 40 });
    expect(pageWindow(117, 6, 20)).toEqual({ page: 6, pages: 6, start: 100, end: 117 });
  });

  it('shows the last page for one past the end, and one page for nothing', () => {
    expect(pageWindow(30, 9, 10)).toEqual({ page: 3, pages: 3, start: 20, end: 30 });
    expect(pageWindow(0, 1, 10)).toEqual({ page: 1, pages: 1, start: 0, end: 0 });
  });
});

describe('the address', () => {
  it('reads a page and a size, and refuses anything else', () => {
    expect(parsePage('3')).toBe(3);
    for (const raw of [null, '', '0', '-1', '1.5', 'x']) expect(parsePage(raw)).toBe(1);
    expect(parseSize('auto')).toBe('auto');
    expect(parseSize('50')).toBe(50);
    for (const raw of [null, '', '7', '1000', 'all']) expect(parseSize(raw)).toBeNull();
  });

  it('keeps each list its own keys and a clean first page', () => {
    expect(pagingKeys()).toEqual({ page: 'page', size: 'size' });
    expect(pagingKeys('pay')).toEqual({ page: 'payPage', size: 'paySize' });
    expect(writePaging('?tab=payments', 'pay', 3, null)).toBe('?tab=payments&payPage=3');
    expect(writePaging('?tab=payments&payPage=3', 'pay', 1, null)).toBe('?tab=payments');
    expect(writePaging('', '', 2, 50)).toBe('?page=2&size=50');
  });
});
