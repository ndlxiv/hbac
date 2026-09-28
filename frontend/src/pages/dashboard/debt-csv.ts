import type { UnpaidDebtSummaryRow } from '@hbac/contract';
import { dateStamp, downloadCsv, escapeCsvCell, toCsv } from '../../lib/csv';

// Re-exported: the export's tests pin the escaping here too.
export { escapeCsvCell };

/** The table, with the TONG CONG total row. */
function debtTable(rows: UnpaidDebtSummaryRow[]): unknown[][] {
  const total = rows.reduce((s, r) => s + (Number(r.totalDebt) || 0), 0);
  return [
    ['Ma thanh vien', 'Ho ten', 'Tong no (VND)'],
    ...rows.map((r) => [r.memberId, r.fullName, Number(r.totalDebt) || 0]),
    ['', 'TONG CONG', total],
  ];
}

/** The CSV body. Pure, so it is testable. */
export function buildDebtCsv(rows: UnpaidDebtSummaryRow[]): string {
  return toCsv(debtTable(rows));
}

export function debtCsvFilename(now = new Date()): string {
  return `bao-cao-no-${dateStamp(now)}.csv`;
}

export function downloadDebtCsv(rows: UnpaidDebtSummaryRow[]): void {
  downloadCsv(debtCsvFilename(), debtTable(rows));
}
