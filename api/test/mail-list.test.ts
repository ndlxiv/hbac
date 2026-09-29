import { cleanRecipients, detectEmailColumn, fillTemplate, parseTable, templateVariables } from '@hbac/contract';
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

describe('variables', () => {
  it('lists and fills {{Cột}}, leaving unknown ones', () => {
    expect(templateVariables('Chào {{Họ tên}}, đội {{ Đội }} {{Họ tên}}')).toEqual(['Họ tên', 'Đội']);
    expect(fillTemplate('Chào {{Họ tên}} ({{Khác}})', { 'Họ tên': 'An' })).toBe('Chào An ({{Khác}})');
  });
});

describe('sanitizeCampaign', () => {
  it('needs a name, keeps the subject on one line', () => {
    expect(() => sanitizeCampaign({ name: ' ' })).toThrow();
    expect(sanitizeCampaign({ name: 'Mời tài trợ', subject: 'Thư\nmời', body: 'x' })).toEqual({ name: 'Mời tài trợ', subject: 'Thư mời', body: 'x' });
  });
});
