import {
  MAIL_FIRST_ROUND, MAIL_JOB_ROUND, MAIL_SCREEN_ROUND, type CampaignRound, MAX_RECIPIENTS, RECIPIENTS_PAGE, blankCounts, parseCampaignSchedule, cleanRecipients, detectEmailColumn, detectNameColumn, fillTemplate, parseTable, tableFromRows, vnIso, vnStamp, type ParsedTable,
  type CampaignDetail, type CampaignInput, type CampaignRecipientsPage, type CampaignStatus, type CampaignSummary, type MailPreview, type Me,
  type RecipientStatus, type RecipientsResult, sanitizeMailStyle, type MailStyle, type MailFormat, mailFormat } from '@hbac/contract';
import { getConfigValue } from '../db/config';
import { logEvent } from '../db/log';
import type { Env } from '../env';
import { badRequest, forbidden, notFound, fieldError } from '../lib/errors';
import { accountName, mailProblem, mailSender, openMailSession } from '../mail/send';
import { campaignLayout, compileMailBody, fillMailBody, mailText } from '../mail/render-markdown';
import { compileHtmlBody, fillHtmlMail, htmlToText, markdownMailAsHtml, senderNotice } from '../mail/render-html';
import { MAIL_APPROVAL_KEY, sanitizeMailSender, vnMs, type MailAccountBudget, type MailSender } from '@hbac/contract';
import { accountNo, accountPauseKey, dayStart, sendingAccounts } from '../db/mail-config';
import { readSheet } from '../lib/google';
import { campaignDecided, campaignDone, campaignNotStarted, campaignPaused, campaignPending, campaignSelfSent, mailFormIssues } from './events';
import { can } from './rbac';

/**
 * Mail to a list (Plan AB, part 1; Plan AD). A campaign is a draft (subject,
 * Markdown body with {{variables}}, recipients 'held') until it is sent: then
 * its recipients become 'pending' and the queue sends them, a round in the
 * background right after the click and the rest from the 5-minute cron
 * (mailTick). It stops for an hour when Gmail says the day's limit is reached,
 * and never goes past MAIL_DAILY_BUDGET mails in 24 hours in the first place.
 * Everything here needs mail.campaigns.
 */

/**
 * Mails sent right after "Gửi", in the background. They share one SMTP
 * connection, and the D1 queries of a round stay well inside the 50 a Free
 * plan invocation may make (about 1 per 2 mails).
 */
export const ROUND = MAIL_FIRST_ROUND;
/** Mails per 5-minute cron run: 300 recipients go out in about 40 minutes. */
export const CRON_ROUND = MAIL_JOB_ROUND;
/** The account's sending limit was reached: every queue (campaigns, bill mail) waits until then. */
export const MAIL_PAUSE_KEY = 'mail:paused-until';
const PAUSE_KEY = MAIL_PAUSE_KEY;
/** Ids re-checked and marked sent together: a pause is seen within this many mails. */
const CHUNK = 5;
/** Failures in a row (not quota) that pause a campaign: a broken account or template should not burn the list (listmonk's MaxSendErrors). */
export const MAX_FAILS_IN_A_ROW = 5;
/**
 * How long one run keeps taking new mails. A round after a click runs in waitUntil, which the platform
 * cuts off about 30 s after the answer: stopping before that means what was sent is marked sent and the
 * rest goes back to the queue at once, instead of being mailed again when a dead run's claim expires.
 */
const RUN_MS = 22_000;
// A designed HTML mail runs longer than Markdown (inline styles on every cell): 200 KB, past Gmail's clip, which the checks warn of.
const LIMITS = { name: 120, subject: 200, body: 200_000, columns: 30, value: 1000 };

interface CampaignRow {
  id: number;
  public_id: string;
  name: string;
  subject: string;
  body: string;
  /** The mail's frame as JSON (Plan AM, migration 0032). */
  style: string | null;
  /** 'markdown' or 'html' (Plan AY, migration 0035). */
  format: string;
  /** The template it started from (Plan AZ, migration 0036). */
  template_id: number | null;
  template_name: string | null;
  columns: string;
  email_column: string;
  /** Empty cells per column, as JSON (Plan CA). */
  blank_counts?: string | null;
  /** Vietnam time; set only on a draft waiting to go out by itself (Plan CA). */
  scheduled_at?: string | null;
  status: CampaignStatus;
  paused_reason: string | null;
  created_at: string;
  updated_at: string;
  created_by: number;
  hidden_from_members?: number;
  /** Plan CL 5 (migration 0058). */
  approval_state?: 'requested' | 'approved' | 'rejected' | null;
  approval_note?: string;
  approval_requested_by?: number | null;
  approval_at?: string | null;
  approval_requested_by_name?: string | null;
  approval_by_name?: string | null;
  last_sent: string | null;
  created_by_name: string;
  total: number;
  sent: number;
  failed: number;
  pending: number;
  /** Who it is from and how it ends (Plan CG 5, migration 0049). */
  account?: number | null;
  from_name?: string;
  reply_to?: string;
  signature?: string;
  reason_enabled?: number;
  reason_line?: string;
}

/** A stored sender (columns of a campaign or a template) as the contract's. */
export function senderOf(r: { account?: number | null; from_name?: string; reply_to?: string; signature?: string; reason_enabled?: number; reason_line?: string }): MailSender {
  return sanitizeMailSender({
    account: r.account ?? null,
    fromName: r.from_name ?? '',
    replyTo: r.reply_to ?? '',
    signature: r.signature ?? '',
    reasonEnabled: r.reason_enabled !== 0,
    reasonLine: r.reason_line ?? '',
  });
}

/** The columns a sender is written to, in this order. */
export const SENDER_COLUMNS = 'account = ?, from_name = ?, reply_to = ?, signature = ?, reason_enabled = ?, reason_line = ?';
export const senderBinds = (s: MailSender): unknown[] => [s.account, s.fromName, s.replyTo, s.signature, s.reasonEnabled ? 1 : 0, s.reasonLine];

const COUNTS = `(SELECT COUNT(*) FROM mail_recipients r WHERE r.campaign_id = c.id) AS total,
         (SELECT COUNT(*) FROM mail_recipients r WHERE r.campaign_id = c.id AND r.status = 'sent') AS sent,
         (SELECT COUNT(*) FROM mail_recipients r WHERE r.campaign_id = c.id AND r.status = 'failed') AS failed,
         (SELECT COUNT(*) FROM mail_recipients r WHERE r.campaign_id = c.id AND r.status = 'pending') AS pending,
         (SELECT MAX(r.sent_at) FROM mail_recipients r WHERE r.campaign_id = c.id) AS last_sent
  FROM mail_campaigns c JOIN members m ON m.id = c.created_by`;
/** Who asked for approval and who decided (Plan CL 5). */
const APPROVAL = `(SELECT x.full_name FROM members x WHERE x.id = c.approval_requested_by) AS approval_requested_by_name,
  (SELECT x.full_name FROM members x WHERE x.id = c.approval_by) AS approval_by_name`;
const SELECT = `SELECT c.*, m.full_name AS created_by_name, (SELECT t.name FROM mail_templates t WHERE t.id = c.template_id) AS template_name, ${APPROVAL}, ${COUNTS}`;
/** The list leaves out bodies (up to 100 KB each). */
const SELECT_LIST = `SELECT c.id, c.public_id, c.name, c.subject, c.status, c.created_at, c.updated_at, c.paused_reason, c.scheduled_at, c.created_by, c.hidden_from_members, m.full_name AS created_by_name,
  c.approval_state, c.approval_note, c.approval_requested_by, c.approval_at,
  (SELECT t.name FROM mail_templates t WHERE t.id = c.template_id) AS template_name, ${APPROVAL}, ${COUNTS}`;

const toSummary = (r: CampaignRow): CampaignSummary => ({
  id: r.id, publicId: r.public_id, name: r.name, subject: r.subject, status: r.status, total: r.total, sent: r.sent, failed: r.failed, pending: r.pending,
  createdAt: vnIso(r.created_at), createdByName: r.created_by_name, createdById: String(r.created_by), hiddenFromMembers: r.hidden_from_members === 1,
  updatedAt: vnIso(r.updated_at), lastSentAt: vnIso(r.last_sent), templateName: r.template_name,
  ...(r.paused_reason ? { pausedReason: r.paused_reason } : {}),
  scheduledAt: vnIso(r.scheduled_at),
  approval: r.approval_state
    ? { state: r.approval_state, requestedByName: r.approval_requested_by_name ?? null, decidedByName: r.approval_by_name ?? null, decidedAt: vnIso(r.approval_at ?? null), note: r.approval_note ?? '' }
    : null,
});

/**
 * Who reads which campaign (Plan DG B, 29/11/2026). A holder of mail.campaigns reads every one; anyone else reads their own
 * and every sent one not hidden from members. Out of reach reads as "not there" (404), never "not yours".
 */
export interface MailViewer {
  full: boolean;
  memberId: number;
}
export const viewerOf = (me: Me): MailViewer => ({ full: can(me, 'mail.campaigns'), memberId: Number(me.memberId) });
const SCOPE = " AND (c.created_by = ? OR (c.status != 'draft' AND c.hidden_from_members = 0))";

/** Writing a campaign at all: mail.campaigns, or mail.draft for one's own (Plan DG B). */
export function mustWriteMail(me: Me): MailViewer {
  if (can(me, 'mail.campaigns') || can(me, 'mail.draft')) return viewerOf(me);
  throw forbidden('Thiếu quyền soạn đợt gửi mail.');
}

/** One's own campaign, unless one holds mail.campaigns: anyone else's reads as not there. */
export async function mustOwnCampaign(env: Env, v: MailViewer, id: number): Promise<void> {
  if (v.full) return;
  const r = await env.DB.prepare('SELECT created_by FROM mail_campaigns WHERE id = ?').bind(id).first<{ created_by: number }>();
  if (!r || r.created_by !== v.memberId) throw notFound('Không tìm thấy đợt gửi.');
}

async function row(env: Env, id: number, viewer?: MailViewer): Promise<CampaignRow> {
  const scoped = viewer && !viewer.full;
  const st = env.DB.prepare(`${SELECT} WHERE c.id = ?${scoped ? SCOPE : ''}`);
  const r = await (scoped ? st.bind(id, viewer.memberId) : st.bind(id)).first<CampaignRow>();
  if (!r) throw notFound('Không tìm thấy đợt gửi.');
  return r;
}

/** Shows or hides a sent campaign from the members (mail.campaigns, Plan DG B). */
export async function setCampaignHidden(env: Env, actor: Me, id: number, hidden: unknown): Promise<CampaignSummary> {
  const r = await row(env, id);
  if (r.status === 'draft') throw badRequest('Đợt gửi chưa gửi: thành viên vốn không thấy.');
  await env.DB.prepare("UPDATE mail_campaigns SET hidden_from_members = ?, updated_at = datetime('now', '+7 hours') WHERE id = ?").bind(hidden === true ? 1 : 0, id).run();
  await logEvent(env.DB, 'INFO', hidden === true ? 'HIDE_CAMPAIGN' : 'SHOW_CAMPAIGN', `#${id} ${r.name}`, actor.fullName);
  return toSummary(await row(env, id));
}

async function publicIdOf(env: Env, id: number): Promise<string> {
  const r = await env.DB.prepare('SELECT public_id FROM mail_campaigns WHERE id = ?').bind(id).first<{ public_id: string }>();
  if (!r) throw notFound('Không tìm thấy đợt gửi.');
  return r.public_id;
}

export function sanitizeCampaign(input: unknown): CampaignInput {
  const d = (input ?? {}) as Record<string, unknown>;
  const name = String(d.name ?? '').trim().replace(/\s+/g, ' ');
  if (!name) throw fieldError('name', 'Đặt tên cho đợt gửi.');
  if (name.length > LIMITS.name) throw fieldError('name', `Tên tối đa ${LIMITS.name} ký tự.`);
  const subject = String(d.subject ?? '').replace(/[\r\n]+/g, ' ').trim();
  if (subject.length > LIMITS.subject) throw fieldError('subject', `Tiêu đề tối đa ${LIMITS.subject} ký tự.`);
  const body = String(d.body ?? '');
  if (body.length > LIMITS.body) throw fieldError('body', 'Nội dung quá dài.');
  const tid = Number(d.templateId);
  return {
    name, subject, body, style: sanitizeMailStyle(d.style), format: mailFormat(d.format), templateId: Number.isInteger(tid) && tid > 0 ? tid : null,
    ...(d.sender !== undefined ? { sender: sanitizeMailSender(d.sender) } : {}),
  };
}

/**
 * Mail is written in HTML only (Plan AZ, decided 17/10/2026): a Markdown body that is
 * saved (an old template or draft, an old client) is written out in HTML first, in the
 * club's frame it was sent in. What was already sent in Markdown stays as it was.
 */
export async function htmlOnly<T extends { body: string; style?: MailStyle; format?: MailFormat }>(env: Env, c: T): Promise<T & { format: 'html' }> {
  if (c.format === 'html') return c as T & { format: 'html' };
  const ctx = await mailContext(env);
  return { ...c, body: markdownMailAsHtml(c.body, sanitizeMailStyle(c.style), ctx.club, ctx.contact, ctx.base), style: sanitizeMailStyle(null), format: 'html' };
}

export async function listCampaigns(env: Env, viewer: MailViewer): Promise<CampaignSummary[]> {
  const st = env.DB.prepare(`${SELECT_LIST} WHERE 1 = 1${viewer.full ? '' : SCOPE} ORDER BY c.id DESC LIMIT 100`);
  const { results } = await (viewer.full ? st : st.bind(viewer.memberId)).all<CampaignRow>();
  return results.map(toSummary);
}

export async function getCampaign(env: Env, id: number, viewer: MailViewer): Promise<CampaignDetail> {
  const [r, budget] = await Promise.all([row(env, id, viewer), mailBudget(env)]);
  const columns = JSON.parse(r.columns) as string[];
  return {
    ...toSummary(r),
    body: r.body,
    sender: senderOf(r),
    format: mailFormat(r.format),
    style: styleOf(r.style),
    columns,
    emailColumn: r.email_column,
    nameColumn: detectNameColumn(columns, r.email_column),
    templateId: r.template_name ? r.template_id : null,
    budget,
    // Only where sending is still to come: a campaign that is sending or done has nothing to ask of it.
    mailProblem: r.status === 'draft' || r.status === 'paused' ? await mailProblem(env, senderOf(r).account) : null,
    blankCounts: JSON.parse(r.blank_counts || '{}') as Record<string, number>,
  };
}

const STATUSES: RecipientStatus[] = ['held', 'pending', 'sent', 'failed'];

/** The recipient table (Plan AD): search by address or any value, filter by status, 50 a page. */
export async function listCampaignRecipients(env: Env, id: number, query: unknown, viewer: MailViewer): Promise<CampaignRecipientsPage> {
  const { q, status, offset } = (query && typeof query === 'object' ? query : {}) as Record<string, unknown>;
  // The people it goes to are outside the club: their addresses only for mail.campaigns and for whoever wrote it.
  await mustOwnCampaign(env, viewer, id);
  const r = await row(env, id, viewer);
  const columns = JSON.parse(r.columns) as string[];
  const nameColumn = detectNameColumn(columns, r.email_column);
  const where = ['campaign_id = ?'];
  const binds: unknown[] = [id];
  if (typeof status === 'string' && STATUSES.includes(status as RecipientStatus)) {
    where.push('status = ?');
    binds.push(status);
  }
  const term = String(q ?? '').trim().slice(0, 100);
  if (term) {
    // The values are JSON text: the search finds a name or a team as well as the address.
    const like = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    where.push("(email LIKE ? ESCAPE '\\' OR fields LIKE ? ESCAPE '\\')");
    binds.push(like, like);
  }
  const skip = Math.max(0, Math.floor(Number(offset) || 0));
  const clause = where.join(' AND ');
  const [count, page] = await env.DB.batch<{ n?: number; id?: number; email?: string; fields?: string; status?: RecipientStatus; error?: string | null; sent_at?: string | null; account?: number | null }>([
    env.DB.prepare(`SELECT COUNT(*) AS n FROM mail_recipients WHERE ${clause}`).bind(...binds),
    env.DB.prepare(`SELECT id, email, fields, status, error, sent_at, account FROM mail_recipients WHERE ${clause} ORDER BY id LIMIT ? OFFSET ?`).bind(...binds, RECIPIENTS_PAGE, skip),
  ]);
  return {
    total: Number(count!.results[0]?.n ?? 0),
    offset: skip,
    items: page!.results.map((x) => {
      const fields = JSON.parse(x.fields!) as Record<string, string>;
      return {
        id: x.id!,
        email: x.email!,
        name: nameColumn ? (fields[nameColumn] ?? '') : '',
        status: x.status!,
        ...(x.error ? { error: x.error } : {}),
        ...(x.sent_at ? { sentAt: vnIso(x.sent_at) } : {}),
        ...(x.account ? { account: accountNo(x.account) } : {}),
      };
    }),
  };
}

export async function createCampaign(env: Env, actor: Me, input: unknown): Promise<{ id: number; publicId: string }> {
  const c = await htmlOnly(env, sanitizeCampaign(input));
  // A template that is not there (deleted meanwhile) is simply not remembered.
  const res = await env.DB.prepare(
    `INSERT INTO mail_campaigns (name, subject, body, style, format, template_id, created_by, account, from_name, reply_to, signature, reason_enabled, reason_line)
     VALUES (?, ?, ?, ?, ?, (SELECT id FROM mail_templates WHERE id = ?), ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(c.name, c.subject, c.body, JSON.stringify(c.style), c.format, c.templateId ?? null, Number(actor.memberId), ...senderBinds(c.sender ?? sanitizeMailSender(null))).run();
  await logEvent(env.DB, 'INFO', 'CREATE_CAMPAIGN', c.name, actor.fullName);
  const id = Number(res.meta.last_row_id);
  return { id, publicId: await publicIdOf(env, id) };
}

function mustBeDraft(r: CampaignRow): void {
  if (r.status !== 'draft') throw badRequest('Đợt gửi đã bắt đầu gửi, không sửa được nữa.');
  if (r.scheduled_at) throw badRequest('Đợt gửi đang hẹn giờ. Huỷ hẹn rồi mới sửa.');
  // Plan CL 5: what an approver is reading must not change under them.
  if (r.approval_state === 'requested') throw badRequest('Đợt gửi đang chờ duyệt. Rút yêu cầu duyệt rồi mới sửa.');
}

/** An edit after approval takes the approval back (Plan CL 5): what goes must be what was approved. */
const dropApproval = (env: Env, id: number) =>
  env.DB.prepare("UPDATE mail_campaigns SET approval_state = NULL, approval_note = '', approval_by = NULL, approval_at = NULL WHERE id = ? AND approval_state IN ('approved', 'rejected')").bind(id);

/** Whether this club asks for approval at all (Plan CL 5): on unless MAIL_APPROVAL_REQUIRED is 'false'. */
async function approvalRequired(env: Env): Promise<boolean> {
  return (await getConfigValue(env.DB, MAIL_APPROVAL_KEY, 'true')).trim() !== 'false';
}

/**
 * Plan CL 5: a draft goes out only if approved, or sent by a holder of mail.campaigns (their own needs nobody, decided
 * 27/11/2026), or when the club asks for no approval. A paused campaign resumes freely: it went out already.
 */
async function mustBeApproved(env: Env, actor: Me, r: CampaignRow, granted = false): Promise<'approved' | 'self' | 'free'> {
  if (r.status !== 'draft' || !(await approvalRequired(env))) return 'free';
  if (r.approval_state === 'approved') return 'approved';
  // mail.campaigns sends what it wrote and approves what others did (Plan DG B; mail.approve before).
  // So does someone lent one campaign (Plan DG C): the grant is the approval.
  if (can(actor, 'mail.campaigns') || granted) return 'self';
  throw badRequest(r.approval_state === 'requested' ? 'Đợt gửi đang chờ duyệt; mail đi khi người duyệt bấm Duyệt.' : 'Đợt gửi cần được duyệt trước khi gửi. Bấm Gửi duyệt.');
}

/** The same checks as sending, before asking for approval: nothing reaches an approver that could not go. */
async function mustBeReady(env: Env, r: CampaignRow): Promise<void> {
  if (!r.subject.trim()) throw badRequest('Thiếu tiêu đề mail.');
  if (!r.body.trim()) throw badRequest('Thiếu nội dung mail.');
  if (r.total === 0) throw badRequest('Chưa có người nhận.');
  await mustBeAbleToSend(env, r);
}

/** Asks for approval (Plan CL 5): locked while it waits; every approver but the one asking is told. */
export async function requestCampaignApproval(env: Env, actor: Me, id: number): Promise<CampaignSummary> {
  const r = await row(env, id);
  if (r.status !== 'draft') throw badRequest('Đợt gửi đã bắt đầu gửi.');
  if (r.approval_state === 'requested') throw badRequest('Đợt gửi đang chờ duyệt.');
  await mustBeReady(env, r);
  await env.DB.prepare(
    "UPDATE mail_campaigns SET approval_state = 'requested', approval_note = '', approval_by = NULL, approval_at = NULL, approval_requested_by = ?, updated_at = datetime('now', '+7 hours') WHERE id = ? AND status = 'draft'",
  ).bind(Number(actor.memberId), id).run();
  await logEvent(env.DB, 'INFO', 'REQUEST_CAMPAIGN_APPROVAL', `#${id} ${r.name}: ${r.total} người`, actor.fullName);
  await campaignPending(env, { publicId: r.public_id, name: r.name, createdBy: r.created_by, requestedBy: Number(actor.memberId), requestedByName: actor.fullName, total: r.total });
  return toSummary(await row(env, id));
}

/** Takes a request back (its writer, to edit it again). */
export async function withdrawCampaignApproval(env: Env, actor: Me, id: number): Promise<CampaignSummary> {
  const res = await env.DB.prepare("UPDATE mail_campaigns SET approval_state = NULL, updated_at = datetime('now', '+7 hours') WHERE id = ? AND approval_state = 'requested'").bind(id).run();
  if ((res.meta.changes ?? 0) === 0) throw badRequest('Đợt gửi không còn chờ duyệt.');
  await logEvent(env.DB, 'INFO', 'WITHDRAW_CAMPAIGN_APPROVAL', `#${id}`, actor.fullName);
  return toSummary(await row(env, id));
}

/**
 * An approver decides (Plan CL 5). Approved: it goes now, or at its hour if it was set for later. Refused: back to an
 * editable draft, with why; the one who asked is told either way.
 */
export async function decideCampaign(env: Env, actor: Me, id: number, approve: boolean, noteRaw: unknown): Promise<CampaignSummary> {
  const r = await row(env, id);
  if (r.approval_state !== 'requested') throw badRequest('Đợt gửi không chờ duyệt.');
  const note = String(noteRaw ?? '').replace(/\s+/g, ' ').trim().slice(0, 500);
  if (!approve && !note) throw badRequest('Ghi lý do từ chối để người soạn biết sửa gì.');
  if (approve) await mustBeReady(env, r);
  await env.DB.prepare(
    "UPDATE mail_campaigns SET approval_state = ?, approval_note = ?, approval_by = ?, approval_at = datetime('now', '+7 hours'), updated_at = datetime('now', '+7 hours') WHERE id = ? AND approval_state = 'requested'",
  ).bind(approve ? 'approved' : 'rejected', note, Number(actor.memberId), id).run();
  await logEvent(env.DB, 'INFO', approve ? 'APPROVE_CAMPAIGN' : 'REJECT_CAMPAIGN', `#${id} ${r.name}${note ? `: ${note}` : ''}`, actor.fullName);
  await campaignDecided(env, { publicId: r.public_id, name: r.name, createdBy: r.created_by, requestedBy: r.approval_requested_by ?? r.created_by, approved: approve, note, by: actor.fullName, actorId: actor.memberId });
  // Approved with no hour set: it goes now. Set for later: the job sends it at its hour.
  if (approve && !r.scheduled_at) return sendCampaign(env, actor, id);
  return toSummary(await row(env, id));
}

export async function saveCampaign(env: Env, id: number, input: unknown): Promise<{ success: true }> {
  const r = await row(env, id);
  mustBeDraft(r);
  const c = await htmlOnly(env, sanitizeCampaign(input));
  // Started again from another template on the Mẫu step (Plan CE C): it becomes the one "Lưu vào mẫu" writes to.
  // A save that does not name one keeps the template as it was.
  const retemplate = typeof input === 'object' && input !== null && 'templateId' in input;
  if (retemplate && c.templateId !== null) {
    const t = await env.DB.prepare('SELECT 1 FROM mail_templates WHERE id = ?').bind(c.templateId).first();
    if (!t) throw badRequest('Không tìm thấy mẫu mail.');
  }
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE mail_campaigns SET name = ?, subject = ?, body = ?, style = ?, format = ?,${retemplate ? ' template_id = ?,' : ''}${c.sender ? ` ${SENDER_COLUMNS},` : ''} updated_at = datetime('now', '+7 hours') WHERE id = ?`,
    ).bind(...[c.name, c.subject, c.body, JSON.stringify(c.style), c.format, ...(retemplate ? [c.templateId] : []), ...(c.sender ? senderBinds(c.sender) : []), id]),
    dropApproval(env, id),
  ]);
  return { success: true };
}

/** Replaces a draft's recipients with a pasted list or CSV; `emailColumn` overrides the guess. */
export async function setCampaignRecipients(env: Env, id: number, text: unknown, emailColumn?: unknown): Promise<RecipientsResult> {
  return storeRecipients(env, id, parseTable(String(text ?? '')), emailColumn);
}

/** The same from a Google Sheet (Plan AB part 2): its tab's rows, first row the headers. */
export async function setCampaignRecipientsFromSheet(env: Env, id: number, url: unknown, emailColumn?: unknown): Promise<RecipientsResult> {
  const { rows } = await readSheet(env, String(url ?? ''));
  return storeRecipients(env, id, tableFromRows(rows), emailColumn);
}

async function storeRecipients(env: Env, id: number, table: ParsedTable, emailColumn?: unknown): Promise<RecipientsResult> {
  const r = await row(env, id);
  mustBeDraft(r);
  if (table.columns.length > LIMITS.columns) throw badRequest(`Tối đa ${LIMITS.columns} cột.`);
  const column = typeof emailColumn === 'string' && table.columns.includes(emailColumn) ? emailColumn : detectEmailColumn(table);
  if (table.rows.length && !column) throw badRequest('Không tìm thấy cột email. Đặt tên cột là "Email".');
  const { rows, skipped, typos } = cleanRecipients(table, column);
  if (rows.length > MAX_RECIPIENTS) throw badRequest(`Tối đa ${MAX_RECIPIENTS} người mỗi đợt.`);

  const clip = (rec: Record<string, string>) => JSON.stringify(Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, String(v).slice(0, LIMITS.value)])));
  const statements = [
    env.DB.prepare('DELETE FROM mail_recipients WHERE campaign_id = ?').bind(id),
    // A new list after approval needs approval again (Plan CL 5).
    dropApproval(env, id),
    env.DB.prepare("UPDATE mail_campaigns SET columns = ?, email_column = ?, blank_counts = ?, updated_at = datetime('now', '+7 hours') WHERE id = ?")
      .bind(JSON.stringify(table.columns), column, JSON.stringify(blankCounts(rows, table.columns)), id),
  ];
  // D1 binds at most 100 parameters per statement: 3 per row.
  for (let i = 0; i < rows.length; i += 33) {
    const chunk = rows.slice(i, i + 33);
    statements.push(
      env.DB.prepare(`INSERT INTO mail_recipients (campaign_id, email, fields) VALUES ${chunk.map(() => '(?, ?, ?)').join(', ')}`)
        .bind(...chunk.flatMap((rec) => [id, rec[column]!, clip(rec)])),
    );
  }
  await env.DB.batch(statements);
  return { total: rows.length, columns: table.columns, emailColumn: column, skipped: skipped.slice(0, 200), typos: typos.slice(0, 200) };
}

export async function mailContext(env: Env) {
  const [club, base, contact] = await Promise.all([
    getConfigValue(env.DB, 'CLUB_NAME', 'HBAC'),
    getConfigValue(env.DB, 'PUBLIC_APP_URL', ''),
    getConfigValue(env.DB, 'MAIL_FROM_ADDRESS', ''),
  ]);
  return { club, base, contact };
}

export type MailContext = Awaited<ReturnType<typeof mailContext>>;
export interface ComposedMail {
  subject: string;
  html: string;
  text: string;
}

/** What a campaign, a template or a form's confirmation is written as, to be sent. */
export interface MailSource {
  subject: string;
  body: string;
  style?: string | null;
  format?: string | null;
  /** Who it is from and how it ends (Plan CG 5); absent: the defaults (a form's confirmation). */
  sender?: MailSender;
}

/**
 * A campaign ready to fill (Plan AD): its Markdown rendered once, each
 * recipient then costs a string replacement instead of a Markdown parse. An HTML
 * body (Plan AY) is made safe once the same way, and sent as written, with only
 * the line saying why the reader gets it added.
 */
export function compileCampaign(c: MailSource, ctx: MailContext): (fields: Record<string, string>) => ComposedMail {
  const subjectOf = (fields: Record<string, string>) => fillTemplate(c.subject, fields).replace(/[\r\n]+/g, ' ').slice(0, 250) || ctx.club;
  if (mailFormat(c.format) === 'html') {
    const html = compileHtmlBody(c.body, ctx.base);
    const notice = senderNotice(c.sender, ctx.club, ctx.contact);
    return (fields) => {
      const out = fillHtmlMail(html, fields, notice, ctx.base, c.sender?.signature ?? '');
      return { subject: subjectOf(fields), html: out, text: htmlToText(out) };
    };
  }
  const body = compileMailBody(c.body, ctx.base);
  const style = styleOf(c.style);
  return (fields) => ({
    subject: fillTemplate(c.subject, fields).replace(/[\r\n]+/g, ' ').slice(0, 250) || ctx.club,
    html: campaignLayout(fillMailBody(body, fields), ctx.club, ctx.contact, style),
    text: mailText(c.body, fields, ctx.club, ctx.contact),
  });
}

/** What one recipient gets: subject, HTML and text filled with their row. */
/** A stored frame (JSON), checked again on the way out. */
export function styleOf(raw: string | null | undefined): MailStyle {
  try {
    return sanitizeMailStyle(JSON.parse(raw || '{}'));
  } catch {
    return sanitizeMailStyle({});
  }
}

export function composeCampaignMail(c: MailSource, fields: Record<string, string>, ctx: MailContext): ComposedMail {
  return compileCampaign(c, ctx)(fields);
}

interface RecipientRow {
  id: number;
  email: string;
  fields: string;
}

/** A recipient by id, or the first one; null when the list is empty. */
async function recipient(env: Env, campaignId: number, recipientId: unknown): Promise<RecipientRow | null> {
  const rid = Number(recipientId);
  if (Number.isInteger(rid) && rid > 0) {
    const r = await env.DB.prepare('SELECT id, email, fields FROM mail_recipients WHERE campaign_id = ? AND id = ?').bind(campaignId, rid).first<RecipientRow>();
    if (r) return r;
  }
  return env.DB.prepare('SELECT id, email, fields FROM mail_recipients WHERE campaign_id = ? ORDER BY id LIMIT 1').bind(campaignId).first<RecipientRow>();
}

/** The mail one recipient gets, with their place in the list and the ids either side for ‹ ›. */
export async function previewCampaign(env: Env, id: number, recipientId: unknown, viewer: MailViewer): Promise<MailPreview> {
  const r = await row(env, id, viewer);
  const sender = senderOf(r);
  // A member reading someone else's sent campaign sees the mail, never a recipient's values in it.
  const mayFill = viewer.full || r.created_by === viewer.memberId;
  const [rec, ctx, from] = await Promise.all([mayFill ? recipient(env, id, recipientId) : Promise.resolve(null), mailContext(env), mailSender(env, sender.account ?? 1, sender.fromName)]);
  const mail = composeCampaignMail({ ...r, sender }, rec ? (JSON.parse(rec.fields) as Record<string, string>) : {}, ctx);
  const reply = sender.replyTo ? { replyTo: sender.replyTo } : {};
  if (!rec) return { from, ...reply, to: '', subject: mail.subject, html: mail.html, recipientId: null, position: 0, total: 0, prevId: null, nextId: null };
  const around = await env.DB.prepare(
    `SELECT (SELECT id FROM mail_recipients WHERE campaign_id = ?1 AND id < ?2 ORDER BY id DESC LIMIT 1) AS prev,
            (SELECT id FROM mail_recipients WHERE campaign_id = ?1 AND id > ?2 ORDER BY id LIMIT 1) AS next,
            (SELECT COUNT(*) FROM mail_recipients WHERE campaign_id = ?1 AND id <= ?2) AS position`,
  ).bind(id, rec.id).first<{ prev: number | null; next: number | null; position: number }>();
  return {
    from, ...reply, to: rec.email, subject: mail.subject, html: mail.html,
    recipientId: rec.id, position: around?.position ?? 1, total: r.total, prevId: around?.prev ?? null, nextId: around?.next ?? null,
  };
}

/** A test to oneself, filled with the data of the recipient being previewed. */
export async function sendCampaignTest(env: Env, actor: Me, id: number, recipientId?: unknown): Promise<{ to: string }> {
  const r = await row(env, id);
  if (!actor.email) throw badRequest('Tài khoản của bạn chưa có email.');
  const rec = await recipient(env, id, recipientId);
  const sender = senderOf(r);
  await mustBeAbleToSend(env, r);
  const mail = composeCampaignMail({ ...r, sender }, rec ? (JSON.parse(rec.fields) as Record<string, string>) : {}, await mailContext(env));
  const session = await openMailSession(env);
  try {
    const out = await session.send(
      { to: actor.email, subject: `[Thử] ${mail.subject}`, html: mail.html, text: mail.text, ...(sender.fromName ? { fromName: sender.fromName } : {}), ...(sender.replyTo ? { replyTo: sender.replyTo } : {}) },
      { account: sender.account },
    );
    if (!out.ok) throw badRequest(`Không gửi được: ${out.error}`);
  } finally {
    await session.close();
  }
  return { to: actor.email };
}

/** Runs a round after the response when the runtime allows (the click returns at once), else inline. */
function inBackground(env: Env, work: Promise<unknown>): Promise<unknown> | undefined {
  const quiet = work.catch((e) => console.warn('mail round failed:', e));
  if (env.defer) {
    env.defer(quiet);
    return undefined;
  }
  return quiet;
}

/** Mail that cannot go (no sending account, or the one it names is not set up) is refused here too, not only on the screen (Plans CA, CN 7). */
async function mustBeAbleToSend(env: Env, r: Parameters<typeof senderOf>[0]): Promise<void> {
  const problem = await mailProblem(env, senderOf(r).account);
  if (problem) throw badRequest(problem);
}

/**
 * Sends a draft (or resumes a paused one): its recipients join the queue and a first round goes in
 * the background. With nobody left to send to it is finished, never "Đang gửi" with nothing queued
 * (Plan CA: the queue would have nothing to finish it with).
 */
export async function sendCampaign(env: Env, actor: Me, id: number, granted = false): Promise<CampaignSummary> {
  const r = await row(env, id);
  if (r.status === 'done') throw badRequest('Đợt gửi đã xong.');
  if (!r.subject.trim()) throw badRequest('Thiếu tiêu đề mail.');
  if (!r.body.trim()) throw badRequest('Thiếu nội dung mail.');
  if (r.total === 0) throw badRequest('Chưa có người nhận.');
  await mustBeAbleToSend(env, r);
  const gate = await mustBeApproved(env, actor, r, granted);
  await env.DB.batch([
    env.DB.prepare("UPDATE mail_recipients SET status = 'pending', claimed_at = NULL WHERE campaign_id = ? AND status = 'held'").bind(id),
    env.DB.prepare(
      `UPDATE mail_campaigns SET status = CASE WHEN EXISTS (SELECT 1 FROM mail_recipients x WHERE x.campaign_id = mail_campaigns.id AND x.status = 'pending') THEN 'sending' ELSE 'done' END,
         paused_reason = NULL, scheduled_at = NULL, updated_at = datetime('now', '+7 hours') WHERE id = ?`,
    ).bind(id),
  ]);
  const after = await row(env, id);
  if (after.status === 'done') return toSummary(after);
  await logEvent(env.DB, 'INFO', r.status === 'paused' ? 'RESUME_CAMPAIGN' : 'SEND_CAMPAIGN', `#${id} ${r.name}: ${r.total} người`, actor.fullName);
  if (gate === 'self') await campaignSelfSent(env, { publicId: r.public_id, name: r.name, createdBy: r.created_by, by: actor.fullName, actorId: actor.memberId, total: r.total });
  await inBackground(env, drainQueue(env, ROUND, id));
  return toSummary(await row(env, id));
}

/**
 * Sets a draft to go out by itself (Plan CA, part 4). It stays a draft, locked against edits, until the
 * 5-minute job reaches its time, so what was checked is what goes. The same conditions as "Gửi".
 */
/**
 * One round for a screen showing a sending campaign (Plan CI): sent now, not after the answer, and the screen asks
 * for the next as soon as this one ends. Rows are claimed one UPDATE … RETURNING at a time, so a screen and the job
 * running together never mail anyone twice; pauses, budgets and accounts hold as for every run.
 */
export async function sendCampaignRound(env: Env, id: number): Promise<CampaignRound> {
  const r = await row(env, id);
  if (r.status === 'sending') await drainQueue(env, MAIL_SCREEN_ROUND, id);
  const after = await row(env, id);
  return {
    status: after.status, sent: after.sent, failed: after.failed, pending: after.pending,
    ...(after.paused_reason ? { pausedReason: after.paused_reason } : {}),
  };
}

export async function scheduleCampaign(env: Env, actor: Me, id: number, at: unknown): Promise<CampaignSummary> {
  const r = await row(env, id);
  if (r.status !== 'draft') throw badRequest('Đợt gửi đã bắt đầu gửi, không hẹn giờ được nữa.');
  if (!r.subject.trim()) throw badRequest('Thiếu tiêu đề mail.');
  if (!r.body.trim()) throw badRequest('Thiếu nội dung mail.');
  if (r.total === 0) throw badRequest('Chưa có người nhận.');
  await mustBeAbleToSend(env, r);
  const gate = await mustBeApproved(env, actor, r);
  const when = parseCampaignSchedule(at, vnStamp());
  if ('problem' in when) throw badRequest(when.problem);
  await env.DB.prepare("UPDATE mail_campaigns SET scheduled_at = ?, updated_at = datetime('now', '+7 hours') WHERE id = ? AND status = 'draft'").bind(when.at, id).run();
  await logEvent(env.DB, 'INFO', 'SCHEDULE_CAMPAIGN', `#${id} ${r.name}: ${when.at}, ${r.total} người`, actor.fullName);
  if (gate === 'self') await campaignSelfSent(env, { publicId: r.public_id, name: r.name, createdBy: r.created_by, by: actor.fullName, actorId: actor.memberId, total: r.total });
  return toSummary(await row(env, id));
}

/** Takes the time off: an ordinary draft again, or a refusal if it has just started. */
export async function unscheduleCampaign(env: Env, actor: Me, id: number): Promise<CampaignSummary> {
  const r = await row(env, id);
  const res = await env.DB.prepare("UPDATE mail_campaigns SET scheduled_at = NULL, updated_at = datetime('now', '+7 hours') WHERE id = ? AND status = 'draft' AND scheduled_at IS NOT NULL").bind(id).run();
  if ((res.meta.changes ?? 0) === 0) throw badRequest('Đợt gửi không còn đang hẹn giờ.');
  await logEvent(env.DB, 'INFO', 'UNSCHEDULE_CAMPAIGN', `#${id} ${r.name}`, actor.fullName);
  return toSummary(await row(env, id));
}

/** Campaigns whose time has come, a few per run; the next run takes the rest. */
const DUE_PER_RUN = 20;

/**
 * Puts the campaigns whose time has come into the queue, each recipient and its campaign in one batch, then the
 * queue sends them as it sends any. Two runs together only repeat a change already made, and the queue's claim
 * means nobody is mailed twice. With no way to send, they pause with why, and their creators are told.
 */
export async function releaseDueCampaigns(env: Env, nowMs: number = Date.now()): Promise<number> {
  const { results: due } = await env.DB.prepare("SELECT id, public_id, name, created_by FROM mail_campaigns WHERE scheduled_at IS NOT NULL AND scheduled_at <= ? AND status = 'draft' ORDER BY scheduled_at LIMIT ?")
    .bind(vnStamp(nowMs), DUE_PER_RUN).all<{ id: number; public_id: string; name: string; created_by: number }>();
  if (due.length === 0) return 0;
  const ids = due.map((c) => c.id);
  const marks = ids.map(() => '?').join(',');
  const stillWaiting = `SELECT id FROM mail_campaigns WHERE id IN (${marks}) AND status = 'draft' AND scheduled_at IS NOT NULL`;
  const problem = await mailProblem(env);
  if (problem) {
    const reason = `Đến giờ hẹn nhưng chưa gửi được: ${problem} Sửa xong bấm "Gửi tiếp".`;
    await env.DB.prepare(`UPDATE mail_campaigns SET status = 'paused', paused_reason = ?, scheduled_at = NULL, updated_at = datetime('now', '+7 hours') WHERE id IN (${stillWaiting})`).bind(reason, ...ids).run();
    await logEvent(env.DB, 'WARN', 'CAMPAIGN_NOT_STARTED', `${ids.join(', ')}: ${problem}`);
    for (const c of due) await campaignNotStarted(env, { id: c.id, publicId: c.public_id, name: c.name, createdBy: c.created_by }, problem);
    return 0;
  }
  await env.DB.batch([
    env.DB.prepare(`UPDATE mail_recipients SET status = 'pending', claimed_at = NULL WHERE status = 'held' AND campaign_id IN (${stillWaiting})`).bind(...ids),
    env.DB.prepare(`UPDATE mail_campaigns SET status = 'sending', paused_reason = NULL, scheduled_at = NULL, updated_at = datetime('now', '+7 hours') WHERE id IN (${stillWaiting})`).bind(...ids),
  ]);
  await logEvent(env.DB, 'INFO', 'SCHEDULED_CAMPAIGN_STARTED', ids.join(', '));
  return ids.length;
}

/** Stops a send midway (Plan AD): what has not gone yet waits until "Gửi tiếp". */
export async function pauseCampaign(env: Env, actor: Me, id: number): Promise<CampaignSummary> {
  const r = await row(env, id);
  if (r.status !== 'sending' && r.status !== 'paused') throw badRequest('Đợt gửi không ở trạng thái đang gửi.');
  const reason = `${actor.fullName} đã tạm dừng đợt gửi.`;
  await env.DB.batch([
    env.DB.prepare("UPDATE mail_recipients SET status = 'held', claimed_at = NULL WHERE campaign_id = ? AND status = 'pending'").bind(id),
    env.DB.prepare("UPDATE mail_campaigns SET status = 'paused', paused_reason = ?, updated_at = datetime('now', '+7 hours') WHERE id = ?")
      .bind(`${reason} Bấm "Gửi tiếp" để gửi phần còn lại.`, id),
  ]);
  await logEvent(env.DB, 'INFO', 'PAUSE_CAMPAIGN', `#${id} ${r.name}`, actor.fullName);
  if (r.status === 'sending' && r.created_by !== Number(actor.memberId)) {
    await campaignPaused(env, { publicId: r.public_id, name: r.name, createdBy: r.created_by }, reason);
  }
  return toSummary(await row(env, id));
}

/** The most recipients one retry may name: a page of the table (RECIPIENTS_PAGE), well under D1's 100 parameters. */
const RETRY_MAX = 50;

/**
 * Puts the failed ones back: all of them, or only the recipients named (Plan BW, Chọn on the table).
 * It never touches anyone else. A campaign a person paused holds its rest ('held'), and these wait
 * with them until "Gửi tiếp" (Plan CA: this used to release everyone held). One paused by the budget
 * or the quota still has its rest queued, so these join them and go when it resumes by itself.
 */
export async function retryCampaign(env: Env, actor: Me, id: number, recipientIds?: unknown): Promise<CampaignSummary> {
  const r = await row(env, id);
  if (r.failed === 0) throw badRequest('Không có ai gửi lỗi.');
  let ids: number[] | null = null;
  if (recipientIds !== undefined && recipientIds !== null) {
    ids = Array.isArray(recipientIds) ? [...new Set(recipientIds.map(Number))] : [];
    if (ids.length === 0 || ids.length > RETRY_MAX || ids.some((n) => !Number.isSafeInteger(n) || n <= 0)) throw badRequest(`Chọn từ 1 đến ${RETRY_MAX} người để gửi lại.`);
  }
  await mustBeAbleToSend(env, r);
  const back = r.status === 'paused' && r.pending === 0 ? 'held' : 'pending';
  const named = ids ? `AND id IN (${ids.map(() => '?').join(',')})` : '';
  const [moved] = await env.DB.batch([
    env.DB.prepare(`UPDATE mail_recipients SET status = '${back}', error = NULL, claimed_at = NULL WHERE campaign_id = ? AND status = 'failed' ${named}`).bind(id, ...(ids ?? [])),
    env.DB.prepare(`UPDATE mail_campaigns SET status = 'sending', paused_reason = NULL WHERE id = ? AND status = 'done'`).bind(id),
  ]);
  const n = moved?.meta.changes ?? 0;
  if (n === 0) throw badRequest('Không ai trong số đã chọn đang ở trạng thái lỗi.');
  await logEvent(env.DB, 'INFO', 'RETRY_CAMPAIGN', ids ? `#${id}: ${n} người đã chọn` : `#${id}: ${n} người`, actor.fullName);
  if (back === 'pending') await inBackground(env, drainQueue(env, ROUND, id));
  return toSummary(await row(env, id));
}

/** A copy of a campaign, content and list, as a new draft: for a mailing that repeats (Plan AD). */
export async function duplicateCampaign(env: Env, actor: Me, id: number): Promise<{ id: number; publicId: string }> {
  const viewer = mustWriteMail(actor);
  const r = await row(env, id, viewer);
  // Someone else's sent campaign is copied without its list: their recipients are not the copier's to read (Plan DG B).
  const withList = viewer.full || r.created_by === viewer.memberId;
  const name = `${r.name.slice(0, 105)} (bản sao)`;
  // A copy is a new draft, so it is written in HTML like every draft (Plan AZ).
  const content = await htmlOnly(env, { body: r.body, style: styleOf(r.style), format: mailFormat(r.format) });
  // One transaction: the copy's recipients land with it or not at all.
  const [created] = await env.DB.batch<{ id: number }>([
    env.DB.prepare(`INSERT INTO mail_campaigns (name, subject, body, style, format, template_id, columns, email_column, blank_counts, created_by, account, from_name, reply_to, signature, reason_enabled, reason_line)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`)
      .bind(name, r.subject, content.body, JSON.stringify(content.style ?? {}), content.format, r.template_name ? r.template_id : null, withList ? r.columns : '[]', withList ? r.email_column : '', withList ? (r.blank_counts ?? '{}') : '{}', Number(actor.memberId), ...senderBinds(senderOf(r))),
    ...(withList
      ? [env.DB.prepare('INSERT INTO mail_recipients (campaign_id, email, fields) SELECT last_insert_rowid(), email, fields FROM mail_recipients WHERE campaign_id = ? ORDER BY id').bind(id)]
      : []),
  ]);
  const newId = Number(created!.results[0]!.id);
  await logEvent(env.DB, 'INFO', 'DUPLICATE_CAMPAIGN', `#${id} → #${newId} ${r.name}`, actor.fullName);
  return { id: newId, publicId: await publicIdOf(env, newId) };
}

/**
 * A mistake seen halfway (Plan CA): a sent campaign cannot be edited, since a copy would mail again
 * everyone who already had it. This moves those who have not had it into a new draft, in one batch,
 * and the campaign ends: nobody can get both.
 */
export async function moveCampaignRest(env: Env, actor: Me, id: number): Promise<{ id: number; publicId: string; moved: number }> {
  const r = await row(env, id);
  if (r.status !== 'paused') throw badRequest('Tạm dừng đợt gửi trước khi sửa nội dung cho người chưa nhận.');
  const content = await htmlOnly(env, { body: r.body, style: styleOf(r.style), format: mailFormat(r.format) });
  const [created, moved] = await env.DB.batch<{ id: number }>([
    env.DB.prepare('INSERT INTO mail_campaigns (name, subject, body, style, format, template_id, columns, email_column, blank_counts, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id')
      .bind(`${r.name.slice(0, 100)} (phần còn lại)`, r.subject, content.body, JSON.stringify(content.style ?? {}), content.format, r.template_name ? r.template_id : null, r.columns, r.email_column, r.blank_counts ?? '{}', Number(actor.memberId)),
    env.DB.prepare("UPDATE mail_recipients SET campaign_id = last_insert_rowid(), status = 'held', claimed_at = NULL WHERE campaign_id = ? AND status IN ('held', 'pending')").bind(id),
    env.DB.prepare("UPDATE mail_campaigns SET status = 'done', paused_reason = NULL, updated_at = datetime('now', '+7 hours') WHERE id = ?").bind(id),
  ]);
  const newId = Number(created!.results[0]!.id);
  const n = moved?.meta.changes ?? 0;
  if (n === 0) {
    // Nobody was left: no draft to work on, and the campaign is rightly over.
    await env.DB.prepare('DELETE FROM mail_campaigns WHERE id = ?').bind(newId).run();
    throw badRequest('Không còn ai chưa nhận.');
  }
  await logEvent(env.DB, 'INFO', 'MOVE_CAMPAIGN_REST', `#${id} → #${newId}: ${n} người`, actor.fullName);
  return { id: newId, publicId: await publicIdOf(env, newId), moved: n };
}

export async function deleteCampaign(env: Env, actor: Me, id: number): Promise<{ success: true }> {
  const r = await row(env, id);
  if (r.status === 'sending') throw badRequest('Đợt gửi đang gửi, tạm dừng rồi xoá.');
  // A campaign that reached anyone stays, as the record of what was sent (decided 27/11/2026, Plan CH).
  if (r.sent > 0) throw badRequest(`Đợt gửi đã đến ${r.sent} người, không xoá được. Cần làm lại thì dùng Nhân bản.`);
  await env.DB.prepare('DELETE FROM mail_campaigns WHERE id = ?').bind(id).run();
  await logEvent(env.DB, 'INFO', 'DELETE_CAMPAIGN', `#${id} ${r.name}`, actor.fullName);
  return { success: true };
}

export interface QueueRow {
  id: number;
  campaign_id: number | null;
  form_id: number | null;
  kind: string;
  email: string;
  fields: string;
}

/**
 * Each sending account's last 24 hours, every kind, and how many more the queue may send (Plan CG 4): read from
 * what openMailSession counts per account (bill mail, codes and tests use them up too). Bill mail and codes are
 * never stopped by it, only the queue. An account held after a limit answer has no room until its hour is over.
 */
export async function mailBudget(env: Env): Promise<{ sent24h: number; budget: number; left: number; accounts: MailAccountBudget[] }> {
  const since = dayStart();
  const [accounts, hours] = await Promise.all([
    sendingAccounts(env, true),
    env.DB.prepare('SELECT account, hour, n FROM mail_account_hours WHERE hour >= ? AND n > 0 ORDER BY hour').bind(since).all<{ account: number; hour: string; n: number }>(),
  ]);
  const pauses = await Promise.all(accounts.map((a) => env.CACHE.get(accountPauseKey(a.account))));
  const held: Record<number, boolean> = Object.fromEntries(accounts.map((a, i) => [a.account, Number(pauses[i] ?? 0) > Date.now()]));
  const list: MailAccountBudget[] = accounts.map((cfg) => {
    const mine = hours.results.filter((h) => accountNo(h.account) === cfg.account);
    const sent24h = mine.reduce((n, h) => n + Number(h.n), 0);
    const left = !cfg.enabled || held[cfg.account] ? 0 : Math.max(0, cfg.dailyBudget - sent24h);
    // The oldest hour counted leaves the 24 hours an hour after it began, a day later.
    const oldest = mine[0]?.hour;
    return {
      account: cfg.account,
      enabled: cfg.enabled,
      sender: cfg.fromAddress ? `${cfg.fromName} <${cfg.fromAddress}>` : '',
      address: cfg.fromAddress,
      sent24h,
      budget: cfg.dailyBudget,
      left,
      freeAt: cfg.enabled && left === 0 && oldest ? vnIso(vnStamp(vnMs(oldest) + 25 * 3_600_000)) : null,
      paused: held[cfg.account] === true,
    };
  });
  const sum = (k: 'sent24h' | 'budget' | 'left') => list.reduce((n, x) => n + (x.enabled === false ? 0 : x[k]), 0);
  return { sent24h: sum('sent24h'), budget: sum('budget'), left: sum('left'), accounts: list };
}

/**
 * Claims up to `limit` queued mails for this run (one campaign's when given,
 * else anyone's, oldest first). The UPDATE … RETURNING is one statement, so a
 * click and the cron running together never take the same row; a claim older
 * than 3 minutes is taken again: a run takes new mails for about 22 seconds, so only one that died (a request cut
 * off, seen on staging 27/11/2026: a screen's round claimed 10 and left them for 10 minutes) holds one that long.
 */
/**
 * Takes up to `limit` rows. The job's run (no campaign named) leaves a paused campaign's rows for when it resumes
 * (Plan CL 1): taking them again would pause it again, and tell its creator again, every minute. A person acting on
 * one campaign (Gửi lại người lỗi, its screen) takes its rows whatever its state.
 */
async function claim(env: Env, limit: number, campaignId?: number): Promise<QueueRow[]> {
  const scope = campaignId ? 'AND campaign_id = ?' : '';
  const stmt = env.DB.prepare(
    `UPDATE mail_recipients SET claimed_at = datetime('now', '+7 hours')
     WHERE id IN (SELECT id FROM mail_recipients WHERE status = 'pending'
                  AND (claimed_at IS NULL OR claimed_at < datetime('now', '+7 hours', '-3 minutes')) ${scope}
                  ${campaignId ? '' : "AND (campaign_id IS NULL OR campaign_id IN (SELECT id FROM mail_campaigns WHERE status = 'sending'))"}
                  ORDER BY id LIMIT ?)
     RETURNING id, campaign_id, form_id, kind, email, fields`,
  );
  const { results } = await (campaignId ? stmt.bind(campaignId, limit) : stmt.bind(limit)).all<QueueRow>();
  return results.sort((x, y) => x.id - y.id);
}

/**
 * Campaigns paused by a quota or the budget, with rows still pending, go on once there is room: any account for one
 * that names none, its own account for one that does (Plan CL 1). One paused by a person holds its rest as 'held', so
 * it is not touched. Resuming only what can send is what stops a pause, and its notice, coming back every minute.
 */
async function resumeReady(env: Env): Promise<void> {
  const { left, accounts } = await mailBudget(env);
  if (left === 0) return;
  // Only accounts set up and with room: a campaign naming one out, resting, or not set up at all stays paused.
  const ready = accounts.filter((a) => a.left > 0 && !a.paused).map((a) => a.account);
  await env.DB.prepare(
    `UPDATE mail_campaigns SET status = 'sending', paused_reason = NULL WHERE status = 'paused'
       AND EXISTS (SELECT 1 FROM mail_recipients r WHERE r.campaign_id = mail_campaigns.id AND r.status = 'pending')
       AND (account IS NULL${ready.length ? ` OR account IN (${ready.map(() => '?').join(',')})` : ''})`,
  ).bind(...ready).run();
}

/** Campaigns with nobody left queued or held are done, however they got there; their creators are told (Plan CN 2). */
async function settleCampaigns(env: Env): Promise<void> {
  const { results } = await env.DB.prepare(
    `UPDATE mail_campaigns SET status = 'done', paused_reason = NULL WHERE status IN ('sending', 'paused') AND NOT EXISTS (SELECT 1 FROM mail_recipients r WHERE r.campaign_id = mail_campaigns.id AND r.status IN ('pending', 'held'))
     RETURNING id, public_id, name, created_by, (SELECT COUNT(*) FROM mail_recipients r WHERE r.campaign_id = mail_campaigns.id AND r.status = 'failed') AS failed`,
  ).all<{ id: number; public_id: string; name: string; created_by: number; failed: number }>();
  for (const c of results) await campaignDone(env, { publicId: c.public_id, name: c.name, createdBy: c.created_by }, c.failed);
}

const budgetReason = (budget: number) => `Đã gửi ${budget} mail trong 24 giờ qua (hạn mức của tài khoản gửi). Hệ thống tự gửi tiếp khi có hạn mức.`;

/** Pauses what is sending (one campaign, or all) and tells each creator why (Plan CN 2). Only those that were sending, so a pause is told once. */
async function pauseAll(env: Env, reason: string, campaignId?: number): Promise<void> {
  const stmt = env.DB.prepare(`UPDATE mail_campaigns SET status = 'paused', paused_reason = ? WHERE status = 'sending'${campaignId ? ' AND id = ?' : ''} RETURNING id, public_id, name, created_by`);
  const { results } = await (campaignId ? stmt.bind(reason, campaignId) : stmt.bind(reason)).all<{ id: number; public_id: string; name: string; created_by: number }>();
  for (const c of results) await campaignPaused(env, { publicId: c.public_id, name: c.name, createdBy: c.created_by }, reason);
}

/**
 * Sends up to `limit` queued mails. Stops on a quota answer and holds the
 * queue for an hour; never sends past the day's budget; pauses a campaign
 * after MAX_FAILS_IN_A_ROW failures in a row. Form mails (part 2) are composed
 * by `composeForm` when present.
 *
 * Per run (Plan AD): one SMTP connection, each campaign's Markdown rendered
 * once, and sent ids marked 5 at a time together with a check that they are
 * still queued (a pause is seen within 5 mails).
 */
export async function drainQueue(
  env: Env,
  limit: number,
  campaignId?: number,
  composeForm?: (row: QueueRow, ctx: MailContext) => Promise<ComposedMail | null>,
  runMs: number = RUN_MS,
): Promise<{ sent: number; failed: number; paused: boolean }> {
  const startedAt = Date.now();
  const until = Number((await env.CACHE.get(PAUSE_KEY)) ?? 0);
  if (until > Date.now()) return { sent: 0, failed: 0, paused: true };
  // Nothing queued is the usual case every 5 minutes: one row read, nothing else.
  const any = await env.DB.prepare(`SELECT 1 FROM mail_recipients WHERE status = 'pending' ${campaignId ? 'AND campaign_id = ?' : ''} LIMIT 1`)
    .bind(...(campaignId ? [campaignId] : [])).first();
  if (!any) {
    // A campaign can be left "Đang gửi" or "Tạm dừng" with nobody left (older data, a run that died): it is finished.
    await settleCampaigns(env);
    return { sent: 0, failed: 0, paused: false };
  }

  const { left, budget } = await mailBudget(env);
  if (left === 0) {
    await pauseAll(env, budgetReason(budget), campaignId);
    return { sent: 0, failed: 0, paused: true };
  }
  const results = await claim(env, Math.min(limit, left), campaignId);
  if (results.length === 0) {
    // Only paused campaigns have rows left: those whose account has room again go on next run.
    await resumeReady(env);
    return { sent: 0, failed: 0, paused: false };
  }

  const ctx = await mailContext(env);
  // Plan CG 7: while replies are read on the web, each campaign mail says where to answer, signed for its recipient.
  const { replyInbox, replyAddressFor } = await import('./mail-replies');
  const inbox = await replyInbox(env);
  const campaigns = new Map<number, { compose: (fields: Record<string, string>) => ComposedMail; sender: MailSender } | null>();
  const session = await openMailSession(env, { queue: true });
  const done: Array<{ id: number; account: number }> = [];
  let sent = 0;
  let failed = 0;
  let inARow = 0;
  let stopped: 'quota' | 'fails' | null = null;
  // Campaigns tied to an account that is out (Plan CG 3): skipped for the rest of this run, the others go on.
  const outOfAccount = new Set<number>();
  let lastError = '';

  const markSent = async () => {
    if (!done.length) return;
    const rows = done.splice(0);
    // One statement per account, so each row says which account it went from (Plan CG 4).
    // Every account the rows went from: up to six since Plan CL 1 (a hard-coded 1 and 2 left a third's rows pending, mailed again).
    const byAccount = [...new Set(rows.map((x) => x.account))].map((acc) => ({ acc, ids: rows.filter((x) => x.account === acc).map((x) => x.id) }));
    await env.DB.batch(
      byAccount.map(({ acc, ids }) =>
        env.DB.prepare(`UPDATE mail_recipients SET status = 'sent', error = NULL, claimed_at = NULL, account = ?, sent_at = datetime('now', '+7 hours') WHERE id IN (${ids.map(() => '?').join(',')})`)
          .bind(acc, ...ids),
      ),
    );
  };
  const failedForms = new Map<number, number>();
  const fail = async (item: (typeof results)[number], error: string) => {
    await env.DB.prepare("UPDATE mail_recipients SET status = 'failed', error = ?, claimed_at = NULL WHERE id = ?")
      .bind(error.slice(0, 300), item.id).run();
    if (item.form_id !== null) failedForms.set(item.form_id, (failedForms.get(item.form_id) ?? 0) + 1);
  };

  try {
    for (let i = 0; i < results.length && !stopped; i += CHUNK) {
      await markSent();
      // Out of time: the finally below marks what went and hands the rest back.
      if (i > 0 && Date.now() - startedAt >= runMs) break;
      // Still queued? A campaign paused (or deleted) since the claim drops out here.
      const chunk = results.slice(i, i + CHUNK);
      const { results: still } = await env.DB.prepare(`SELECT id FROM mail_recipients WHERE status = 'pending' AND id IN (${chunk.map(() => '?').join(',')})`)
        .bind(...chunk.map((q) => q.id)).all<{ id: number }>();
      const live = new Set(still.map((x) => x.id));

      // Plan CV: built one by one, then sent together when the account is Cloudflare (one at a time on SMTP, as before).
      const ready: Array<{ q: (typeof results)[number]; mail: ComposedMail; sender?: MailSender; replyTo: string | null }> = [];
      for (const q of chunk) {
        if (!live.has(q.id)) continue;
        if (q.campaign_id && outOfAccount.has(q.campaign_id)) continue;
        let mail: ComposedMail | null = null;
        try {
          if (q.campaign_id) {
            if (!campaigns.has(q.campaign_id)) {
              // The frame and the format too: the queue had read subject and body only, so a campaign's own
              // colours and lines showed in its preview and test but not in what was sent (fixed 16/10/2026).
              const c = await env.DB.prepare(
                'SELECT subject, body, style, format, account, from_name, reply_to, signature, reason_enabled, reason_line FROM mail_campaigns WHERE id = ?',
              ).bind(q.campaign_id).first<MailSource & Parameters<typeof senderOf>[0]>();
              const sender = c ? senderOf(c) : null;
              campaigns.set(q.campaign_id, c && sender ? { compose: compileCampaign({ ...c, sender }, ctx), sender } : null);
            }
            mail = campaigns.get(q.campaign_id)?.compose(JSON.parse(q.fields) as Record<string, string>) ?? null;
          } else if (composeForm) mail = await composeForm(q, ctx);
        } catch (e) {
          await fail(q, `Không dựng được mail: ${String(e).slice(0, 200)}`);
          failed++;
          continue;
        }
        if (!mail) continue;
        const sender = q.campaign_id ? campaigns.get(q.campaign_id)?.sender : undefined;
        const replyTo = sender?.replyTo || (q.campaign_id && inbox ? await replyAddressFor(env, q.id, inbox) : null);
        ready.push({ q, mail, ...(sender ? { sender } : {}), replyTo });
      }
      const sendOne = ({ q, mail, sender, replyTo }: (typeof ready)[number]) =>
        session.send(
          { to: q.email, subject: mail.subject, html: mail.html, text: mail.text, ...(sender?.fromName ? { fromName: sender.fromName } : {}), ...(replyTo ? { replyTo } : {}) },
          { account: sender?.account ?? null },
        );
      const together = ready.length > 1 && (await session.parallel(ready[0]?.sender?.account ? { account: ready[0].sender.account } : undefined)) > 1;
      // Sent together: every answer is read, so a mail that went beside one that met the limit is still marked sent.
      const answers = together ? await Promise.all(ready.map(sendOne)) : null;

      for (let k = 0; k < ready.length; k++) {
        const { q, sender } = ready[k]!;
        if (!answers && stopped) break;
        const out = answers ? answers[k]! : await sendOne(ready[k]!);
        if (out.ok) {
          sent++;
          inARow = 0;
          done.push({ id: q.id, account: out.account ?? 1 });
        } else if (out.quotaExceeded && q.campaign_id && sender?.account) {
          // The account this campaign names is out: it waits, with why; campaigns on other accounts go on.
          outOfAccount.add(q.campaign_id);
          await env.DB.prepare('UPDATE mail_recipients SET claimed_at = NULL WHERE id = ?').bind(q.id).run();
          await pauseAll(env, `${accountName(sender.account ?? 1)} đã hết hạn mức hôm nay. Hệ thống tự gửi tiếp khi có lượt.`, q.campaign_id);
        } else if (out.quotaExceeded) {
          // The day's limit: this one stays pending; everything waits an hour.
          await env.DB.prepare('UPDATE mail_recipients SET claimed_at = NULL WHERE id = ?').bind(q.id).run();
          if (stopped !== 'quota') {
            await env.CACHE.put(PAUSE_KEY, String(Date.now() + 3600_000), { expirationTtl: 7200 });
            await pauseAll(env, 'Chạm giới hạn gửi mail trong ngày, hệ thống tự gửi tiếp sau.');
            await logEvent(env.DB, 'WARN', 'CAMPAIGN_PAUSED', `sent=${sent} failed=${failed}`);
          }
          stopped = 'quota';
        } else {
          failed++;
          inARow++;
          lastError = String(out.error);
          await fail(q, lastError);
          if (inARow >= MAX_FAILS_IN_A_ROW && !stopped) stopped = 'fails';
        }
      }
    }
  } finally {
    await markSent().catch((e) => console.warn('mark sent failed:', e));
    await session.close();
    // What this run claimed and did not reach goes back to the queue at once.
    const ids = results.map((q) => q.id);
    await env.DB.prepare(`UPDATE mail_recipients SET claimed_at = NULL WHERE status = 'pending' AND id IN (${ids.map(() => '?').join(',')})`).bind(...ids).run()
      .catch(() => undefined);
  }

  if (failedForms.size) await mailFormIssues(env, failedForms, 'delivery');
  if (stopped === 'quota') return { sent, failed, paused: true };
  if (stopped === 'fails') {
    // Many failures in a row mean the account or the template is wrong, not the addresses.
    const ids = [...new Set(results.map((q) => q.campaign_id).filter((c): c is number => c !== null))];
    const reason = `${MAX_FAILS_IN_A_ROW} mail liên tiếp gửi lỗi (${lastError.slice(0, 120)}). Kiểm tra Cài đặt → Email rồi bấm "Gửi tiếp".`;
    if (ids.length) {
      const { results: was } = await env.DB.prepare(`SELECT id, public_id, name, created_by FROM mail_campaigns WHERE status = 'sending' AND id IN (${ids.map(() => '?').join(',')})`)
        .bind(...ids).all<{ id: number; public_id: string; name: string; created_by: number }>();
      await env.DB.batch([
        env.DB.prepare(`UPDATE mail_recipients SET status = 'held', claimed_at = NULL WHERE status = 'pending' AND campaign_id IN (${ids.map(() => '?').join(',')})`).bind(...ids),
        env.DB.prepare(`UPDATE mail_campaigns SET status = 'paused', paused_reason = ? WHERE status IN ('sending', 'paused') AND id IN (${ids.map(() => '?').join(',')})`).bind(reason, ...ids),
      ]);
      for (const c of was) await campaignPaused(env, { publicId: c.public_id, name: c.name, createdBy: c.created_by }, reason);
    }
    await logEvent(env.DB, 'WARN', 'CAMPAIGN_FAILING', `sent=${sent} failed=${failed}: ${lastError.slice(0, 200)}`);
    return { sent, failed, paused: true };
  }
  // Campaigns with nothing left are done. When this run used the last of the day's budget the
  // rest are paused now, with why; otherwise ones paused by the quota or the budget resume. One
  // paused by a person holds its rest as 'held', so it stays paused.
  const exhausted = sent >= left;
  await settleCampaigns(env);
  if (exhausted) await pauseAll(env, budgetReason(budget));
  else await resumeReady(env);
  return { sent, failed, paused: exhausted };
}

/** Recipients (people outside the club among them) are kept 90 days, then deleted, a form's unsent confirmations too. */
export async function purgeOldRecipients(env: Env): Promise<void> {
  await env.DB.batch([
    env.DB.prepare(
      "DELETE FROM mail_recipients WHERE (status IN ('sent', 'failed') OR (status = 'held' AND form_id IS NOT NULL)) AND created_at < datetime('now', '+7 hours', '-90 days')",
    ),
    env.DB.prepare("DELETE FROM mail_sent_hours WHERE hour < datetime('now', '+7 hours', '-2 days')"),
    env.DB.prepare("DELETE FROM mail_account_hours WHERE hour < datetime('now', '+7 hours', '-2 days')"),
  ]);
}
