import { describe, expect, it } from 'vitest';
import { campaignLayout, renderMailBody } from '../src/mail/render-markdown';

const BASE = 'https://hbac.io.vn';

describe('renderMailBody', () => {
  it('fills variables with escaped values, and leaves unknown ones visible', () => {
    const html = renderMailBody('Chào **{{Họ tên}}**, đội {{Tên đội}}', { 'Họ tên': '<b>An</b> & Bình' }, BASE);
    expect(html).toContain('<strong>');
    expect(html).toContain('&lt;b&gt;An&lt;/b&gt; &amp; Bình');
    expect(html).toContain('{{Tên đội}}');
  });
  it('drops raw HTML, as the site does', () => {
    const html = renderMailBody('Trước <script>alert(1)</script> <img src=x onerror=alert(1)> sau', {}, BASE);
    expect(html).not.toMatch(/<script|onerror/);
  });
  it('keeps only http(s), mailto and tel links, even when a value supplies the address', () => {
    expect(renderMailBody('[web](https://hbac.io.vn) [thư](mailto:a@b.vn)', {}, BASE)).toMatch(/href="https:\/\/hbac\.io\.vn".*href="mailto:a@b\.vn"/s);
    expect(renderMailBody('[xấu](javascript:alert(1))', {}, BASE)).not.toContain('javascript');
    const viaValue = renderMailBody('[Mở]({{Link}})', { Link: 'javascript:alert(1)' }, BASE);
    expect(viaValue).not.toMatch(/href="javascript/);
    expect(renderMailBody('[Mở]({{Link}})', { Link: 'https://forms.gle/x' }, BASE)).toContain('href="https://forms.gle/x"');
  });
  it('writes styles on elements, aligns blocks and sizes pictures, with the site address for uploads', () => {
    const html = renderMailBody(':::center small\n![ảnh](/api/public/media/img/a.webp)\n:::\n\n| A | B |\n| - | - |\n| 1 | 2 |', {}, BASE);
    expect(html).toContain('<div style="text-align:center">');
    expect(html).toContain('src="https://hbac.io.vn/api/public/media/img/a.webp"');
    expect(html).toMatch(/<img[^>]*style="[^"]*width:40%/);
    expect(html).toMatch(/<table style="border-collapse:collapse/);
  });
});

describe('campaignLayout', () => {
  it('names the club and says why the mail came', () => {
    const html = campaignLayout('<p>x</p>', 'HBAC', 'hbac@gmail.com');
    expect(html).toContain('Bạn nhận mail này từ HBAC. Liên hệ: hbac@gmail.com.');
  });
});
