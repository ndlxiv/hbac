import { describe, expect, it } from 'vitest';
import { toCsv } from '../../lib/csv';
import { CSV_TEMPLATE_ROWS, parseMemberCsv, splitCsv } from './member-csv';

describe('splitCsv', () => {
  it('keeps separators, quotes and line breaks inside quoted fields', () => {
    expect(splitCsv('a,"b, c"\n"say ""hi""",d\r\ne,f', ',').map((r) => r.cells)).toEqual([['a', 'b, c'], ['say "hi"', 'd'], ['e', 'f']]);
  });
  it('numbers records by the line they start on', () => {
    expect(splitCsv('h1,h2\n"multi\nline",x\ny,z', ',').map((r) => r.line)).toEqual([1, 2, 4]);
  });
});

describe('parseMemberCsv', () => {
  it('reads the sample file it offers, BOM and quotes and all', () => {
    const r = parseMemberCsv('\ufeff' + toCsv(CSV_TEMPLATE_ROWS));
    expect(r).toEqual({ ok: true, rows: [{ line: 2, fullName: 'Nguyễn Văn An', email: 'an@example.com' }], problems: [] });
  });

  it('accepts semicolons and headers in another case or spacing', () => {
    const r = parseMemberCsv('HỌ VÀ TÊN ; mail\nLê  Minh Cường;Cuong@X.vn\n');
    expect(r.ok && r.rows).toEqual([{ line: 2, fullName: 'Lê Minh Cường', email: 'cuong@x.vn' }]);
  });

  it('refuses a file whose header is not exactly the two columns', () => {
    for (const bad of ['Tên,Email\na,b@x.vn', 'Họ và tên\nAn', 'Họ và tên,Mail,Gen\nAn,a@x.vn,5', 'An,a@x.vn\nBình,b@x.vn', '']) {
      const r = parseMemberCsv(bad);
      expect(r.ok, bad).toBe(false);
    }
    const r = parseMemberCsv('Tên,Email\na,b@x.vn');
    expect(!r.ok && r.error).toContain('"Họ và tên", "Mail"');
  });

  it('lists rows it cannot use, with their line and why, and keeps the rest', () => {
    const csv = ['Họ và tên,Mail', 'An,an@x.vn', ',b@x.vn', 'Cường,', 'Dung,not-mail', 'Em,an@x.vn', 'Giang,g@x.vn,extra', '', 'Hà,ha@x.vn', 'Khoa,khoa@x.vn'].join('\n');
    const r = parseMemberCsv(csv, new Set(['khoa@x.vn']));
    if (!r.ok) throw new Error(r.error);
    expect(r.rows.map((x) => x.line)).toEqual([2, 9]);
    expect(r.problems.map((p) => [p.line, p.reason])).toEqual([
      [3, 'Thiếu họ tên'],
      [4, 'Thiếu mail'],
      [5, 'Mail không hợp lệ'],
      [6, 'Trùng mail trong file'],
      [7, 'Thừa cột (chỉ được 2 cột)'],
      [10, 'Mail đã có thành viên dùng'],
    ]);
  });

  it('refuses a file with only the header, or more than 300 people', () => {
    expect(parseMemberCsv('Họ và tên,Mail\n').ok).toBe(false);
    const big = ['Họ và tên,Mail', ...Array.from({ length: 301 }, (_, i) => `N${i},n${i}@x.vn`)].join('\n');
    const r = parseMemberCsv(big);
    expect(!r.ok && r.error).toContain('Tối đa 300');
  });
});
