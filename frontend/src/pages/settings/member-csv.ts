import { IMPORT_MAX_ROWS, isEmail } from '@hbac/contract';

/**
 * Reading a list of new members from a CSV file (Plan AG). The structure is
 * fixed (decided 29/09/2026): exactly two columns, headed "Họ và tên" and
 * "Mail". A file that is not shaped so is refused as a whole, with why; a row
 * that cannot be used is listed with its line number and the rest still go in.
 */

export const CSV_HEADERS = ['Họ và tên', 'Mail'] as const;

/** The rows of the sample file offered for download (written by lib/csv, BOM and quotes included). */
export const CSV_TEMPLATE_ROWS = [[...CSV_HEADERS], ['Nguyễn Văn An', 'an@example.com']];

export interface CsvRow {
  /** Line in the file, 1-based, the header being line 1. */
  line: number;
  fullName: string;
  email: string;
}

export type CsvResult =
  | { ok: false; error: string }
  | { ok: true; rows: CsvRow[]; problems: Array<CsvRow & { reason: string }> };

const norm = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();

/** Splits CSV text into records: quoted fields may hold the separator, "" and line breaks. */
export function splitCsv(text: string, sep: string): Array<{ line: number; cells: string[] }> {
  const out: Array<{ line: number; cells: string[] }> = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  let line = 1;
  let start = 1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else {
        if (c === '\n') line++;
        cell += c;
      }
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === sep) {
      cells.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      cells.push(cell);
      out.push({ line: start, cells });
      cells = [];
      cell = '';
      line++;
      start = line;
    } else cell += c;
  }
  if (cell !== '' || cells.length > 0) {
    cells.push(cell);
    out.push({ line: start, cells });
  }
  return out;
}

export function parseMemberCsv(raw: string, existingEmails: ReadonlySet<string> = new Set()): CsvResult {
  const text = raw.replace(/^\uFEFF/, '');
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  // Excel in a Vietnamese locale may save with semicolons.
  const sep = firstLine.includes(';') && !firstLine.includes(',') ? ';' : ',';
  const records = splitCsv(text, sep).filter((r) => r.cells.some((c) => c.trim() !== ''));
  const header = records.shift();
  const wanted = `File cần đúng 2 cột, dòng đầu là tiêu đề: "${CSV_HEADERS[0]}", "${CSV_HEADERS[1]}".`;
  if (!header) return { ok: false, error: `File trống. ${wanted}` };
  const cols = header.cells.map((c) => c.trim()).filter((c, i, all) => c !== '' || i < all.length - 1);
  if (cols.length !== 2 || norm(cols[0]!) !== norm(CSV_HEADERS[0]) || norm(cols[1]!) !== norm(CSV_HEADERS[1])) {
    return { ok: false, error: `${wanted} Dòng đầu của file đang là: "${header.cells.join(sep)}".` };
  }
  if (records.length === 0) return { ok: false, error: 'File chỉ có dòng tiêu đề, chưa có thành viên nào.' };
  if (records.length > IMPORT_MAX_ROWS) return { ok: false, error: `Tối đa ${IMPORT_MAX_ROWS} người mỗi lần; file có ${records.length}.` };

  const rows: CsvRow[] = [];
  const problems: Array<CsvRow & { reason: string }> = [];
  const seen = new Set<string>();
  for (const r of records) {
    const extra = r.cells.slice(2).some((c) => c.trim() !== '');
    const fullName = (r.cells[0] ?? '').replace(/\s+/g, ' ').trim();
    const email = (r.cells[1] ?? '').trim().toLowerCase();
    const row = { line: r.line, fullName, email };
    const reason = extra
      ? 'Thừa cột (chỉ được 2 cột)'
      : !fullName
        ? 'Thiếu họ tên'
        : !email
          ? 'Thiếu mail'
          : !isEmail(email)
            ? 'Mail không hợp lệ'
            : seen.has(email)
              ? 'Trùng mail trong file'
              : existingEmails.has(email)
                ? 'Mail đã có thành viên dùng'
                : null;
    if (reason) problems.push({ ...row, reason });
    else {
      seen.add(email);
      rows.push(row);
    }
  }
  return { ok: true, rows, problems };
}
