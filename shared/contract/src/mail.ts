/**
 * Mail sent by hand to a list, or by a form (Plan AB). Pure parts shared by the
 * screen (preview) and the server (what is really sent).
 */

export type CampaignStatus = 'draft' | 'sending' | 'paused' | 'done';

export interface CampaignSummary {
  id: number;
  name: string;
  subject: string;
  status: CampaignStatus;
  total: number;
  sent: number;
  failed: number;
  /** Still in the queue (sending, or waiting for the next round). */
  pending: number;
  createdAt: string;
  createdByName: string;
}

export interface CampaignDetail extends CampaignSummary {
  body: string;
  columns: string[];
  emailColumn: string;
  /** The column read as each recipient's name in the list, if one looks like it. */
  nameColumn: string;
  pausedReason?: string;
  /** The rolling day's sending budget (MAIL_DAILY_BUDGET), shared by every mail the system sends from the queue. */
  budget: { sent24h: number; budget: number; left: number };
}

export type RecipientStatus = 'held' | 'pending' | 'sent' | 'failed';

/** One row of a campaign's recipient table (Plan AD). */
export interface CampaignRecipient {
  id: number;
  email: string;
  name: string;
  status: RecipientStatus;
  error?: string;
  sentAt?: string;
}

export interface CampaignRecipientsPage {
  items: CampaignRecipient[];
  /** How many match the search and filter. */
  total: number;
  offset: number;
}

/** Search, status filter and page of the recipient table. */
export interface RecipientsQuery {
  q?: string;
  status?: RecipientStatus | '';
  offset?: number;
}

/** Rows per page of the recipient table. */
export const RECIPIENTS_PAGE = 50;

/** The column that most likely holds a person's name ("Họ tên", "Tên", "Name"), or ''. */
export function detectNameColumn(columns: string[], emailColumn = ''): string {
  return columns.find((c) => c !== emailColumn && /(họ\s*(và\s*)?tên|^tên|full\s*name|^name|tên người)/i.test(c.trim())) ?? '';
}

export interface CampaignInput {
  name: string;
  subject: string;
  body: string;
}

export interface RecipientsResult {
  total: number;
  columns: string[];
  emailColumn: string;
  /** Rows dropped: no valid email, or the same email twice. */
  skipped: Array<{ row: number; reason: string }>;
}

export interface MailPreview {
  to: string;
  subject: string;
  html: string;
  /** The recipient shown, their place in the list (1-based), and their neighbours for ‹ ›. */
  recipientId: number | null;
  position: number;
  total: number;
  prevId: number | null;
  nextId: number | null;
}

export const MAX_RECIPIENTS = 1000;

const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
export const isEmailAddress = (s: string): boolean => EMAIL.test(s.trim());

/** Splits one line of CSV or TSV, honouring quotes ("a, b" stays one cell). */
function splitLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"' && cur.trim() === '') { quoted = true; cur = ''; }
    else if (c === sep) { out.push(cur.trim()); cur = ''; }
    else cur += c;
  }
  out.push(cur.trim());
  return out;
}

export interface ParsedTable {
  columns: string[];
  rows: Array<Record<string, string>>;
}

/**
 * A pasted list (copied from Excel or Google Sheets: tab separated) or a CSV,
 * first row the headers. A bare list of addresses, one per line, becomes a
 * single "Email" column.
 */
export function parseTable(text: string): ParsedTable {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n').filter((l) => l.trim() !== '');
  if (lines.length === 0) return { columns: [], rows: [] };
  if (lines.every((l) => isEmailAddress(l.replace(/[,;\t]+$/, '')))) {
    return { columns: ['Email'], rows: lines.map((l) => ({ Email: l.replace(/[,;\t]+$/, '').trim() })) };
  }
  const sep = lines[0]!.includes('\t') ? '\t' : lines[0]!.includes(';') && !lines[0]!.includes(',') ? ';' : ',';
  const seen = new Map<string, number>();
  const columns = splitLine(lines[0]!, sep).map((h, i) => {
    const base = h || `Cột ${i + 1}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base} ${n}`;
  });
  const rows = lines.slice(1).map((l) => {
    const cells = splitLine(l, sep);
    return Object.fromEntries(columns.map((c, i) => [c, cells[i] ?? '']));
  });
  return { columns, rows };
}

/** The column holding addresses: named like "email", else the first whose values are addresses. */
export function detectEmailColumn(table: ParsedTable): string {
  const named = table.columns.find((c) => /e-?mail|thư điện tử/i.test(c));
  if (named) return named;
  return table.columns.find((c) => table.rows.slice(0, 20).some((r) => isEmailAddress(r[c] ?? ''))) ?? '';
}

/** Rows with a valid, not yet seen address in `emailColumn`; the others with why. */
export function cleanRecipients(table: ParsedTable, emailColumn: string): { rows: Array<Record<string, string>>; skipped: Array<{ row: number; reason: string }> } {
  const seen = new Set<string>();
  const rows: Array<Record<string, string>> = [];
  const skipped: Array<{ row: number; reason: string }> = [];
  table.rows.forEach((r, i) => {
    const email = (r[emailColumn] ?? '').trim().toLowerCase();
    // Row numbers as in the sheet: the header is row 1.
    if (!isEmailAddress(email)) skipped.push({ row: i + 2, reason: email ? `email không hợp lệ: ${email}` : 'thiếu email' });
    else if (seen.has(email)) skipped.push({ row: i + 2, reason: `trùng ${email}` });
    else {
      seen.add(email);
      rows.push({ ...r, [emailColumn]: email });
    }
  });
  return { rows, skipped };
}

/** The {{Cột}} names a text uses. */
export function templateVariables(text: string): string[] {
  return [...new Set([...String(text ?? '').matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)].map((m) => m[1]!))];
}

/** Fills {{Cột}} with the row's values; `escape` for HTML. A variable with no column stays visible. */
export function fillTemplate(text: string, fields: Record<string, string>, escape: (v: string) => string = (v) => v): string {
  return String(text ?? '').replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (all, name: string) => (name in fields ? escape(fields[name] ?? '') : all));
}

export type MailPreset = 'event' | 'partner' | 'recruit' | 'hbaac';

/** Starting points for the four uses the club named (29/09/2026). */
export const MAIL_PRESETS: Record<MailPreset, { label: string; subject: string; body: string }> = {
  event: {
    label: 'Sự kiện CLB',
    subject: '[HBAC] Thông tin sự kiện {{Tên sự kiện}}',
    body: 'Chào {{Họ tên}},\n\nCảm ơn bạn đã đăng ký tham gia **{{Tên sự kiện}}**.\n\n- **Thời gian:** {{Thời gian}}\n- **Địa điểm:** {{Địa điểm}}\n\nHẹn gặp bạn tại sự kiện!\n\nThân mến,\nHBAC',
  },
  partner: {
    label: 'Đối tác, nhà tài trợ',
    subject: '[HBAC] Thư mời hợp tác cùng HBAC',
    body: 'Kính gửi {{Người nhận}},\n\nHUST Business Analytics Club (HBAC) trân trọng gửi tới **{{Đơn vị}}** lời mời đồng hành cùng các hoạt động của câu lạc bộ.\n\n## Về HBAC\n\nCâu lạc bộ học thuật về phân tích kinh doanh và dữ liệu tại Đại học Bách khoa Hà Nội.\n\n## Đề xuất hợp tác\n\n{{Nội dung đề xuất}}\n\nRất mong nhận được phản hồi từ quý đơn vị.\n\nTrân trọng,\nHBAC',
  },
  recruit: {
    label: 'Tuyển thành viên',
    subject: '[HBAC] Xác nhận đơn ứng tuyển của {{Họ tên}}',
    body: 'Chào {{Họ tên}},\n\nHBAC đã nhận được đơn ứng tuyển của bạn.\n\n**Vòng tiếp theo:** {{Vòng tiếp theo}}\n\nBan nhân sự sẽ liên hệ với bạn qua email này. Chúc bạn may mắn!\n\nThân mến,\nHBAC',
  },
  hbaac: {
    label: 'Đăng ký HBAAC',
    subject: '[HBAAC] Xác nhận đăng ký đội {{Tên đội}}',
    body: 'Chào {{Họ tên}},\n\nĐội **{{Tên đội}}** đã đăng ký thành công cuộc thi **HBAAC**.\n\n| Mục | Thông tin |\n| --- | --- |\n| Tên đội | {{Tên đội}} |\n| Trưởng nhóm | {{Họ tên}} |\n\nThông tin vòng thi sẽ được gửi tới email này. Chúc đội thi tốt!\n\nBan tổ chức HBAAC',
  },
};

/** Rows read from a Sheet (first row the headers) as a table, like a paste. */
export function tableFromRows(rows: string[][]): ParsedTable {
  const [head = [], ...rest] = rows;
  const seen = new Map<string, number>();
  const columns = head.map((h, i) => {
    const base = String(h ?? '').trim() || `Cột ${i + 1}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base} ${n}`;
  });
  return {
    columns,
    rows: rest.filter((r) => r.some((c) => String(c ?? '').trim() !== '')).map((r) => Object.fromEntries(columns.map((c, i) => [c, String(r[i] ?? '').trim()]))),
  };
}

/** A Google Form watched through its responses Sheet (Plan AB part 2). */
export interface MailForm {
  id: number;
  name: string;
  sheetUrl: string;
  emailColumn: string;
  nameColumn: string;
  confirmEnabled: boolean;
  confirmSubject: string;
  confirmBody: string;
  /** Organisers told of each new answer; empty = nobody. */
  notifyEmails: string[];
  enabled: boolean;
  dailyCap: number;
  lastCheckedAt: string | null;
  lastError: string | null;
  /** Answers seen so far (rows under the header). */
  seen: number;
  sentToday: number;
  createdByName: string;
}

export type MailFormInput = Pick<MailForm, 'name' | 'sheetUrl' | 'emailColumn' | 'nameColumn' | 'confirmEnabled' | 'confirmSubject' | 'confirmBody' | 'notifyEmails' | 'enabled' | 'dailyCap'>;

export interface SheetCheck {
  title: string;
  columns: string[];
  answers: number;
  emailColumn: string;
  sample: Array<Record<string, string>>;
}

export interface GoogleStatus {
  configured: boolean;
  serviceEmail: string;
}

/**
 * The Google connection as Cài đặt → Google shows it (Plan AF). The private
 * key never leaves the server: only the account's email and where it came from.
 */
export interface GoogleSettings {
  serviceEmail: string;
  /** 'web': saved on this screen; 'secret': the Worker secret set with tools/google-key.mjs; 'none'. */
  source: 'web' | 'secret' | 'none';
  /** Who saved it on the web, and when (Vietnam time, ISO). */
  updatedBy?: string;
  updatedAt?: string;
  /** False when the Worker has no CONFIG_ENCRYPTION_KEY: a key cannot be stored. */
  canStore: boolean;
}
