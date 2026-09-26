/**
 * CSV export for any table the admin downloads (debts, attendance).
 *
 * Every cell is quoted, and a cell starting with = + - @ (or a tab/CR/LF) gets
 * an apostrophe: Excel and Google Sheets run such cells as formulas, and names
 * come from people, so a crafted one must not execute when the file opens.
 */
export function escapeCsvCell(v: unknown): string {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r\n]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

export function toCsv(rows: unknown[][]): string {
  return rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
}

/** Triggers the browser download. The BOM makes Excel read Vietnamese as UTF-8. */
export function downloadCsv(filename: string, rows: unknown[][]): void {
  const blob = new Blob(['\ufeff' + toCsv(rows)], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(a.href);
}

/** 20260927, for file names. */
export function dateStamp(now = new Date()): string {
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
}
