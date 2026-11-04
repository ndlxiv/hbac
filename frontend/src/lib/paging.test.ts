import { describe, expect, it } from 'vitest';
import { PAGE_SIZES, defaultPageSize, isPhoneWidth, offersPageSize, pageWindow, parsePage, parseSize, pagingKeys, rowsPerPage, writePaging } from './paging';

describe('the bar on a phone and on a computer (Plan BX)', () => {
  it('counts a window as a phone below Tailwind sm', () => {
    expect(isPhoneWidth(360)).toBe(true);
    expect(isPhoneWidth(639)).toBe(true);
    expect(isPhoneWidth(640)).toBe(false);
  });

  it('gives a phone the window number whatever was picked, a computer what was picked', () => {
    expect(rowsPerPage(true, 100, 10)).toBe(10);
    expect(rowsPerPage(true, null, 10)).toBe(10);
    expect(rowsPerPage(false, 50, 20)).toBe(50);
    expect(rowsPerPage(false, null, 20)).toBe(20);
  });

  it('never offers rows per page on a phone', () => {
    expect(offersPageSize({ phone: true, pages: 6, total: 60, byWindow: 10 })).toBe(false);
    expect(offersPageSize({ phone: true, pages: 1, total: 1, byWindow: 10 })).toBe(false);
  });

  it('offers nothing on a computer when the list fits at the usual size', () => {
    expect(offersPageSize({ phone: false, pages: 1, total: 1, byWindow: 20 })).toBe(false);
    expect(offersPageSize({ phone: false, pages: 1, total: 20, byWindow: 20 })).toBe(false);
  });

  it('offers it on a computer with several pages', () => {
    expect(offersPageSize({ phone: false, pages: 2, total: 15, byWindow: 20 })).toBe(true);
  });

  it('keeps it for someone who picked a larger size, so they can go back', () => {
    expect(offersPageSize({ phone: false, pages: 1, total: 30, byWindow: 20 })).toBe(true);
  });
});

describe('rows per page by window size', () => {
  it.each([
    ['a small phone', 360, 800, 10],
    ['a phone', 390, 844, 10],
    ['a tablet', 768, 1024, 10],
    ['a short laptop screen', 1366, 657, 10],
    ['a laptop at 1280x720', 1280, 720, 10],
    ['a computer at 1280x800', 1280, 800, 20],
    ['a full HD screen', 1920, 1080, 20],
    ['a wide screen that is not tall', 2560, 1080, 20],
    ['a large display', 2560, 1440, 50],
  ])('%s (%ix%i) holds %i', (_name, w, h, rows) => {
    expect(defaultPageSize(w, h)).toBe(rows);
  });

  it('only ever gives a number the select offers', () => {
    for (const w of [320, 640, 1023, 1024, 1800, 2560, 5000]) {
      for (const h of [400, 799, 800, 1299, 1300, 3000]) {
        expect(PAGE_SIZES).toContain(defaultPageSize(w, h));
      }
    }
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
    expect(parseSize('50')).toBe(50);
    // "auto" was a choice until Plan BL: an old address or a size saved in the browser falls back to the default.
    for (const raw of [null, '', '7', '1000', 'all', 'auto']) expect(parseSize(raw)).toBeNull();
  });

  it('keeps each list its own keys and a clean first page', () => {
    expect(pagingKeys()).toEqual({ page: 'page', size: 'size' });
    expect(pagingKeys('pay')).toEqual({ page: 'payPage', size: 'paySize' });
    expect(writePaging('?tab=payments', 'pay', 3, null)).toBe('?tab=payments&payPage=3');
    expect(writePaging('?tab=payments&payPage=3', 'pay', 1, null)).toBe('?tab=payments');
    expect(writePaging('', '', 2, 50)).toBe('?page=2&size=50');
  });
});
