import { mailFormIssues } from './events';
import {
  detectEmailColumn, isEmailAddress, mailFormat, tableFromRows, vnIso,
  type GoogleStatus, type MailForm, type MailFormFailure, type MailFormInput, type Me, type SheetCheck,
} from '@hbac/contract';
import { logEvent } from '../db/log';
import type { Env } from '../env';
import { badRequest, notFound } from '../lib/errors';
import { googleAccount, googleConfigured, parseSheetUrl, readSheet, readSheetFrom } from '../lib/google';
import { mailProblem } from '../mail/send';
import { ROUND, compileCampaign, composeCampaignMail, drainQueue, htmlOnly, type ComposedMail, type MailContext, type QueueRow } from './campaigns';

/**
 * Forms that mail by themselves (Plan AB part 2). Each watches its responses
 * Sheet: every five minutes (and on "Kiểm tra ngay") the rows past `last_row`
 * are new answers. Each gets a confirmation (to the address in the email column,
 * within the day's cap) and/or a note to the organisers, queued like any mail.
 * Answers already there when a form is added or its Sheet changes are never
 * mailed. Everything here needs mail.campaigns.
 */

interface FormRow {
  id: number;
  name: string;
  sheet_url: string;
  email_column: string;
  name_column: string;
  confirm_enabled: number;
  confirm_subject: string;
  confirm_body: string;
  confirm_format: string;
  notify_emails: string;
  enabled: number;
  daily_cap: number;
  last_row: number;
  /** Sheet row number and cell hash of the last answer handled (Plan AE 3.5); null until a full read. */
  last_pos: number | null;
  last_hash: string | null;
  last_checked_at: string | null;
  last_error: string | null;
  created_by_name: string;
  sent_today: number;
  held: number;
  queued: number;
  failed: number;
  bad_addresses: number;
}

const SELECT = `
  SELECT f.*, m.full_name AS created_by_name,
         (SELECT COUNT(*) FROM mail_recipients r WHERE r.form_id = f.id AND r.kind = 'confirm' AND r.status <> 'held'
            AND COALESCE(r.released_at, r.created_at) >= date('now', '+7 hours')) AS sent_today,
         (SELECT COUNT(*) FROM mail_recipients r WHERE r.form_id = f.id AND r.status = 'held') AS held,
         (SELECT COUNT(*) FROM mail_recipients r WHERE r.form_id = f.id AND r.status = 'pending') AS queued,
         (SELECT COUNT(*) FROM mail_recipients r WHERE r.form_id = f.id AND r.status = 'failed') AS failed
  FROM mail_forms f JOIN members m ON m.id = f.created_by`;

const toForm = (r: FormRow): MailForm => ({
  id: r.id, name: r.name, sheetUrl: r.sheet_url, emailColumn: r.email_column, nameColumn: r.name_column,
  confirmEnabled: r.confirm_enabled === 1, confirmSubject: r.confirm_subject, confirmBody: r.confirm_body, confirmFormat: mailFormat(r.confirm_format),
  notifyEmails: r.notify_emails ? r.notify_emails.split(',') : [], enabled: r.enabled === 1, dailyCap: r.daily_cap,
  lastCheckedAt: r.last_checked_at ? vnIso(r.last_checked_at) : null, lastError: r.last_error, seen: r.last_row,
  sentToday: r.sent_today, waiting: r.held + r.queued, failed: r.failed, badAddresses: r.bad_addresses, createdByName: r.created_by_name,
});

export async function googleStatus(env: Env): Promise<GoogleStatus> {
  const a = await googleAccount(env);
  return { configured: a.source !== 'none', serviceEmail: a.email };
}

export function sanitizeForm(input: unknown): MailFormInput {
  const d = (input ?? {}) as Record<string, unknown>;
  const name = String(d.name ?? '').trim().replace(/\s+/g, ' ');
  if (!name || name.length > 120) throw badRequest('Tên form từ 1 đến 120 ký tự.');
  const sheetUrl = String(d.sheetUrl ?? '').trim();
  if (!parseSheetUrl(sheetUrl)) throw badRequest('Liên kết Google Sheet không hợp lệ.');
  const confirmEnabled = d.confirmEnabled === true;
  const confirmSubject = String(d.confirmSubject ?? '').replace(/[\r\n]+/g, ' ').trim();
  const confirmBody = String(d.confirmBody ?? '');
  const emailColumn = String(d.emailColumn ?? '').trim();
  if (confirmEnabled && (!emailColumn || !confirmSubject || !confirmBody.trim())) throw badRequest('Mail xác nhận cần cột email, tiêu đề và nội dung.');
  if (confirmSubject.length > 200 || confirmBody.length > 200_000) throw badRequest('Tiêu đề hoặc nội dung quá dài.');
  const raw = Array.isArray(d.notifyEmails) ? d.notifyEmails : String(d.notifyEmails ?? '').split(/[,;\s]+/);
  const notifyEmails = [...new Set(raw.map((e) => String(e).trim().toLowerCase()).filter(Boolean))];
  const bad = notifyEmails.find((e) => !isEmailAddress(e));
  if (bad) throw badRequest(`Email ban tổ chức không hợp lệ: ${bad}`);
  if (notifyEmails.length > 20) throw badRequest('Tối đa 20 email ban tổ chức.');
  if (!confirmEnabled && notifyEmails.length === 0) throw badRequest('Chọn gửi xác nhận cho người điền, báo ban tổ chức, hoặc cả hai.');
  const dailyCap = Math.round(Number(d.dailyCap ?? 200));
  if (!Number.isFinite(dailyCap) || dailyCap < 1 || dailyCap > 500) throw badRequest('Giới hạn mỗi ngày từ 1 đến 500.');
  return { name, sheetUrl, emailColumn, nameColumn: String(d.nameColumn ?? '').trim(), confirmEnabled, confirmSubject, confirmBody, confirmFormat: mailFormat(d.confirmFormat), notifyEmails, enabled: d.enabled !== false, dailyCap };
}

/** A form's confirmation is saved in HTML (Plan AZ); an old Markdown one keeps sending as it is until edited. */
async function confirmInHtml(env: Env, f: MailFormInput): Promise<MailFormInput> {
  const c = await htmlOnly(env, { body: f.confirmBody, format: f.confirmFormat });
  return { ...f, confirmBody: c.body, confirmFormat: c.format };
}

export async function listMailForms(env: Env): Promise<MailForm[]> {
  const { results } = await env.DB.prepare(`${SELECT} ORDER BY f.id DESC`).all<FormRow>();
  return results.map(toForm);
}

async function formRow(env: Env, id: number): Promise<FormRow> {
  const r = await env.DB.prepare(`${SELECT} WHERE f.id = ?`).bind(id).first<FormRow>();
  if (!r) throw notFound('Không tìm thấy form.');
  return r;
}

/** What a Sheet holds, to set a form up: its columns, how many answers, the email column guessed. */
export async function checkSheet(env: Env, url: unknown): Promise<SheetCheck> {
  const { title, rows } = await readSheet(env, String(url ?? ''));
  const table = tableFromRows(rows);
  return { title, columns: table.columns, answers: table.rows.length, emailColumn: detectEmailColumn(table), sample: table.rows.slice(-3) };
}

async function answersNow(env: Env, url: string): Promise<{ columns: string[]; count: number }> {
  const table = tableFromRows((await readSheet(env, url)).rows);
  return { columns: table.columns, count: table.rows.length };
}

function mustHaveColumns(f: MailFormInput, columns: string[]): void {
  if (f.emailColumn && !columns.includes(f.emailColumn)) throw badRequest(`Sheet không có cột "${f.emailColumn}".`);
  if (f.nameColumn && !columns.includes(f.nameColumn)) throw badRequest(`Sheet không có cột "${f.nameColumn}".`);
}

export async function createMailForm(env: Env, actor: Me, input: unknown): Promise<{ id: number }> {
  const f = await confirmInHtml(env, sanitizeForm(input));
  // Reading the Sheet now proves it is shared, and marks the answers already there as seen.
  const now = await answersNow(env, f.sheetUrl);
  mustHaveColumns(f, now.columns);
  const res = await env.DB.prepare(
    `INSERT INTO mail_forms (name, sheet_url, email_column, name_column, confirm_enabled, confirm_subject, confirm_body, confirm_format, notify_emails, enabled, daily_cap, last_row, last_checked_at, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', '+7 hours'), ?)`,
  ).bind(f.name, f.sheetUrl, f.emailColumn, f.nameColumn, f.confirmEnabled ? 1 : 0, f.confirmSubject, f.confirmBody, f.confirmFormat, f.notifyEmails.join(','), f.enabled ? 1 : 0, f.dailyCap, now.count, Number(actor.memberId)).run();
  await logEvent(env.DB, 'INFO', 'CREATE_MAIL_FORM', `${f.name}: bỏ qua ${now.count} câu trả lời có sẵn`, actor.fullName);
  return { id: Number(res.meta.last_row_id) };
}

export async function updateMailForm(env: Env, actor: Me, id: number, input: unknown): Promise<{ success: true }> {
  const cur = await formRow(env, id);
  const f = await confirmInHtml(env, sanitizeForm(input));
  const now = await answersNow(env, f.sheetUrl);
  mustHaveColumns(f, now.columns);
  // A different Sheet starts from what it holds now, like a new form.
  const lastRow = f.sheetUrl === cur.sheet_url ? cur.last_row : now.count;
  await env.DB.prepare(
    `UPDATE mail_forms SET name = ?, sheet_url = ?, email_column = ?, name_column = ?, confirm_enabled = ?, confirm_subject = ?, confirm_body = ?, confirm_format = ?,
            notify_emails = ?, enabled = ?, daily_cap = ?, last_row = ?, last_pos = NULL, last_hash = NULL, last_error = NULL WHERE id = ?`,
  ).bind(f.name, f.sheetUrl, f.emailColumn, f.nameColumn, f.confirmEnabled ? 1 : 0, f.confirmSubject, f.confirmBody, f.confirmFormat, f.notifyEmails.join(','), f.enabled ? 1 : 0, f.dailyCap, lastRow, id).run();
  await logEvent(env.DB, 'INFO', 'UPDATE_MAIL_FORM', f.name, actor.fullName);
  return { success: true };
}

export async function deleteMailForm(env: Env, actor: Me, id: number): Promise<{ success: true }> {
  const f = await formRow(env, id);
  await env.DB.prepare('DELETE FROM mail_forms WHERE id = ?').bind(id).run();
  await logEvent(env.DB, 'INFO', 'DELETE_MAIL_FORM', f.name, actor.fullName);
  return { success: true };
}

export interface AnswerMail {
  kind: 'confirm' | 'notify';
  email: string;
  fields: Record<string, string>;
  /** Past the day's cap: it waits and goes on a later day, in the order it came (Plan CA: it used to be lost). */
  held?: boolean;
}

/**
 * The rows under the header past what was seen, as mails to queue: pure, so the
 * rules (cap, bad addresses, organisers) are tested without Google or D1.
 * `waitingAhead` confirmations already wait, so a new one cannot pass them.
 */
export function newAnswerMails(
  f: { email_column: string; confirm_enabled: number; notify_emails: string; daily_cap: number },
  rows: Array<Record<string, string>>,
  sentToday: number,
  waitingAhead = 0,
): AnswerMail[] {
  const out: AnswerMail[] = [];
  let confirms = sentToday;
  const organisers = f.notify_emails ? f.notify_emails.split(',') : [];
  for (const row of rows) {
    const email = String(row[f.email_column] ?? '').trim().toLowerCase();
    if (f.confirm_enabled === 1 && isEmailAddress(email)) {
      if (waitingAhead === 0 && confirms < f.daily_cap) {
        out.push({ kind: 'confirm', email, fields: row });
        confirms++;
      } else {
        out.push({ kind: 'confirm', email, fields: row, held: true });
      }
    }
    for (const o of organisers) out.push({ kind: 'notify', email: o, fields: row });
  }
  return out;
}

/** Answers whose email cell cannot be mailed, when a confirmation was wanted. */
export function badAddressCount(f: { email_column: string; confirm_enabled: number }, rows: Array<Record<string, string>>): number {
  if (f.confirm_enabled !== 1) return 0;
  return rows.filter((row) => !isEmailAddress(String(row[f.email_column] ?? '').trim().toLowerCase())).length;
}

/** A row's fingerprint (FNV-1a over its trimmed cells): whether it is still the same row, never what it says. */
export function rowHash(row: string[]): string {
  const text = JSON.stringify(row.map((c) => String(c ?? '').trim()));
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return `${h.toString(16)}:${text.length}`;
}

const blank = (row: string[]) => row.every((c) => String(c ?? '').trim() === '');

export interface FormCursor {
  lastRow: number;
  lastPos: number | null;
  lastHash: string | null;
}

/** Where a full read of the Sheet leaves the cursor: the answers past `lastRow`, as before, and the last non-blank row. Pure. */
export function fullRead(rows: string[][], lastRow: number): { fresh: Array<Record<string, string>>; cursor: FormCursor } {
  const table = tableFromRows(rows);
  // Rows deleted from the Sheet: start again from what it holds, sending nothing.
  const from = Math.min(lastRow, table.rows.length);
  let lastPos: number | null = null;
  let lastHash: string | null = null;
  for (let i = rows.length - 1; i >= 1; i--) {
    if (!blank(rows[i]!)) {
      lastPos = i + 1;
      lastHash = rowHash(rows[i]!);
      break;
    }
  }
  return { fresh: table.rows.slice(from), cursor: { lastRow: table.rows.length, lastPos, lastHash } };
}

/**
 * The answers after the last one handled, from a read starting at that row
 * (Plan AE 3.5). Null when that row is no longer the one handled (rows deleted
 * or edited above it): the caller then reads the whole Sheet. Pure.
 */
export function tailRead(header: string[], rows: string[][], cursor: FormCursor): { fresh: Array<Record<string, string>>; cursor: FormCursor } | null {
  if (cursor.lastPos === null || cursor.lastHash === null) return null;
  const [first, ...after] = rows;
  if (!first || rowHash(first) !== cursor.lastHash) return null;
  const table = tableFromRows([header, ...after]);
  let lastPos = cursor.lastPos;
  let lastHash = cursor.lastHash;
  after.forEach((r, i) => {
    if (!blank(r)) {
      lastPos = cursor.lastPos! + i + 1;
      lastHash = rowHash(r);
    }
  });
  return { fresh: table.rows, cursor: { lastRow: cursor.lastRow + table.rows.length, lastPos, lastHash } };
}

async function checkOne(env: Env, f: FormRow): Promise<number> {
  try {
    const cursor: FormCursor = { lastRow: f.last_row, lastPos: f.last_pos, lastHash: f.last_hash };
    let read = null as ReturnType<typeof tailRead>;
    if (cursor.lastPos !== null) {
      const tail = await readSheetFrom(env, f.sheet_url, cursor.lastPos);
      read = tailRead(tail.header, tail.rows, cursor);
    }
    read ??= fullRead((await readSheet(env, f.sheet_url)).rows, f.last_row);
    // Those waiting from an earlier day go first, as far as today's cap allows.
    const release = f.confirm_enabled === 1 ? Math.min(f.held, Math.max(0, f.daily_cap - f.sent_today)) : 0;
    const mails = newAnswerMails(f, read.fresh, f.sent_today + release, f.held - release);
    const invalid = badAddressCount(f, read.fresh);
    const statements = [
      env.DB.prepare("UPDATE mail_forms SET last_row = ?, last_pos = ?, last_hash = ?, bad_addresses = bad_addresses + ?, last_checked_at = datetime('now', '+7 hours'), last_error = NULL WHERE id = ?")
        .bind(read.cursor.lastRow, read.cursor.lastPos, read.cursor.lastHash, invalid, f.id),
    ];
    if (release > 0) {
      statements.push(
        env.DB.prepare(`UPDATE mail_recipients SET status = 'pending', released_at = datetime('now', '+7 hours')
                        WHERE id IN (SELECT id FROM mail_recipients WHERE form_id = ? AND kind = 'confirm' AND status = 'held' ORDER BY id LIMIT ?)`).bind(f.id, release),
      );
    }
    // 5 values a row: D1 binds at most 100 per statement.
    for (let i = 0; i < mails.length; i += 20) {
      const chunk = mails.slice(i, i + 20);
      statements.push(
        env.DB.prepare(`INSERT INTO mail_recipients (form_id, kind, email, fields, status) VALUES ${chunk.map(() => '(?, ?, ?, ?, ?)').join(', ')}`)
          .bind(...chunk.flatMap((m) => [f.id, m.kind, m.email, JSON.stringify(m.fields), m.held ? 'held' : 'pending'])),
      );
    }
    await env.DB.batch(statements);
    if (invalid) await mailFormIssues(env, new Map([[f.id, invalid]]), 'address');
    return mails.length;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await env.DB.prepare("UPDATE mail_forms SET last_checked_at = datetime('now', '+7 hours'), last_error = ? WHERE id = ?").bind(message.slice(0, 300), f.id).run();
    return 0;
  }
}

/** Every enabled form, least recently checked first (a few per run, to stay inside the Worker's limits). */
export async function checkForms(env: Env, limit = 8): Promise<number> {
  if (!(await googleConfigured(env))) return 0;
  const { results } = await env.DB.prepare(`${SELECT} WHERE f.enabled = 1 ORDER BY COALESCE(f.last_checked_at, '') LIMIT ?`).bind(limit).all<FormRow>();
  let queued = 0;
  for (const f of results) queued += await checkOne(env, f);
  return queued;
}

/** "Kiểm tra ngay": one form, now. */
export async function checkMailFormNow(env: Env, id: number): Promise<MailForm> {
  await checkOne(env, await formRow(env, id));
  return toForm(await formRow(env, id));
}

/** A form's mails that failed, newest first, to see why and send them again (Plan CA). */
export async function listMailFormFailures(env: Env, id: number): Promise<MailFormFailure[]> {
  await formRow(env, id);
  const { results } = await env.DB.prepare("SELECT id, kind, email, error, created_at FROM mail_recipients WHERE form_id = ? AND status = 'failed' ORDER BY id DESC LIMIT 100")
    .bind(id).all<{ id: number; kind: 'confirm' | 'notify'; email: string; error: string | null; created_at: string }>();
  return results.map((r) => ({ id: r.id, kind: r.kind, email: r.email, error: r.error ?? '', createdAt: vnIso(r.created_at) }));
}

/** Puts a form's failed mails back in the queue; a first round goes in the background, the job sends the rest. */
export async function retryMailForm(env: Env, actor: Me, id: number): Promise<{ retried: number }> {
  const f = await formRow(env, id);
  const problem = await mailProblem(env);
  if (problem) throw badRequest(problem);
  const res = await env.DB.prepare("UPDATE mail_recipients SET status = 'pending', error = NULL, claimed_at = NULL WHERE form_id = ? AND status = 'failed'").bind(id).run();
  const retried = res.meta.changes ?? 0;
  if (retried === 0) throw badRequest('Không có mail nào của form này đang lỗi.');
  await logEvent(env.DB, 'INFO', 'RETRY_MAIL_FORM', `${f.name}: ${retried} mail`, actor.fullName);
  const round = drainQueue(env, ROUND, undefined, formComposer(env)).catch((e) => console.warn('form retry round failed:', e));
  if (env.defer) env.defer(round);
  else await round;
  return { retried };
}

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/[{}]/g, '');

/**
 * Composes queued form mails for one queue run: the form's confirmation, or a
 * table of the answer for the organisers. Each form is read and its
 * confirmation rendered once per run, not once per mail (Plan AD).
 */
export function formComposer(env: Env): (q: QueueRow, ctx: MailContext) => Promise<ComposedMail | null> {
  const forms = new Map<number, { name: string; confirm: ((fields: Record<string, string>) => ComposedMail) } | null>();
  return async (q, ctx) => {
    if (!q.form_id) return null;
    if (!forms.has(q.form_id)) {
      const f = await env.DB.prepare('SELECT name, confirm_subject, confirm_body, confirm_format FROM mail_forms WHERE id = ?').bind(q.form_id).first<{ name: string; confirm_subject: string; confirm_body: string; confirm_format: string }>();
      forms.set(q.form_id, f ? { name: f.name, confirm: compileCampaign({ subject: f.confirm_subject, body: f.confirm_body, format: f.confirm_format }, ctx) } : null);
    }
    const f = forms.get(q.form_id);
    if (!f) return null;
    const fields = JSON.parse(q.fields) as Record<string, string>;
    if (q.kind === 'confirm') return f.confirm(fields);
    // For the organisers: every column of the answer; the values go through the escaping variables.
    const keys = Object.keys(fields);
    const vars = Object.fromEntries(keys.map((k, i) => [`c${i}`, fields[k]!]));
    const body = `Biểu mẫu **${cell(f.name)}** có một câu trả lời mới.\n\n| Câu hỏi | Trả lời |\n| --- | --- |\n${keys.map((k, i) => `| ${cell(k)} | {{c${i}}} |`).join('\n')}`;
    return composeCampaignMail({ subject: `[${ctx.club}] ${f.name}: câu trả lời mới`, body }, vars, ctx);
  };
}
