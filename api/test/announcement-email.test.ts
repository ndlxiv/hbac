import { describe, expect, it } from 'vitest';
import { templates } from '../src/mail/templates';

describe('announcement email', () => {
  const v = { fullName: 'Lê Minh <b>Cường</b>', title: 'Họp <script>x</script>', body: 'Dòng 1\nDòng 2 <a href="javascript:1">', appUrl: 'https://hbac.io.vn/' };

  it('escapes everything a member typed: the body is text, never HTML', () => {
    const { html } = templates.announcement(v, 'HBAC');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b>Cường</b>');
    expect(html).not.toContain('href="javascript');
    expect(html).toContain('&lt;script&gt;');
  });

  it('keeps line breaks and links to the inbox on the configured address', () => {
    const { html, subject } = templates.announcement(v, 'HBAC');
    expect(html).toContain('Dòng 1<br>Dòng 2');
    expect(html).toContain('href="https://hbac.io.vn/notifications"');
    expect(subject).toBe('[HBAC] Họp <script>x</script>');
  });
});
