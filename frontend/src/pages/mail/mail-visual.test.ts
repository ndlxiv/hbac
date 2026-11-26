import { describe, expect, it } from 'vitest';
import { EDIT_STYLE, alignOf, cleanEditorMarks, imageWidthOf, isImageAddress, isLinkAddress, markdownThumb, serializeMail, withStyle } from './mail-visual';

describe('the quick editor leaves nothing of itself in the mail', () => {
  it('takes out marks, editability, the picked outline and its style block', () => {
    const edited = `<html><head><style data-hbac-edit="">${EDIT_STYLE}</style></head><body>`
      + '<p data-hbac-edit="" contenteditable="true" spellcheck="false">Chào {{Họ tên}}</p>'
      + '<a href="https://hbac.io.vn" data-hbac-picked="" style="color:#fff">Đăng ký</a>'
      + '<td data-hbac-edit contenteditable="true">x</td></body></html>';
    const clean = cleanEditorMarks(edited);
    expect(clean).toBe('<html><head></head><body><p>Chào {{Họ tên}}</p><a href="https://hbac.io.vn" style="color:#fff">Đăng ký</a><td>x</td></body></html>');
  });

  it('leaves the mail\'s own attributes, even ones that look alike', () => {
    const own = '<div data-role="card" contenteditable-note="x" title="contenteditable">Hi</div>';
    expect(cleanEditorMarks(own)).toBe(own);
  });

  it('puts the doctype back when the mail had one', () => {
    expect(serializeMail('html', '<html><body>a</body></html>')).toBe('<!doctype html>\n<html><body>a</body></html>');
    expect(serializeMail(null, '<html><body>a</body></html>')).toBe('<html><body>a</body></html>');
  });
});

describe('what a link or a picture may point to', () => {
  it('links: web, mail, phone, an anchor or a variable; never script', () => {
    for (const ok of ['https://hbac.io.vn', 'http://a.test', 'mailto:a@b.c', 'tel:0900', '#top', '{{Link}}']) expect(isLinkAddress(ok)).toBe(true);
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'hbac.io.vn', '']) expect(isLinkAddress(bad)).toBe(false);
  });
  it('pictures: https or a variable', () => {
    expect(isImageAddress('https://cdn.test/a.png')).toBe(true);
    expect(isImageAddress('{{Ảnh}}')).toBe(true);
    expect(isImageAddress('http://cdn.test/a.png')).toBe(false);
    expect(isImageAddress('data:image/png;base64,x')).toBe(false);
  });
});

describe('a Markdown template on its card (Plan CE C)', () => {
  it('shows the words a reader sees, not the marks', () => {
    const md = '## Chào {{Họ tên}}\n\nCảm ơn **bạn** đã đăng ký [HBAAC](https://hbac.io.vn "nút").\n\n- Mang theo thẻ SV\n:::center\n![](https://x/y.png)';
    expect(markdownThumb(md)).toEqual([
      { heading: true, text: 'Chào [Họ tên]' },
      { heading: false, text: 'Cảm ơn bạn đã đăng ký HBAAC.' },
      { heading: false, text: '• Mang theo thẻ SV' },
    ]);
  });
});

describe('a table in a Markdown template card', () => {
  it('drops the line of dashes and reads each row', () => {
    expect(markdownThumb('| Mục | Thông tin |\n| --- | --- |\n| Tên đội | {{Tên đội}} |')).toEqual([
      { heading: false, text: 'Mục: Thông tin' },
      { heading: false, text: 'Tên đội: [Tên đội]' },
    ]);
  });
});

describe('alignment and picture width are written as inline styles (Plan CG 6)', () => {
  it('sets one property and keeps the others in their order', () => {
    expect(withStyle('color: #fff; text-align: left; padding: 4px', 'text-align', 'center')).toBe('color: #fff; padding: 4px; text-align: center');
    expect(withStyle(null, 'text-align', 'right')).toBe('text-align: right');
    expect(withStyle('TEXT-ALIGN:left;color:red', 'text-align', null)).toBe('color:red');
  });

  it('reads the alignment back from the style or the old align attribute', () => {
    expect(alignOf('padding:0; text-align: Center')).toBe('center');
    expect(alignOf(null, 'right')).toBe('right');
    expect(alignOf('color:red', 'middle')).toBeNull();
  });

  it('knows its own picture widths only', () => {
    expect(imageWidthOf(withStyle(null, 'width', '66%'))).toBe('medium');
    expect(imageWidthOf('width: 50%')).toBeNull();
    expect(imageWidthOf('max-width: 100%; width: 100%')).toBe('full');
  });
});
