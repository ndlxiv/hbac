/**
 * Data for the club's own analysis (Plan U, parts 2 and 3): periods the club declares, and the tables exported for
 * Looker Studio and Power BI. Every time is Vietnam time, as stored (Plan U, part 0). Pure parts, tested.
 */

export type PeriodKind = 'school_year' | 'term' | 'recruitment' | 'exams' | 'event' | 'other';

export const PERIOD_KIND_LABEL: Record<PeriodKind, string> = {
  school_year: 'Năm học',
  term: 'Học kỳ',
  recruitment: 'Đợt tuyển',
  exams: 'Mùa thi',
  event: 'Sự kiện lớn',
  other: 'Loại khác',
};
export const PERIOD_KINDS = Object.keys(PERIOD_KIND_LABEL) as PeriodKind[];

export interface Period {
  id: number;
  name: string;
  kind: PeriodKind;
  /** 'YYYY-MM-DD', Vietnam calendar days, both included. */
  startsOn: string;
  endsOn: string;
}

export type PeriodInput = Omit<Period, 'id'>;

/** A key that reads the exported tables (shown whole once, when made; only its hash is kept). */
export interface ExportKey {
  id: number;
  name: string;
  memberName: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
}

export interface NewExportKey {
  key: ExportKey;
  /** The secret, once: it goes in the addresses below and is never shown again. */
  secret: string;
}

/** The last nightly build, table by table (Plan U, part 3). */
export interface ExportStatus {
  /** ISO instant of the last build, or null before the first. */
  builtAt: string | null;
  tables: Array<{ table: ExportTable; rows: number; bytes: number }>;
}

/** What is exported each night, one CSV each. Never an email, a phone number, an account number or a password. */
export const EXPORT_TABLES = [
  'dim_member', 'dim_team', 'fact_team_membership', 'dim_event', 'fact_attendance',
  'dim_project', 'fact_task', 'fact_task_status', 'fact_money', 'fact_engagement',
  'dim_date', 'dim_period', 'bridge_date_period',
] as const;
export type ExportTable = (typeof EXPORT_TABLES)[number];

export const isExportTable = (v: string): v is ExportTable => (EXPORT_TABLES as readonly string[]).includes(v);

/** The longest a period may run, and a key may live: a school year and a half. */
export const PERIOD_MAX_DAYS = 550;
export const EXPORT_KEY_DAYS = 365;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isDay = (s: string) => DAY.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

/** Why a period cannot be kept, or null. */
export function periodProblem(p: Partial<PeriodInput>): string | null {
  const name = String(p.name ?? '').trim();
  if (!name) return 'Đặt tên cho kỳ.';
  if (name.length > 80) return 'Tên kỳ dài tối đa 80 ký tự.';
  if (!p.kind || !PERIOD_KINDS.includes(p.kind)) return 'Chọn loại kỳ.';
  if (!p.startsOn || !isDay(p.startsOn)) return 'Ngày bắt đầu không đúng (ngày/tháng/năm).';
  if (!p.endsOn || !isDay(p.endsOn)) return 'Ngày kết thúc không đúng (ngày/tháng/năm).';
  if (p.endsOn < p.startsOn) return 'Ngày kết thúc phải từ ngày bắt đầu trở đi.';
  if (daysBetween(p.startsOn, p.endsOn) > PERIOD_MAX_DAYS) return `Một kỳ dài tối đa ${PERIOD_MAX_DAYS} ngày.`;
  return null;
}

/** Whole days from one calendar day to another. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** Every day from one to another, both included. */
export function dayRange(from: string, to: string): string[] {
  const out: string[] = [];
  const end = Date.parse(`${to}T00:00:00Z`);
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= end; t += 86_400_000) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

/** One row of the calendar table: the day, its weekday (Monday 1), ISO week, month, quarter and year. */
export function dimDateRow(day: string): { date: string; year: number; quarter: number; month: number; iso_week: number; weekday: number; weekday_name: string } {
  const d = new Date(`${day}T00:00:00Z`);
  const weekday = ((d.getUTCDay() + 6) % 7) + 1;
  // ISO week: the Thursday of this week decides the year.
  const thursday = new Date(d);
  thursday.setUTCDate(d.getUTCDate() + 4 - weekday);
  const yearStart = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  const isoWeek = Math.ceil(((thursday.getTime() - yearStart) / 86_400_000 + 1) / 7);
  const names = ['Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy', 'Chủ nhật'];
  return {
    date: day,
    year: d.getUTCFullYear(),
    quarter: Math.floor(d.getUTCMonth() / 3) + 1,
    month: d.getUTCMonth() + 1,
    iso_week: isoWeek,
    weekday,
    weekday_name: names[weekday - 1]!,
  };
}

/** Which day is in which period (periods overlap; a day in none has no row). */
export function bridgeRows(periods: readonly Pick<Period, 'id' | 'startsOn' | 'endsOn'>[]): Array<{ date: string; period_id: number }> {
  return periods.flatMap((p) => dayRange(p.startsOn, p.endsOn).map((date) => ({ date, period_id: p.id })));
}

/**
 * Rows as CSV for Power BI and Google Sheets: a header, then one line per row, quoted where needed. A cell starting with
 * = + - @ or a tab is defused with a leading apostrophe, so a name cannot run as a formula in a spreadsheet.
 */
export function toCsv(rows: ReadonlyArray<Record<string, unknown>>, columns?: readonly string[]): string {
  const cols = columns ?? (rows[0] ? Object.keys(rows[0]) : []);
  const cell = (v: unknown): string => {
    if (v === null || v === undefined) return '';
    let s = typeof v === 'number' ? String(v) : String(v);
    if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n') + '\r\n';
}
