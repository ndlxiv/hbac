/**
 * Mail sent by hand to a list, or by a form (Plan AB). Pure parts shared by the
 * screen (preview) and the server (what is really sent).
 */

export type CampaignStatus = 'draft' | 'sending' | 'paused' | 'done';

export interface CampaignSummary {
  id: number;
  publicId: string;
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
  /** Plan BF, for the list's line ("Mẫu: Sự kiện · Gửi lúc 15:02 hôm nay"). */
  updatedAt: string;
  /** The last mail that went out, ISO; null before any. */
  lastSentAt: string | null;
  templateName: string | null;
  pausedReason?: string;
  /** When a draft goes out by itself, ISO (Plan CA); absent or null when it does not. */
  scheduledAt?: string | null;
  /** Plan CL 5: asked for approval, approved, or refused with why; null when never asked. */
  approval?: CampaignApproval | null;
}

/** Where a campaign stands with its approval (Plan CL 5). */
export interface CampaignApproval {
  state: 'requested' | 'approved' | 'rejected';
  /** Who asked, and who decided (approved or refused). */
  requestedByName: string | null;
  decidedByName: string | null;
  /** ISO, when it was decided. */
  decidedAt: string | null;
  /** Why it was refused. */
  note: string;
}

/** The system_config switch (Plan CL 5): 'false' lets anyone with mail.campaigns send without approval. */
export const MAIL_APPROVAL_KEY = 'MAIL_APPROVAL_REQUIRED';

/** The rolling day's sending budget (MAIL_DAILY_BUDGET), shared by every mail the system sends from the queue. */
/**
 * A sending account (Plan CG 3; up to MAX_MAIL_ACCOUNTS since Plan CL 1, 27/11/2026). 1 is the first one set up (its
 * keys have no suffix and the deployment secrets stand in for it); n keeps the same keys ending in `_n`. Which goes
 * first is the club's order (MAIL_ACCOUNTS), not the number.
 */
export type MailAccountNo = number;
export const MAX_MAIL_ACCOUNTS = 6;
export const isMailAccountNo = (v: unknown): v is MailAccountNo => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= MAX_MAIL_ACCOUNTS;

/** How a screen names an account: by its place in the club's order, the first being the main one; numbered only past two. */
export function mailAccountName(position: number, total = 3): string {
  if (position === 0) return 'Tài khoản chính';
  return total <= 2 ? 'Tài khoản dự phòng' : `Tài khoản dự phòng ${position}`;
}

/** One sending account's day (Plan CG 4): who it sends as, what it sent in 24 hours, and when it has room again. */
export interface MailAccountBudget {
  enabled?: boolean;
  account: MailAccountNo;
  /** "HBAC <club@x.vn>"; '' when the account is not set. */
  sender: string;
  address: string;
  sent24h: number;
  budget: number;
  left: number;
  /** ISO: when the oldest mail counted leaves the 24 hours, while the account has no room left; null otherwise. */
  freeAt: string | null;
  /** Held an hour after its provider answered with a limit. */
  paused: boolean;
}

export interface MailBudget {
  /** Successful campaign and form deliveries by Vietnam calendar day. */
  dailySent?: Array<{ day: string; sent: number }>;
  sent24h: number;
  budget: number;
  left: number;
  /** Each account set up, the main one first (Plan CG 4). Absent on the queue's own reads. */
  accounts?: MailAccountBudget[];
  /** Why no mail can go now (no sending account), for the mail screen; null when it can. Absent on the queue's own reads. */
  problem?: string | null;
}

/**
 * Who a mail is from and how it ends (Plan CG 5), on a campaign and on a template: the account (null: the first
 * with room), the name shown, a Reply-To, a signature, and the line saying why the reader gets it (on unless turned
 * off, its words the default unless written).
 */
export interface MailSender {
  account: MailAccountNo | null;
  fromName: string;
  replyTo: string;
  signature: string;
  reasonEnabled: boolean;
  reasonLine: string;
}

export const MAIL_SENDER_LIMITS = { fromName: 80, replyTo: 254, signature: 600, reasonLine: 300 } as const;
export const DEFAULT_MAIL_SENDER: MailSender = { account: null, fromName: '', replyTo: '', signature: '', reasonEnabled: true, reasonLine: '' };

/** A sender as stored and used: an account that is one, a Reply-To that is an address, text cut to its limits. */
export function sanitizeMailSender(raw: unknown): MailSender {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const account = isMailAccountNo(d.account) ? d.account : null;
  const line = (v: unknown, max: number) => String(v ?? '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  const replyTo = line(d.replyTo, MAIL_SENDER_LIMITS.replyTo);
  return {
    account,
    fromName: line(d.fromName, MAIL_SENDER_LIMITS.fromName).replace(/[<>"]/g, ''),
    replyTo: /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(replyTo) ? replyTo : '',
    signature: String(d.signature ?? '').replace(/\r\n?/g, '\n').trim().slice(0, MAIL_SENDER_LIMITS.signature),
    reasonEnabled: d.reasonEnabled !== false,
    reasonLine: line(d.reasonLine, MAIL_SENDER_LIMITS.reasonLine),
  };
}

/** A conversation with one campaign recipient, made by their first reply (Plan CG 7). */
export interface MailThreadSummary {
  id: number;
  /** Plan CL 4: 'reply' a reply to a campaign (Phản hồi), 'direct' mail sent straight to the inbox (Thư đến). */
  source: 'reply' | 'direct';
  campaignId: number | null;
  campaignName: string | null;
  email: string;
  name: string;
  subject: string;
  unread: number;
  /** ISO. */
  lastAt: string;
  /** The newest message's first words. */
  lastText: string;
}

export interface MailThreadFile {
  index: number;
  name: string;
  type: string;
  size: number;
}

export interface MailThreadMessage {
  id: number;
  direction: 'in' | 'out';
  from: string;
  subject: string;
  /** Sanitized: no script, no form, nothing that runs; pictures from outside are the reader's choice to load. */
  html: string;
  text: string;
  /** ISO. */
  at: string;
  files: MailThreadFile[];
  /** Who answered from the web. */
  sentByName?: string;
}

export interface MailThread {
  thread: MailThreadSummary;
  messages: MailThreadMessage[];
}

/** The replies tab (Plan CG 7): off until Email Routing is set up and its address saved in Cài đặt → Email. */
export interface MailThreadList {
  enabled: boolean;
  threads: MailThreadSummary[];
}

export interface CampaignDetail extends CampaignSummary {
  body: string;
  /** Who it is from and how it ends (Plan CG 5). */
  sender: MailSender;
  /** How the body is written (Plan AY). */
  format: MailFormat;
  style: MailStyle;
  columns: string[];
  emailColumn: string;
  /** The column read as each recipient's name in the list, if one looks like it. */
  nameColumn: string;
  pausedReason?: string;
  /** The template it started from (Plan AZ), to save changes back to; null when none or deleted. */
  templateId: number | null;
  budget: MailBudget;
  /** Why this campaign cannot go now (Plan CA): blocks Gửi on the screen, and the server refuses too. Null when it can. */
  mailProblem: string | null;
  /** Empty cells per column of the list (Plan CA): a variable filled from them leaves a hole in the mail. */
  blankCounts: Record<string, number>;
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
  /** The account it went out from (Plan CG 4); absent before Plan CG or not sent yet. */
  account?: MailAccountNo;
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

/** How far ahead a campaign may be set to go out. */
export const CAMPAIGN_SCHEDULE_DAYS = 60;

/**
 * "2026-11-07T14:05" (Vietnam wall clock, from the screen) as the stored "2026-11-07 14:05:00", or why
 * not: a real time, after now and within CAMPAIGN_SCHEDULE_DAYS. Pure, with `nowStamp` as stored.
 */
export function parseCampaignSchedule(input: unknown, nowStamp: string): { at: string } | { problem: string } {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::00)?$/.exec(String(input ?? '').trim());
  if (!m) return { problem: 'Chọn ngày và giờ gửi.' };
  const [y, mo, d, h, mi] = m.slice(1).map(Number) as [number, number, number, number, number];
  const real = new Date(Date.UTC(y, mo - 1, d, h, mi));
  if (real.getUTCFullYear() !== y || real.getUTCMonth() !== mo - 1 || real.getUTCDate() !== d || real.getUTCHours() !== h || real.getUTCMinutes() !== mi) return { problem: 'Ngày giờ không hợp lệ.' };
  const at = `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}:00`;
  if (at <= nowStamp) return { problem: 'Giờ gửi phải ở sau bây giờ.' };
  const now = Date.parse(`${nowStamp.replace(' ', 'T')}Z`);
  if (real.getTime() - now > CAMPAIGN_SCHEDULE_DAYS * 86_400_000) return { problem: `Chỉ hẹn trong vòng ${CAMPAIGN_SCHEDULE_DAYS} ngày.` };
  return { at };
}

/** The column that most likely holds a person's name ("Họ tên", "Tên", "Name"), or ''. */
export function detectNameColumn(columns: string[], emailColumn = ''): string {
  return columns.find((c) => c !== emailColumn && /(họ\s*(và\s*)?tên|^tên|full\s*name|^name|tên người)/i.test(c.trim())) ?? '';
}

/**
 * How a mail's body is written (Plan AY, 16/10/2026): free HTML, the whole mail as
 * the reader sees it (the default for anything new on the mail screen), or Markdown
 * set in the club's frame (everything written before).
 */
export type MailFormat = 'markdown' | 'html';

/** A format as stored and used: anything but 'html' is the Markdown of before. */
export const mailFormat = (raw: unknown): MailFormat => (raw === 'html' ? 'html' : 'markdown');

export interface CampaignInput {
  name: string;
  subject: string;
  body: string;
  /** Absent: Markdown, as every caller sent before Plan AY. */
  format?: MailFormat;
  /** The mail's frame (Plan AM); absent or empty fields keep the defaults. */
  style?: MailStyle;
  /** The template it starts from (Plan AZ): on creation, and on a save from the Mẫu step that starts it again from another (Plan CE C); a save without it keeps the one it had. */
  templateId?: number | null;
  /** Who it is from and how it ends (Plan CG 5); absent keeps what is stored (the defaults on creation). */
  sender?: MailSender;
}

/**
 * A mail's frame, edited with the content (Plan AM): the accent colour (the top
 * bar and buttons), the top bar's text (the club's name when empty) and a line
 * above the footer (a signature, an address). The footer's own line, why the
 * reader gets this mail, always stays.
 */
export interface MailStyle {
  /** '#rrggbb', or '' for the club's sky blue. */
  accent: string;
  header: string;
  footer: string;
}

export const MAIL_STYLE_LIMITS = { header: 80, footer: 400 } as const;
export const DEFAULT_MAIL_ACCENT = '#0ea5e9';

/** A frame as stored and used: a colour that is one, text trimmed to its limits. Anything else becomes the default. */
export function sanitizeMailStyle(raw: unknown): MailStyle {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const accent = typeof d.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(d.accent) ? d.accent.toLowerCase() : '';
  const header = String(d.header ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, MAIL_STYLE_LIMITS.header);
  const footer = String(d.footer ?? '').replace(/\r/g, '').trim().slice(0, MAIL_STYLE_LIMITS.footer);
  return { accent, header, footer };
}

/**
 * A mail the club starts from (Plan AM): kept on the web, edited, added to and
 * deleted there. The four the club named first (event, partner, recruitment,
 * HBAAC) are ordinary rows since migration 0031.
 */
export interface MailTemplate {
  id: number;
  name: string;
  subject: string;
  body: string;
  format: MailFormat;
  style: MailStyle;
  /** Who a campaign started from it is from and how it ends (Plan CG 5). */
  sender: MailSender;
  /** ISO instant. */
  updatedAt: string;
}

export type MailTemplateInput = CampaignInput;

/** An HTML body as it will be sent (Plan AY): made safe, what was taken out, its size. */
export interface MailHtmlCheck {
  html: string;
  /** What the sanitizer took out, in words ("thẻ script × 1"). */
  removed: string[];
  /** The sent HTML's size in bytes: Gmail clips a mail past about 102 KB. */
  bytes: number;
}

/** Past this a mail is clipped in Gmail ("[Message clipped]"). */
export const MAIL_CLIP_BYTES = 102_000;

/**
 * Where a new HTML mail starts (Plan AY): the club's frame, as the Markdown mails
 * have it, written out in HTML so every part of it can be changed. Tables and
 * inline styles, as mail apps want them. The line saying why the reader gets the
 * mail is added when sending, so it is not here.
 */
export function starterMailHtml(club: string, accent: string = DEFAULT_MAIL_ACCENT): string {
  const name = String(club || 'HBAC').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${name}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f1f5f9;">
  <tr>
    <td align="center" style="padding:24px 12px;">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;border-radius:12px;overflow:hidden;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;color:#334155;">
        <tr>
          <td style="background-color:${accent};padding:16px 24px;color:#ffffff;font-size:16px;font-weight:bold;">${name}</td>
        </tr>
        <tr>
          <td style="padding:24px 28px;font-size:15px;line-height:1.6;">
            <p style="margin:0 0 12px;">Xin chào {{Họ tên}},</p>
            <p style="margin:0 0 12px;">Nội dung mail viết ở đây.</p>
            <p style="margin:20px 0;">
              <a href="https://hbac.io.vn" style="display:inline-block;background-color:${accent};color:#ffffff;text-decoration:none;font-weight:bold;padding:10px 20px;border-radius:8px;">Tìm hiểu thêm</a>
            </p>
            <p style="margin:0;">Trân trọng,<br>${name}</p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>
`;
}

export interface RecipientsResult {
  total: number;
  columns: string[];
  emailColumn: string;
  /** Rows dropped: no valid email, or the same email twice. */
  skipped: Array<{ row: number; reason: string }>;
  /** Addresses kept that look mistyped (gmail.con): said, never dropped, since one may be real. */
  typos?: Array<{ row: number; email: string; suggest: string }>;
}

export interface MailPreview {
  /** Who it is from, as the reader will see it ("HBAC <club@x.vn>"); '' when no account is set. */
  from: string;
  /** Where a reply goes when it is not the sender (Plan CG 5); absent when it is. */
  replyTo?: string;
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

/**
 * Mails sent right after "Gửi", in the background, then per round (Plan CI, 27/11/2026): a screen showing the campaign
 * asks for the next round as soon as one ends, and the job runs every minute. A round stops at its count or after
 * about 20 seconds, whichever comes first, so these are ceilings, Gmail's pace (about a mail a second) the real limit.
 */
export const MAIL_FIRST_ROUND = 20;
export const MAIL_JOB_ROUND = 200;
export const MAIL_SCREEN_ROUND = 200;

/** Where a campaign stands after a screen's round (Plan CI). */
export interface CampaignRound {
  status: CampaignStatus;
  sent: number;
  failed: number;
  pending: number;
  pausedReason?: string;
}

/** A part before the @, and a domain whose last part has at least two characters. */
const EMAIL = /^[^\s@<>"]+@[^\s@<>".][^\s@<>"]*\.[^\s@<>".]{2,}$/;
/** Shared by lists, forms and members. No "..", and no dot at either end of the name (Plan CA: a@gmail..com and c@gmail.com. were accepted). */
export const isEmailAddress = (s: string): boolean => {
  const t = s.trim();
  return EMAIL.test(t) && !t.includes('..') && !t.startsWith('.') && !t.includes('.@');
};

/** Mistakes people really make in the domains they really use. */
const DOMAIN_TYPOS: Record<string, string> = {
  'gmail.con': 'gmail.com', 'gmail.cm': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.om': 'gmail.com', 'gmail.vn': 'gmail.com',
  'gmai.com': 'gmail.com', 'gmial.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gnail.com': 'gmail.com', 'gmaill.com': 'gmail.com',
  'yahoo.con': 'yahoo.com', 'yaho.com': 'yahoo.com', 'hotmail.con': 'hotmail.com', 'hotmai.com': 'hotmail.com', 'outlook.con': 'outlook.com', 'outlok.com': 'outlook.com',
  'sis.hust.edu.vm': 'sis.hust.edu.vn', 'hust.edu.vm': 'hust.edu.vn',
};

/** The address it probably meant, or null. */
export function emailTypo(email: string): string | null {
  const at = email.lastIndexOf('@');
  const fixed = at > 0 ? DOMAIN_TYPOS[email.slice(at + 1).toLowerCase()] : undefined;
  return fixed ? `${email.slice(0, at)}@${fixed}` : null;
}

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
  // One form of Vietnamese throughout (NFC): a macOS or Excel export writes "ệ" apart, and a column so named never matched {{Họ tên}} (Plan CA).
  const lines = String(text ?? '').normalize('NFC').replace(/\r\n?/g, '\n').split('\n').filter((l) => l.trim() !== '');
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
export function cleanRecipients(table: ParsedTable, emailColumn: string): { rows: Array<Record<string, string>>; skipped: Array<{ row: number; reason: string }>; typos: Array<{ row: number; email: string; suggest: string }> } {
  const seen = new Set<string>();
  const rows: Array<Record<string, string>> = [];
  const skipped: Array<{ row: number; reason: string }> = [];
  const typos: Array<{ row: number; email: string; suggest: string }> = [];
  table.rows.forEach((r, i) => {
    const email = (r[emailColumn] ?? '').trim().toLowerCase();
    // Row numbers as in the sheet: the header is row 1.
    if (!isEmailAddress(email)) skipped.push({ row: i + 2, reason: email ? `email không hợp lệ: ${email}` : 'thiếu email' });
    else if (seen.has(email)) skipped.push({ row: i + 2, reason: `trùng ${email}` });
    else {
      seen.add(email);
      rows.push({ ...r, [emailColumn]: email });
      const suggest = emailTypo(email);
      if (suggest) typos.push({ row: i + 2, email, suggest });
    }
  });
  return { rows, skipped, typos };
}

/** Empty cells per column, only the columns that have some. */
export function blankCounts(rows: Array<Record<string, string>>, columns: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of columns) {
    const n = rows.filter((r) => !String(r[c] ?? '').trim()).length;
    if (n > 0) out[c] = n;
  }
  return out;
}

/** The {{Cột}} names a text uses. */
export function templateVariables(text: string): string[] {
  return [...new Set([...String(text ?? '').matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)].map((m) => m[1]!.normalize('NFC')))];
}

/** Fills {{Cột}} with the row's values; `escape` for HTML. A variable with no column stays visible. */
export function fillTemplate(text: string, fields: Record<string, string>, escape: (v: string) => string = (v) => v): string {
  return String(text ?? '').replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (all, raw: string) => {
    const name = raw.normalize('NFC');
    return name in fields ? escape(fields[name] ?? '') : all;
  });
}


/** Rows read from a Sheet (first row the headers) as a table, like a paste. */
export function tableFromRows(rows: string[][]): ParsedTable {
  const [head = [], ...rest] = rows;
  const seen = new Map<string, number>();
  const columns = head.map((h, i) => {
    const base = String(h ?? '').normalize('NFC').trim() || `Cột ${i + 1}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base} ${n}`;
  });
  return {
    columns,
    rows: rest.filter((r) => r.some((c) => String(c ?? '').trim() !== '')).map((r) => Object.fromEntries(columns.map((c, i) => [c, String(r[i] ?? '').normalize('NFC').trim()]))),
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
  /** How the confirmation's body is written (Plan AY). */
  confirmFormat: MailFormat;
  /** Organisers told of each new answer; empty = nobody. */
  notifyEmails: string[];
  enabled: boolean;
  dailyCap: number;
  lastCheckedAt: string | null;
  lastError: string | null;
  /** Answers seen so far (rows under the header). */
  seen: number;
  sentToday: number;
  /** Confirmations waiting: past the day's cap, or queued (Plan CA). */
  waiting: number;
  /** Mails that failed and can be sent again. */
  failed: number;
  /** Answers whose email cell could not be used. */
  badAddresses: number;
  createdByName: string;
}

/** One of a form's mails that failed (Plan CA). */
export interface MailFormFailure {
  id: number;
  kind: 'confirm' | 'notify';
  email: string;
  error: string;
  createdAt: string;
}

export type MailFormInput = Pick<MailForm, 'name' | 'sheetUrl' | 'emailColumn' | 'nameColumn' | 'confirmEnabled' | 'confirmSubject' | 'confirmBody' | 'confirmFormat' | 'notifyEmails' | 'enabled' | 'dailyCap'>;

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
