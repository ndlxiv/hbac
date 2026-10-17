import { starterMailHtml } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { checkMailHtml, compileHtmlBody, fillHtmlMail, htmlToText, noticeLine } from '../src/mail/render-html';

const BASE = 'https://hbac.io.vn';
const NOTICE = noticeLine('HBAC', 'hbac@example.com');
const send = (html: string, fields: Record<string, string> = {}) => fillHtmlMail(compileHtmlBody(html, BASE), fields, NOTICE, BASE);

describe('an HTML mail is made safe (Plan AY)', () => {
  it('takes out what runs code, loads a page or posts a form, and says so', () => {
    const { html, removed } = compileHtmlBody(
      `<p onclick="steal()">Hi</p><script>alert(1)</script><iframe src="https://x.test"></iframe>
       <form action="https://x.test"><input name="p"></form><a href="javascript:alert(1)">x</a>
       <object data="x"></object><embed src="x"><base href="https://evil.test/"><svg><script>1</script></svg>`,
      BASE,
    );
    for (const bad of ['onclick', '<script', 'alert(1)', '<iframe', '<form', '<input', 'javascript:', '<object', '<embed', '<base', '<svg']) {
      expect(html.toLowerCase()).not.toContain(bad);
    }
    expect(removed.join(' | ')).toMatch(/thẻ script/);
    expect(removed.join(' | ')).toMatch(/thuộc tính onclick/);
    expect(removed.join(' | ')).toMatch(/thẻ iframe/);
  });

  it('keeps what a designed mail is made of: tables, styles, a style block, pictures, links', () => {
    const designed = `<!doctype html><html><head><meta charset="utf-8"><style>.btn{color:#fff}</style></head>
      <body style="margin:0"><table width="600" cellpadding="0" cellspacing="0" bgcolor="#ffffff" align="center"><tr>
      <td style="padding:24px;font-family:Arial" valign="top"><img src="https://cdn.example.com/a.png" alt="Banner" width="600">
      <a class="btn" href="https://hbac.io.vn/join" style="background:#0ea5e9">Đăng ký</a></td></tr></table></body></html>`;
    const { html, removed } = compileHtmlBody(designed, BASE);
    for (const kept of ['<table', 'cellpadding="0"', 'bgcolor="#ffffff"', 'valign="top"', 'style="padding:24px;font-family:Arial"', '.btn{color:#fff}', 'src="https://cdn.example.com/a.png"', 'href="https://hbac.io.vn/join"', 'class="btn"']) {
      expect(html).toContain(kept);
    }
    expect(removed).toEqual([]);
  });

  it('takes the dangerous out of CSS: imports, expressions, addresses that are not https', () => {
    const { html } = compileHtmlBody(
      `<style>@import url(https://x.test/a.css); .a{width:expression(alert(1))} .b{background:url(http://x.test/i.png)}</style>
       <div style="background-image:url(javascript:alert(1));behavior:url(x.htc)">a</div>`,
      BASE,
    );
    expect(html).not.toMatch(/@import|expression\(|javascript:|behavior|http:\/\/x\.test/i);
  });

  it('drops conditional and plain comments', () => {
    expect(compileHtmlBody('<!--[if mso]><table><![endif]--><p>a</p><!-- note -->', BASE).html).not.toContain('<!--');
  });

  it('makes the club\'s own picture paths whole', () => {
    expect(compileHtmlBody('<img src="/api/public/media/img/abc.webp">', BASE).html).toContain('src="https://hbac.io.vn/api/public/media/img/abc.webp"');
  });
});

describe('filling an HTML mail for one recipient', () => {
  it('fills variables in text and in addresses, escaped, and drops an address a value made unsafe', () => {
    const tpl = '<p>Chào {{Họ tên}}</p><a href="https://hbac.io.vn/{{Mã}}">link</a><a href="{{Trang}}">trang</a>';
    const ok = send(tpl, { 'Họ tên': '<b>An</b> & co', Mã: 'abc', Trang: 'https://a.test' });
    expect(ok).toContain('Chào &lt;b&gt;An&lt;/b&gt; &amp; co');
    expect(ok).toContain('href="https://hbac.io.vn/abc"');
    expect(ok).toContain('href="https://a.test"');
    const bad = send(tpl, { 'Họ tên': 'An', Mã: 'x', Trang: 'javascript:alert(1)' });
    expect(bad).not.toContain('javascript:');
    const quote = send('<a href="{{Trang}}">x</a>', { Trang: 'https://a.test" onclick="x' });
    // The quote is escaped: onclick stays words inside the address, never an attribute of its own.
    expect(quote).toContain('href="https://a.test&#x22; onclick=&#x22;x"'.replace(/&#x22;/g, '&quot;'));
    expect(quote).not.toMatch(/"\sonclick="/);
  });

  it('only lets pictures come from https or the club itself', () => {
    expect(send('<img src="http://cdn.test/a.png">')).toContain('src=""');
    expect(send('<img src="https://cdn.test/a.png">')).toContain('src="https://cdn.test/a.png"');
  });

  it('always ends with the line saying why the reader gets it, inside the body', () => {
    const doc = send('<html><body><p>Hi</p></body></html>');
    expect(doc).toMatch(/Bạn nhận mail này từ HBAC\. Liên hệ: hbac@example\.com\.<\/div><\/body>/);
    expect(send('<p>Hi</p>')).toContain('Bạn nhận mail này từ HBAC');
  });

  it('leaves a variable with no value as written, escaped', () => {
    expect(send('<p>{{Không có}}</p>')).toContain('{{Không có}}');
  });
});

describe('the plain-text part and the editor check', () => {
  it('reads as text: words, links written out, a line per paragraph and row', () => {
    const text = htmlToText('<head><style>p{}</style></head><h1>Tiêu đề</h1><p>Xin chào <b>An</b>,</p><p>Xem <a href="https://hbac.io.vn/a?b=1&amp;c=2">tại đây</a></p><ul><li>Một</li><li>Hai</li></ul>');
    expect(text).toBe('Tiêu đề\nXin chào An,\nXem tại đây (https://hbac.io.vn/a?b=1&c=2)\n- Một\n- Hai');
  });

  it('measures the mail and shows variables as written', () => {
    const c = checkMailHtml('<p>Chào {{Họ tên}}</p><script>x</script>', BASE, NOTICE);
    expect(c.html).toContain('Chào {{Họ tên}}');
    expect(c.removed.some((r) => r.startsWith('thẻ script'))).toBe(true);
    expect(c.bytes).toBe(new TextEncoder().encode(c.html).length);
  });

  it("the club's starting mail passes untouched, its variable filled", () => {
    const start = starterMailHtml('HBAC');
    expect(compileHtmlBody(start, BASE).removed).toEqual([]);
    expect(send(start, { 'Họ tên': 'An' })).toContain('Xin chào An,');
  });
});

describe('a campaign sent in HTML goes through the same door as Markdown (compileCampaign)', () => {
  const ctx = { club: 'HBAC', base: BASE, contact: 'hbac@example.com' };

  it('sends the HTML as written, filled, with a text part and no frame of ours', async () => {
    const { compileCampaign } = await import('../src/domain/campaigns');
    const mail = compileCampaign({ subject: 'Mời {{Họ tên}}', body: '<html><body><h1>Chào {{Họ tên}}</h1><script>x</script></body></html>', format: 'html' }, ctx)({ 'Họ tên': 'An' });
    expect(mail.subject).toBe('Mời An');
    expect(mail.html).toContain('<h1>Chào An</h1>');
    expect(mail.html).not.toContain('<script');
    expect(mail.html).not.toContain('border-radius:12px;overflow:hidden');
    expect(mail.text).toMatch(/^Chào An\nBạn nhận mail này từ HBAC/);
  });

  it('keeps a Markdown campaign in its frame, its own colour included', async () => {
    const { compileCampaign } = await import('../src/domain/campaigns');
    const mail = compileCampaign({ subject: 's', body: '**Chào**', style: JSON.stringify({ accent: '#0f766e' }) }, ctx)({});
    expect(mail.html).toContain('background-color:#0f766e');
    expect(mail.html).toContain('<strong>Chào</strong>');
    expect(mail.html).toContain('Bạn nhận mail này từ HBAC');
  });
});

describe('mail is saved in HTML only (Plan AZ)', () => {
  it('writes a Markdown mail out in HTML, in its frame, its variables kept as written', async () => {
    const { markdownMailAsHtml } = await import('../src/mail/render-html');
    const html = markdownMailAsHtml('**Chào {{Họ tên}}**\n\n[Đăng ký](https://hbac.io.vn/join "nút")', { accent: '#0f766e', header: '', footer: '' }, 'HBAC', 'hbac@example.com', BASE);
    expect(html).toMatch(/^<!doctype html>/);
    expect(html).toContain('<strong>Chào {{Họ tên}}</strong>');
    expect(html).toContain('background-color:#0f766e');
    expect(html).not.toContain('Bạn nhận mail này từ');
    // What it became sends cleanly: nothing to take out, the variable filled.
    expect(compileHtmlBody(html, BASE).removed).toEqual([]);
    expect(send(html, { 'Họ tên': 'An' })).toContain('<strong>Chào An</strong>');
  });

  it('leaves an HTML mail exactly as typed', async () => {
    const { htmlOnly } = await import('../src/domain/campaigns');
    const c = { name: 'x', subject: 's', body: '<p>Đúng như gõ</p>', format: 'html' as const };
    expect(await htmlOnly({} as never, c)).toBe(c);
  });
});

describe('a campaign remembers its template (Plan AZ)', () => {
  it('keeps a positive template id, drops anything else', async () => {
    const { sanitizeCampaign } = await import('../src/domain/campaigns');
    expect(sanitizeCampaign({ name: 'x', templateId: 3 }).templateId).toBe(3);
    expect(sanitizeCampaign({ name: 'x', templateId: '3' }).templateId).toBe(3);
    for (const bad of [undefined, null, 0, -1, 1.5, 'abc']) expect(sanitizeCampaign({ name: 'x', templateId: bad }).templateId).toBeNull();
  });
});
