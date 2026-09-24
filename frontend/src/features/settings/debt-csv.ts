import type { UnpaidDebtSummaryRow } from '@hbac/contract';

/**
 * Neutralise CSV formula injection.
 *
 * A cell starting with = + - @ (or a tab/CR/LF) is executed as a formula by
 * Excel and Google Sheets. Member names come from a spreadsheet other people
 * can edit, so prefixing with an apostrophe is what stops a crafted name from
 * running when an admin opens the export.
 */
export function escapeCsvCell(v: unknown): string {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r\n]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

/** Builds the CSV body, including the TONG CONG total row. Pure, so it is testable. */
export function buildDebtCsv(rows: UnpaidDebtSummaryRow[]): string {
  const total = rows.reduce((s, r) => s + (Number(r.totalDebt) || 0), 0);
  const lines = [
    ['Ma thanh vien', 'Ho ten', 'Tong no (VND)'].map(escapeCsvCell).join(','),
    ...rows.map((r) => [r.memberId, r.fullName, Number(r.totalDebt) || 0].map(escapeCsvCell).join(',')),
    ['', 'TONG CONG', total].map(escapeCsvCell).join(','),
  ];
  return lines.join('\r\n');
}

export function debtCsvFilename(now = new Date()): string {
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  return `bao-cao-no-${stamp}.csv`;
}

/** Triggers the browser download. The BOM makes Excel read the Vietnamese as UTF-8. */
export function downloadDebtCsv(rows: UnpaidDebtSummaryRow[]): void {
  const blob = new Blob(['﻿' + buildDebtCsv(rows)], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = debtCsvFilename();
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(a.href);
}
