import { blankCounts, cleanRecipients, detectEmailColumn, emailTypo, fillTemplate, isEmailAddress, parseCampaignSchedule, parseTable, tableFromRows, templateVariables } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { sanitizeCampaign } from '../src/domain/campaigns';

describe('parseTable', () => {
  it('reads a paste from Excel or Google Sheets (tab separated)', () => {
    const t = parseTable('Họ tên\tEmail\tĐội\nNguyễn An\tan@x.vn\tAlpha\nTrần Bình\tbinh@x.vn\tBeta\n');
    expect(t.columns).toEqual(['Họ tên', 'Email', 'Đội']);
    expect(t.rows[1]).toEqual({ 'Họ tên': 'Trần Bình', Email: 'binh@x.vn', 'Đội': 'Beta' });
  });
  it('reads CSV with quoted cells and CRLF', () => {
    const t = parseTable('Tên,Email,Ghi chú\r\n"Lê, Chi",chi@x.vn,"nói ""xin chào"""\r\n');
    expect(t.rows[0]).toEqual({ 'Tên': 'Lê, Chi', Email: 'chi@x.vn', 'Ghi chú': 'nói "xin chào"' });
  });
  it('takes a bare list of addresses as one Email column', () => {
    expect(parseTable('a@x.vn\nb@x.vn,\n')).toEqual({ columns: ['Email'], rows: [{ Email: 'a@x.vn' }, { Email: 'b@x.vn' }] });
  });
  it('names empty and repeated headers so no column is lost', () => {
    expect(parseTable('Email,,Email\na@x.vn,1,2').columns).toEqual(['Email', 'Cột 2', 'Email 2']);
  });
});

describe('detectEmailColumn and cleanRecipients', () => {
  it('finds the email column by name, else by its values', () => {
    expect(detectEmailColumn(parseTable('Tên,E-mail liên hệ\nAn,an@x.vn'))).toBe('E-mail liên hệ');
    expect(detectEmailColumn(parseTable('Tên,Liên hệ\nAn,an@x.vn'))).toBe('Liên hệ');
  });
  it('keeps each address once, lower-cased, and says which rows were dropped', () => {
    const t = parseTable('Tên,Email\nAn,An@X.vn\nAn lần 2,an@x.vn\nBình,\nChi,khong-phai-email');
    const r = cleanRecipients(t, 'Email');
    expect(r.rows).toEqual([{ 'Tên': 'An', Email: 'an@x.vn' }]);
    expect(r.skipped.map((s) => s.row)).toEqual([3, 4, 5]);
    expect(r.skipped[0]!.reason).toMatch(/trùng/);
  });
});

describe('what an address must look like (Plan CA)', () => {
  it.each(['a@gmail..com', 'c@gmail.com.', 'a@x', 'a@x.c', '.a@x.vn', 'a.@x.vn', 'a@.x.vn', 'a b@x.vn', '@x.vn', 'a@'])('refuses %s', (bad) => {
    expect(isEmailAddress(bad)).toBe(false);
  });
  it.each(['a@x.vn', 'a.b+c@sis.hust.edu.vn', 'A@GMAIL.COM', 'a@xn--bcher-kva.example'])('takes %s', (good) => {
    expect(isEmailAddress(good)).toBe(true);
  });
  it('suggests a fix for a usual slip, keeping the address', () => {
    expect(emailTypo('an@gmail.con')).toBe('an@gmail.com');
    expect(emailTypo('an@gmail.com')).toBeNull();
    const r = cleanRecipients(parseTable('Tên,Email\nAn,an@gmail.con'), 'Email');
    expect(r.rows).toHaveLength(1);
    expect(r.typos).toEqual([{ row: 2, email: 'an@gmail.con', suggest: 'an@gmail.com' }]);
  });
});

describe('empty cells (Plan CA)', () => {
  it('are counted per column, only where there are some', () => {
    const t = parseTable('Họ tên,Email,Đội\nAn,a@x.vn,A\n,b@x.vn,B\n  ,c@x.vn,C');
    expect(blankCounts(t.rows, t.columns)).toEqual({ 'Họ tên': 2 });
  });
});

describe('one form of Vietnamese (Plan CA)', () => {
  const nfd = 'Họ tên'.normalize('NFD');
  it('a column written apart still matches the variable', () => {
    const t = parseTable(`${nfd},Email\nAn,a@x.vn`);
    expect(t.columns[0]).toBe('Họ tên');
    expect(fillTemplate('Chào {{Họ tên}}', t.rows[0]!)).toBe('Chào An');
    expect(tableFromRows([[nfd, 'Email'], ['An', 'a@x.vn']]).columns[0]).toBe('Họ tên');
  });
  it('a variable written apart still matches the column', () => {
    expect(fillTemplate(`Chào {{${nfd}}}`, { 'Họ tên': 'An' })).toBe('Chào An');
    expect(templateVariables(`{{${nfd}}} {{Họ tên}}`)).toEqual(['Họ tên']);
  });
});

describe('a campaign\'s time (Plan CA)', () => {
  const NOW = '2026-11-06 10:00:00';
  it('takes the screen\'s value as Vietnam wall clock', () => {
    expect(parseCampaignSchedule('2026-11-07T14:05', NOW)).toEqual({ at: '2026-11-07 14:05:00' });
  });
  it.each([
    ['', /Chọn/], ['ngày mai', /Chọn/], ['2026-02-30T08:00', /không hợp lệ/], ['2026-11-07T25:00', /không hợp lệ/],
    ['2026-11-06T10:00', /sau bây giờ/], ['2026-11-06T09:59', /sau bây giờ/], ['2027-01-06T10:00', /60 ngày/],
  ])('refuses %s', (input, why) => {
    const out = parseCampaignSchedule(input, NOW);
    expect('problem' in out && out.problem).toMatch(why);
  });
  it('takes the last minute of the 60 days', () => {
    expect(parseCampaignSchedule('2027-01-05T10:00', NOW)).toEqual({ at: '2027-01-05 10:00:00' });
  });
});

describe('variables', () => {
  it('lists and fills {{Cột}}, leaving unknown ones', () => {
    expect(templateVariables('Chào {{Họ tên}}, đội {{ Đội }} {{Họ tên}}')).toEqual(['Họ tên', 'Đội']);
    expect(fillTemplate('Chào {{Họ tên}} ({{Khác}})', { 'Họ tên': 'An' })).toBe('Chào An ({{Khác}})');
  });
});

describe('sanitizeCampaign', () => {
  it('needs a name, keeps the subject on one line', () => {
    expect(() => sanitizeCampaign({ name: ' ' })).toThrow();
    expect(sanitizeCampaign({ name: 'Mời tài trợ', subject: 'Thư\nmời', body: 'x' })).toEqual({
      name: 'Mời tài trợ', subject: 'Thư mời', body: 'x', style: { accent: '', header: '', footer: '' }, format: 'markdown', templateId: null,
    });
    // Plan AY: written in HTML when it says so; anything else is the Markdown of before.
    expect(sanitizeCampaign({ name: 'x', format: 'html' }).format).toBe('html');
    expect(sanitizeCampaign({ name: 'x', format: '<b>' }).format).toBe('markdown');
  });

  it('keeps a frame that is one (Plan AM), and drops what is not', () => {
    const c = sanitizeCampaign({ name: 'x', style: { accent: '#0F766E', header: ' HBAAC\n2026 ', footer: 'Ban tổ chức\nHBAC' } });
    expect(c.style).toEqual({ accent: '#0f766e', header: 'HBAAC 2026', footer: 'Ban tổ chức\nHBAC' });
    expect(sanitizeCampaign({ name: 'x', style: { accent: 'red;background:url(x)', header: 'x'.repeat(200) } }).style).toEqual({ accent: '', header: 'x'.repeat(80), footer: '' });
  });
});

describe('the mail frame (Plan AM)', async () => {
  const { campaignLayout } = await import('../src/mail/render-markdown');
  it('puts the accent on the bar, the own line above the footer, everything escaped', () => {
    const html = campaignLayout('<p>thân</p>', 'HBAC', 'a@b.vn', { accent: '#0f766e', header: 'HBAAC <2026>', footer: 'Ban tổ chức\n<b>x</b>' });
    expect(html).toContain('background-color:#0f766e');
    expect(html).toContain('HBAAC &lt;2026&gt;');
    expect(html).toContain('Ban tổ chức<br>&lt;b&gt;x&lt;/b&gt;');
    expect(html).toContain('Bạn nhận mail này từ HBAC');
  });
  it('defaults to the club\'s name on sky blue', () => {
    const html = campaignLayout('<p>x</p>', 'HBAC', '');
    expect(html).toContain('background-color:#0ea5e9');
    expect(html).toMatch(/>HBAC<\/div>/);
  });
});

describe('buttons in a mail (Plan AM)', async () => {
  const { compileMailBody, campaignLayout } = await import('../src/mail/render-markdown');
  it('draws a link titled "nút" as a button in the accent colour, others as links', () => {
    const body = compileMailBody('[Đăng ký ngay](https://hbac.io.vn/join "nút")\n\n[Xem thêm](https://hbac.io.vn)', '').html;
    const html = campaignLayout(body, 'HBAC', '', { accent: '#be123c', header: '', footer: '' });
    expect(html).toMatch(/<a href="https:\/\/hbac\.io\.vn\/join"[^>]*style="display:inline-block;background-color:#be123c;/);
    expect(html).not.toContain('title="nút"');
    expect(html).toMatch(/<a href="https:\/\/hbac\.io\.vn"[^>]*style="color:#0284c7;text-decoration:underline"/);
  });
  it('never makes a button of an unsafe address', () => {
    const body = compileMailBody('[x](javascript:alert(1) "nút")', '').html;
    expect(body).not.toContain('javascript:');
  });
});
