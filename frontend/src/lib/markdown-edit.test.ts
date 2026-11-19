import { describe, expect, it } from 'vitest';
import { link, prefixLines, wrap } from './markdown-edit';

describe('wrap', () => {
  it('wraps the selection and keeps it selected', () => {
    const r = wrap('một chữ đậm', 4, 7, '**', 'chữ đậm');
    expect(r.text).toBe('một **chữ** đậm');
    expect(r.text.slice(r.start, r.end)).toBe('chữ');
  });
  it('inserts a selected placeholder when nothing is selected', () => {
    const r = wrap('ab', 1, 1, '_', 'nghiêng');
    expect(r.text).toBe('a_nghiêng_b');
    expect(r.text.slice(r.start, r.end)).toBe('nghiêng');
  });
  it('unwraps what is already wrapped', () => {
    const r = wrap('một **chữ** đậm', 6, 9, '**', '');
    expect(r.text).toBe('một chữ đậm');
    expect(r.text.slice(r.start, r.end)).toBe('chữ');
  });
});

describe('prefixLines', () => {
  it('turns the touched lines into a list, then back', () => {
    const text = 'đầu\nmột\nhai\ncuối';
    const on = prefixLines(text, 5, 9, '- ');
    expect(on.text).toBe('đầu\n- một\n- hai\ncuối');
    const off = prefixLines(on.text, on.start, on.end, '- ');
    expect(off.text).toBe(text);
  });
  it('numbers lines, and replaces another marker instead of stacking', () => {
    expect(prefixLines('- a\n- b', 0, 7, '', true).text).toBe('1. a\n2. b');
    expect(prefixLines('## Mục', 0, 0, '### ').text).toBe('### Mục');
    expect(prefixLines('trích', 2, 2, '> ').text).toBe('> trích');
  });

  it('leaves a bare caret after the marker, so typing on an empty line keeps it', () => {
    const r = prefixLines('', 0, 0, '## ');
    expect(r).toEqual({ text: '## ', start: 3, end: 3 });
    expect(prefixLines('a\nb', 3, 3, '- ')).toEqual({ text: 'a\n- b', start: 5, end: 5 });
  });
});

describe('link', () => {
  it('links the selection and selects the URL to type over', () => {
    const r = link('xem trang này', 4, 13, 'liên kết');
    expect(r.text).toBe('xem [trang này](https://)');
    expect(r.text.slice(r.start, r.end)).toBe('https://');
  });
  it('uses the label when nothing is selected', () => {
    expect(link('', 0, 0, 'liên kết').text).toBe('[liên kết](https://)');
  });
});
