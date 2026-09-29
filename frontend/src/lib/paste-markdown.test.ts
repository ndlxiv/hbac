import { describe, expect, it } from 'vitest';
import { hasFormatting, htmlToMarkdown } from './paste-markdown';

// What Google Docs puts on the clipboard, trimmed.
const DOCS = `<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1"><h1 dir="ltr"><span style="font-size:20pt;">Kế hoạch tuyển</span></h1>
<p dir="ltr"><span style="font-weight:400;">Đợt này có </span><span style="font-weight:700;">3 vòng</span><span style="font-weight:400;"> và </span><span style="font-style:italic;">một buổi gặp</span><span style="text-decoration:line-through;">cũ</span>.</p>
<ul><li dir="ltr"><p dir="ltr"><span>Vòng đơn</span></p></li><li dir="ltr"><p dir="ltr"><span>Phỏng vấn</span></p></li></ul>
<p><a href="https://www.google.com/url?q=https://hbac.io.vn/join&amp;sa=D"><span>Đăng ký</span></a> <a href="javascript:alert(1)"><span>xấu</span></a></p>
<p><img src="https://lh7-us.googleusercontent.com/x" alt="ảnh"></p>
<table><tbody><tr><td><p><span>Vòng</span></p></td><td><p><span>Ngày</span></p></td></tr><tr><td><p><span>1</span></p></td><td><p><span>01/10</span></p></td></tr></tbody></table></b>`;

describe('htmlToMarkdown (paste from Google Docs)', () => {
  it('keeps headings, bold, italic, strikethrough, lists, safe links and tables', async () => {
    const md = await htmlToMarkdown(DOCS);
    expect(md).toContain('## Kế hoạch tuyển');
    expect(md).toContain('Đợt này có **3 vòng** và _một buổi gặp_~~cũ~~.');
    expect(md).toContain("- Vòng đơn\n- Phỏng vấn");
    expect(md).toContain('[Đăng ký](https://hbac.io.vn/join)');
    expect(md).not.toContain('javascript');
    expect(md).toContain('xấu');
    expect(md).not.toContain('googleusercontent');
    expect(md).toMatch(/\| Vòng \| Ngày \|/);
    expect(md.startsWith('**')).toBe(false); // the Docs wrapper is not bold
  });
  it('tells formatted pastes from plain text', () => {
    expect(hasFormatting(DOCS)).toBe(true);
    expect(hasFormatting('<meta charset="utf-8">chữ thường')).toBe(false);
  });
});
