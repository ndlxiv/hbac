import { describe, expect, it } from 'vitest';
import { buildDebtCsv, escapeCsvCell } from './debt-csv';

describe('escapeCsvCell', () => {
  it('quotes plain values', () => {
    expect(escapeCsvCell('Nguyễn Văn An')).toBe('"Nguyễn Văn An"');
  });

  it('doubles embedded quotes', () => {
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
  });

  it.each(['=1+1', '+1', '-1', '@SUM(A1)', '\tx'])(
    'defuses the formula-injection prefix in %j',
    (input) => {
      expect(escapeCsvCell(input)).toBe(`"'${input}"`);
    },
  );

  it('renders null and undefined as empty', () => {
    expect(escapeCsvCell(null)).toBe('""');
    expect(escapeCsvCell(undefined)).toBe('""');
  });
});

describe('buildDebtCsv', () => {
  it('appends a total row that sums every debt', () => {
    const csv = buildDebtCsv([
      { memberId: '1', fullName: 'An', totalDebt: 200000 },
      { memberId: '2', fullName: 'Bình', totalDebt: 150000 },
    ]);
    const lines = csv.split('\r\n');
    expect(lines).toHaveLength(4); // header + 2 rows + total
    expect(lines[3]).toBe('"","TONG CONG","350000"');
  });

  it('still emits a header and a zero total for an empty report', () => {
    const lines = buildDebtCsv([]).split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe('"","TONG CONG","0"');
  });
});
