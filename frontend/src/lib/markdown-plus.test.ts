import { describe, expect, it } from 'vitest';
import { ALIGN_CLASS, splitAligned } from './aligned-blocks';
import { alignLines, diffRange, insertBlock, insertLink, isLinkTarget, readingStats, setImageCaption } from './markdown-edit';

describe('diffRange', () => {
  it('finds the smallest replacement', () => {
    const apply = (b: string, a: string) => { const r = diffRange(b, a); return b.slice(0, r.start) + r.text + b.slice(r.end); };
    expect(apply('chữ quan trọng', 'chữ **quan trọng**')).toBe('chữ **quan trọng**');
    expect(diffRange('chữ quan trọng', 'chữ **quan trọng**').start).toBe(4);
    const r = diffRange('a\nb\nc', 'a\n:::center\nb\n:::\nc');
    expect('a\nb\nc'.slice(0, r.start) + r.text + 'a\nb\nc'.slice(r.end)).toBe('a\n:::center\nb\n:::\nc');
    expect(diffRange('same', 'same')).toEqual({ start: 4, end: 4, text: '' });
  });
});

describe('alignLines', () => {
  const text = 'đầu\ngiữa\ncuối';
  const at = text.indexOf('giữa');
  it('wraps the touched lines, and the same button again unwraps', () => {
    const on = alignLines(text, at, at + 2, 'center');
    expect(on.text).toBe('đầu\n:::center\ngiữa\n:::\ncuối');
    const off = alignLines(on.text, on.text.indexOf('giữa'), on.text.indexOf('giữa'), 'center');
    expect(off.text).toBe(text);
  });
  it('changes the alignment of the block it is in, and left unwraps', () => {
    const on = alignLines(text, at, at, 'center').text;
    const right = alignLines(on, on.indexOf('giữa'), on.indexOf('giữa'), 'right').text;
    expect(right).toBe('đầu\n:::right\ngiữa\n:::\ncuối');
    expect(alignLines(right, right.indexOf('giữa'), right.indexOf('giữa'), 'left').text).toBe(text);
  });
  it('sizes a picture', () => {
    const img = '![ảnh](/a.webp)';
    expect(alignLines(img, 0, 0, 'center', 'small').text).toBe(':::center small\n![ảnh](/a.webp)\n:::');
    const sized = alignLines(img, 0, 0, 'center', 'small').text;
    expect(alignLines(sized, sized.indexOf('!['), sized.indexOf('!['), 'center', 'full').text).toBe(':::center full\n![ảnh](/a.webp)\n:::');
  });
  it('left on plain text changes nothing', () => {
    expect(alignLines(text, at, at, 'left').text).toBe(text);
  });
});

describe('splitAligned', () => {
  it('splits plain and aligned parts', () => {
    expect(splitAligned('a\n:::center\nb\n:::\nc')).toEqual([
      { align: null, size: null, text: 'a' },
      { align: 'center', size: null, text: 'b' },
      { align: null, size: null, text: 'c' },
    ]);
    expect(splitAligned(':::right small\n![x](/x.webp)\n:::')[0]).toEqual({ align: 'right', size: 'small', text: '![x](/x.webp)' });
  });
  it('leaves unknown, unclosed and fenced blocks as text', () => {
    expect(splitAligned(':::script\nalert(1)\n:::').every((s) => s.align === null)).toBe(true);
    expect(splitAligned(':::center\nkhông đóng').every((s) => s.align === null)).toBe(true);
    expect(splitAligned('```\n:::center\nx\n:::\n```').every((s) => s.align === null)).toBe(true);
    expect(splitAligned(':::center onclick=x\nb\n:::').every((s) => s.align === null)).toBe(true);
  });
  it('maps alignments to fixed classes only', () => {
    expect(Object.keys(ALIGN_CLASS).sort()).toEqual(['center', 'justify', 'left', 'right']);
  });
});

describe('setImageCaption', () => {
  it('sets, replaces and clears the caption of the picture on the line', () => {
    const t = 'x\n![ảnh](/a.webp)\ny';
    const r = setImageCaption(t, 4, 'Buổi họp "đầu năm"')!;
    expect(r.text).toBe('x\n![ảnh](/a.webp "Buổi họp ”đầu năm”")\ny');
    expect(setImageCaption(r.text, 4, '')!.text).toBe(t);
    expect(setImageCaption('không có ảnh', 2, 'x')).toBeNull();
  });
});

describe('insertBlock and links', () => {
  it('puts a table on its own lines and selects the first cell', () => {
    const r = insertBlock('đoạn', 4, 4, '| Cột 1 | Cột 2 |\n| --- | --- |\n|  |  |', 'Cột 1');
    expect(r.text).toBe('đoạn\n\n| Cột 1 | Cột 2 |\n| --- | --- |\n|  |  |\n');
    expect(r.text.slice(r.start, r.end)).toBe('Cột 1');
  });
  it('inserts a link and accepts only web, mail and phone addresses', () => {
    expect(insertLink('xem ', 4, 4, 'trang CLB', 'https://hbac.io.vn').text).toBe('xem [trang CLB](https://hbac.io.vn)');
    expect(isLinkTarget('https://hbac.io.vn')).toBe(true);
    expect(isLinkTarget('mailto:a@b.vn')).toBe(true);
    expect(isLinkTarget('javascript:alert(1)')).toBe(false);
    expect(isLinkTarget('hbac.io.vn')).toBe(false);
  });
});

describe('readingStats', () => {
  it('counts words without Markdown marks, about 200 a minute', () => {
    expect(readingStats('## Tiêu đề\n\n**Một** hai [ba](https://x) ![ảnh](/a.webp)')).toEqual({ words: 5, minutes: 1 });
    expect(readingStats('')).toEqual({ words: 0, minutes: 0 });
    expect(readingStats(Array(1000).fill('chữ').join(' ')).minutes).toBe(5);
  });
});
