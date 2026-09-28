import {
  MAX_RECIPIENTS, cleanRecipients, detectEmailColumn, fillTemplate, parseTable, tableFromRows, vnIso, type ParsedTable,
  type CampaignDetail, type CampaignInput, type CampaignStatus, type CampaignSummary, type MailPreview, type Me, type RecipientsResult,
} from '@hbac/contract';
import { getConfigValue } from '../db/config';
import { logEvent } from '../db/log';
import type { Env } from '../env';
import { badRequest, notFound } from '../lib/errors';
import { sendMail } from '../mail/send';
import { campaignLayout, renderMailBody } from '../mail/render-markdown';
import { readSheet } from '../lib/google';

/**
 * Mail to a list (Plan AB, part 1). A campaign is a draft (subject, Markdown
 * body with {{variables}}, recipients 'held') until it is sent: then its
 * recipients become 'pending' and the queue sends them, 15 at once and the rest
 * from the 5-minute cron (mailTick), stopping for an hour when Gmail says the
 * day's limit is reached. Everything here needs mail.campaigns.
 */

/** Mails sent inside one request: SMTP connections count against the Worker's subrequest limit. */
export const ROUND = 15;
const PAUSE_KEY = 'mail:paused-until';
const LIMITS = { name: 120, subject: 200, body: 100_000, columns: 30, value: 1000 };

interface CampaignRow {
  id: number;
  name: string;
  subject: string;
  body: string;
  columns: string;
  email_column: string;
  status: CampaignStatus;
  paused_reason: string | null;
  created_at: string;
  created_by_name: string;
  total: number;
  sent: number;
  failed: number;
}

const SELECT = `
  SELECT c.*, m.full_name AS created_by_name,
         (SELECT COUNT(*) FROM mail_recipients r WHERE r.campaign_id = c.id) AS total,
         (SELECT COUNT(*) FROM mail_recipients r WHERE r.campaign_id = c.id AND r.status = 'sent') AS sent,
         (SELECT COUNT(*) FROM mail_recipients r WHERE r.campaign_id = c.id AND r.status = 'failed') AS failed
  FROM mail_campaigns c JOIN members m ON m.id = c.created_by`;

const toSummary = (r: CampaignRow): CampaignSummary => ({
  id: r.id, name: r.name, subject: r.subject, status: r.status, total: r.total, sent: r.sent, failed: r.failed,
  createdAt: vnIso(r.created_at), createdByName: r.created_by_name,
});

async function row(env: Env, id: number): Promise<CampaignRow> {
  const r = await env.DB.prepare(`${SELECT} WHERE c.id = ?`).bind(id).first<CampaignRow>();
  if (!r) throw notFound('Không tìm thấy đợt gửi.');
  return r;
}

export function sanitizeCampaign(input: unknown): CampaignInput {
  const d = (input ?? {}) as Record<string, unknown>;
  const name = String(d.name ?? '').trim().replace(/\s+/g, ' ');
  if (!name) throw badRequest('Đặt tên cho đợt gửi.');
  if (name.length > LIMITS.name) throw badRequest(`Tên tối đa ${LIMITS.name} ký tự.`);
  const subject = String(d.subject ?? '').replace(/[\r\n]+/g, ' ').trim();
  if (subject.length > LIMITS.subject) throw badRequest(`Tiêu đề tối đa ${LIMITS.subject} ký tự.`);
  const body = String(d.body ?? '');
  if (body.length > LIMITS.body) throw badRequest('Nội dung quá dài.');
  return { name, subject, body };
}

export async function listCampaigns(env: Env): Promise<CampaignSummary[]> {
  const { results } = await env.DB.prepare(`${SELECT} ORDER BY c.id DESC LIMIT 100`).all<CampaignRow>();
  return results.map(toSummary);
}

export async function getCampaign(env: Env, id: number): Promise<CampaignDetail> {
  const r = await row(env, id);
  const [{ results: sample }, { results: failures }] = await Promise.all([
    env.DB.prepare('SELECT fields FROM mail_recipients WHERE campaign_id = ? ORDER BY id LIMIT 5').bind(id).all<{ fields: string }>(),
    env.DB.prepare("SELECT email, error FROM mail_recipients WHERE campaign_id = ? AND status = 'failed' ORDER BY id LIMIT 100").bind(id).all<{ email: string; error: string | null }>(),
  ]);
  return {
    ...toSummary(r),
    body: r.body,
    columns: JSON.parse(r.columns) as string[],
    emailColumn: r.email_column,
    sample: sample.map((s) => JSON.parse(s.fields) as Record<string, string>),
    failures: failures.map((f) => ({ email: f.email, error: f.error ?? '' })),
    ...(r.paused_reason ? { pausedReason: r.paused_reason } : {}),
  };
}

export async function createCampaign(env: Env, actor: Me, input: unknown): Promise<{ id: number }> {
  const c = sanitizeCampaign(input);
  const res = await env.DB.prepare('INSERT INTO mail_campaigns (name, subject, body, created_by) VALUES (?, ?, ?, ?)')
    .bind(c.name, c.subject, c.body, Number(actor.memberId)).run();
  await logEvent(env.DB, 'INFO', 'CREATE_CAMPAIGN', c.name, actor.fullName);
  return { id: Number(res.meta.last_row_id) };
}

function mustBeDraft(r: CampaignRow): void {
  if (r.status !== 'draft') throw badRequest('Đợt gửi đã bắt đầu gửi, không sửa được nữa.');
}

export async function saveCampaign(env: Env, id: number, input: unknown): Promise<{ success: true }> {
  const r = await row(env, id);
  mustBeDraft(r);
  const c = sanitizeCampaign(input);
  await env.DB.prepare("UPDATE mail_campaigns SET name = ?, subject = ?, body = ?, updated_at = datetime('now', '+7 hours') WHERE id = ?")
    .bind(c.name, c.subject, c.body, id).run();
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
  const { rows, skipped } = cleanRecipients(table, column);
  if (rows.length > MAX_RECIPIENTS) throw badRequest(`Tối đa ${MAX_RECIPIENTS} người mỗi đợt.`);

  const clip = (rec: Record<string, string>) => JSON.stringify(Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, String(v).slice(0, LIMITS.value)])));
  const statements = [
    env.DB.prepare('DELETE FROM mail_recipients WHERE campaign_id = ?').bind(id),
    env.DB.prepare("UPDATE mail_campaigns SET columns = ?, email_column = ?, updated_at = datetime('now', '+7 hours') WHERE id = ?")
      .bind(JSON.stringify(table.columns), column, id),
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
  return { total: rows.length, columns: table.columns, emailColumn: column, skipped: skipped.slice(0, 200) };
}

export async function mailContext(env: Env) {
  const [club, base, contact] = await Promise.all([
    getConfigValue(env.DB, 'CLUB_NAME', 'HBAC'),
    getConfigValue(env.DB, 'PUBLIC_APP_URL', ''),
    getConfigValue(env.DB, 'MAIL_FROM_ADDRESS', ''),
  ]);
  return { club, base, contact };
}

/** What one recipient gets: subject and HTML filled with their row. */
export function composeCampaignMail(c: { subject: string; body: string }, fields: Record<string, string>, ctx: { club: string; base: string; contact: string }) {
  return {
    subject: fillTemplate(c.subject, fields).replace(/[\r\n]+/g, ' ').slice(0, 250) || ctx.club,
    html: campaignLayout(renderMailBody(c.body, fields, ctx.base), ctx.club, ctx.contact),
  };
}

export async function previewCampaign(env: Env, id: number, index: unknown): Promise<MailPreview> {
  const r = await row(env, id);
  const i = Math.max(0, Math.min(4, Number(index) || 0));
  const rec = await env.DB.prepare('SELECT email, fields FROM mail_recipients WHERE campaign_id = ? ORDER BY id LIMIT 1 OFFSET ?')
    .bind(id, i).first<{ email: string; fields: string }>();
  const fields = rec ? (JSON.parse(rec.fields) as Record<string, string>) : {};
  const mail = composeCampaignMail(r, fields, await mailContext(env));
  return { to: rec?.email ?? '', ...mail };
}

export async function sendCampaignTest(env: Env, actor: Me, id: number): Promise<{ to: string }> {
  const r = await row(env, id);
  if (!actor.email) throw badRequest('Tài khoản của bạn chưa có email.');
  const rec = await env.DB.prepare('SELECT fields FROM mail_recipients WHERE campaign_id = ? ORDER BY id LIMIT 1').bind(id).first<{ fields: string }>();
  const mail = composeCampaignMail(r, rec ? (JSON.parse(rec.fields) as Record<string, string>) : {}, await mailContext(env));
  const out = await sendMail(env, { to: actor.email, subject: `[Thử] ${mail.subject}`, html: mail.html });
  if (!out.ok) throw badRequest(`Không gửi được: ${out.error}`);
  return { to: actor.email };
}

/** Sends a draft (or resumes a paused one): its recipients join the queue and a first round goes now. */
export async function sendCampaign(env: Env, actor: Me, id: number): Promise<CampaignSummary> {
  const r = await row(env, id);
  if (r.status === 'done') throw badRequest('Đợt gửi đã xong.');
  if (!r.subject.trim()) throw badRequest('Thiếu tiêu đề mail.');
  if (!r.body.trim()) throw badRequest('Thiếu nội dung mail.');
  if (r.total === 0) throw badRequest('Chưa có người nhận.');
  await env.DB.batch([
    env.DB.prepare("UPDATE mail_recipients SET status = 'pending' WHERE campaign_id = ? AND status = 'held'").bind(id),
    env.DB.prepare("UPDATE mail_campaigns SET status = 'sending', paused_reason = NULL, updated_at = datetime('now', '+7 hours') WHERE id = ?").bind(id),
  ]);
  await logEvent(env.DB, 'INFO', 'SEND_CAMPAIGN', `#${id} ${r.name}: ${r.total} người`, actor.fullName);
  await drainQueue(env, ROUND, id);
  return toSummary(await row(env, id));
}

/** Puts the failed ones back in the queue. */
export async function retryCampaign(env: Env, actor: Me, id: number): Promise<CampaignSummary> {
  const r = await row(env, id);
  if (r.failed === 0) throw badRequest('Không có ai gửi lỗi.');
  await env.DB.batch([
    env.DB.prepare("UPDATE mail_recipients SET status = 'pending', error = NULL WHERE campaign_id = ? AND status = 'failed'").bind(id),
    env.DB.prepare("UPDATE mail_campaigns SET status = 'sending', paused_reason = NULL WHERE id = ?").bind(id),
  ]);
  await logEvent(env.DB, 'INFO', 'RETRY_CAMPAIGN', `#${id}: ${r.failed} người`, actor.fullName);
  await drainQueue(env, ROUND, id);
  return toSummary(await row(env, id));
}

export async function deleteCampaign(env: Env, actor: Me, id: number): Promise<{ success: true }> {
  const r = await row(env, id);
  if (r.status === 'sending') throw badRequest('Đợt gửi đang gửi, chờ gửi xong rồi xoá.');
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
 * Sends up to `limit` queued mails (one campaign's when `campaignId`, else
 * anyone's, oldest first). Stops on a quota answer and holds the queue for an
 * hour. Form mails (part 2) are composed by `composeFormMail` when present.
 */
export async function drainQueue(
  env: Env,
  limit: number,
  campaignId?: number,
  composeForm?: (row: QueueRow) => Promise<{ subject: string; html: string } | null>,
): Promise<{ sent: number; failed: number; paused: boolean }> {
  const until = Number((await env.CACHE.get(PAUSE_KEY)) ?? 0);
  if (until > Date.now()) return { sent: 0, failed: 0, paused: true };
  const { results } = await (campaignId
    ? env.DB.prepare("SELECT id, campaign_id, form_id, kind, email, fields FROM mail_recipients WHERE status = 'pending' AND campaign_id = ? ORDER BY id LIMIT ?").bind(campaignId, limit)
    : env.DB.prepare("SELECT id, campaign_id, form_id, kind, email, fields FROM mail_recipients WHERE status = 'pending' ORDER BY id LIMIT ?").bind(limit)
  ).all<QueueRow>();
  if (results.length === 0) return { sent: 0, failed: 0, paused: false };

  const ctx = await mailContext(env);
  const campaigns = new Map<number, { subject: string; body: string }>();
  let sent = 0;
  let failed = 0;
  for (const q of results) {
    let mail: { subject: string; html: string } | null = null;
    try {
      if (q.campaign_id) {
        if (!campaigns.has(q.campaign_id)) {
          const c = await env.DB.prepare('SELECT subject, body FROM mail_campaigns WHERE id = ?').bind(q.campaign_id).first<{ subject: string; body: string }>();
          if (c) campaigns.set(q.campaign_id, c);
        }
        const c = campaigns.get(q.campaign_id);
        if (c) mail = composeCampaignMail(c, JSON.parse(q.fields) as Record<string, string>, ctx);
      } else if (composeForm) mail = await composeForm(q);
    } catch (e) {
      mail = null;
      await env.DB.prepare("UPDATE mail_recipients SET status = 'failed', error = ? WHERE id = ?").bind(`Không dựng được mail: ${String(e).slice(0, 200)}`, q.id).run();
      failed++;
      continue;
    }
    if (!mail) continue;
    const out = await sendMail(env, { to: q.email, subject: mail.subject, html: mail.html });
    if (out.ok) {
      sent++;
      await env.DB.prepare("UPDATE mail_recipients SET status = 'sent', error = NULL, sent_at = datetime('now', '+7 hours') WHERE id = ?").bind(q.id).run();
    } else if (out.quotaExceeded) {
      // The day's limit: this one stays pending; everything waits an hour.
      await env.CACHE.put(PAUSE_KEY, String(Date.now() + 3600_000), { expirationTtl: 7200 });
      await env.DB.prepare(
        "UPDATE mail_campaigns SET status = 'paused', paused_reason = 'Chạm giới hạn gửi mail trong ngày, hệ thống tự gửi tiếp sau.' WHERE status = 'sending'",
      ).run();
      await logEvent(env.DB, 'WARN', 'CAMPAIGN_PAUSED', `sent=${sent} failed=${failed}`);
      return { sent, failed, paused: true };
    } else {
      failed++;
      await env.DB.prepare("UPDATE mail_recipients SET status = 'failed', error = ? WHERE id = ?").bind(String(out.error).slice(0, 300), q.id).run();
    }
  }
  // Campaigns with nothing left to send are done; paused ones that were sending again resume.
  await env.DB.batch([
    env.DB.prepare(
      "UPDATE mail_campaigns SET status = 'done', paused_reason = NULL WHERE status IN ('sending', 'paused') AND NOT EXISTS (SELECT 1 FROM mail_recipients r WHERE r.campaign_id = mail_campaigns.id AND r.status = 'pending')",
    ),
    env.DB.prepare("UPDATE mail_campaigns SET status = 'sending', paused_reason = NULL WHERE status = 'paused'"),
  ]);
  return { sent, failed, paused: false };
}

/** Recipients (people outside the club among them) are kept 90 days, then deleted. */
export async function purgeOldRecipients(env: Env): Promise<void> {
  await env.DB.prepare(
    "DELETE FROM mail_recipients WHERE status IN ('sent', 'failed') AND created_at < datetime('now', '+7 hours', '-90 days')",
  ).run();
}
