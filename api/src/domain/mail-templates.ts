import type { MailTemplate, Me, Ok } from '@hbac/contract';
import { mailFormat, sanitizeMailStyle, vnIso, type MailHtmlCheck } from '@hbac/contract';
import { logEvent } from '../db/log';
import { nameTaken } from '../db/names';
import type { Env } from '../env';
import { badRequest, notFound } from '../lib/errors';
import { mailContext, sanitizeCampaign, styleOf } from './campaigns';
import { campaignLayout, compileMailBody } from '../mail/render-markdown';
import { checkMailHtml as checkHtml, noticeLine } from '../mail/render-html';

/**
 * The club's mail templates (Plan AM, mail.campaigns): the starting points of a
 * campaign or a form's confirmation, kept and edited on the web. Checked like a
 * campaign's content (the same limits); names unique ignoring Vietnamese case.
 */

interface TemplateRow {
  id: number;
  name: string;
  subject: string;
  body: string;
  style: string;
  format: string;
  updated_at: string;
}

const toTemplate = (r: TemplateRow): MailTemplate => ({ id: r.id, name: r.name, subject: r.subject, body: r.body, format: mailFormat(r.format), style: styleOf(r.style), updatedAt: vnIso(r.updated_at) });
const SELECT = 'SELECT id, name, subject, body, style, format, updated_at FROM mail_templates';

export async function listMailTemplates(env: Env): Promise<MailTemplate[]> {
  const { results } = await env.DB.prepare(`${SELECT} ORDER BY sort_order, name`).all<TemplateRow>();
  return results.map(toTemplate);
}

async function one(env: Env, id: number): Promise<MailTemplate> {
  const r = await env.DB.prepare(`${SELECT} WHERE id = ?`).bind(id).first<TemplateRow>();
  if (!r) throw notFound('Không tìm thấy mẫu mail.');
  return toTemplate(r);
}

export async function createMailTemplate(env: Env, me: Me, raw: unknown): Promise<MailTemplate> {
  const t = sanitizeCampaign(raw);
  if (await nameTaken(env.DB, 'mail_templates', t.name, null)) throw badRequest('Đã có mẫu cùng tên.');
  const res = await env.DB.prepare(
    `INSERT INTO mail_templates (name, subject, body, style, format, sort_order, created_by)
     VALUES (?, ?, ?, ?, ?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM mail_templates), ?) RETURNING id`,
  )
    .bind(t.name, t.subject, t.body, JSON.stringify(t.style), t.format, Number(me.memberId))
    .first<{ id: number }>();
  await logEvent(env.DB, 'INFO', 'CREATE_MAIL_TEMPLATE', `#${res?.id} "${t.name}"`, me.fullName);
  return one(env, Number(res?.id));
}

export async function updateMailTemplate(env: Env, me: Me, id: number, raw: unknown): Promise<MailTemplate> {
  const t = sanitizeCampaign(raw);
  await one(env, id);
  if (await nameTaken(env.DB, 'mail_templates', t.name, id)) throw badRequest('Đã có mẫu cùng tên.');
  await env.DB.prepare("UPDATE mail_templates SET name = ?, subject = ?, body = ?, style = ?, format = ?, updated_at = datetime('now', '+7 hours') WHERE id = ?")
    .bind(t.name, t.subject, t.body, JSON.stringify(t.style), t.format, id)
    .run();
  await logEvent(env.DB, 'INFO', 'UPDATE_MAIL_TEMPLATE', `#${id} "${t.name}"`, me.fullName);
  return one(env, id);
}

export async function deleteMailTemplate(env: Env, me: Me, id: number): Promise<Ok> {
  const t = await one(env, id);
  await env.DB.prepare('DELETE FROM mail_templates WHERE id = ?').bind(id).run();
  await logEvent(env.DB, 'INFO', 'DELETE_MAIL_TEMPLATE', `#${id} "${t.name}"`, me.fullName);
  return { success: true };
}

/** An HTML body as it will be sent (Plan AY): what the editor previews, what was taken out, how big it is. */
export async function checkMailHtml(env: Env, raw: unknown): Promise<MailHtmlCheck> {
  const html = String(raw ?? '');
  if (html.length > 200_000) throw badRequest('Nội dung quá dài.');
  const ctx = await mailContext(env);
  return checkHtml(html, ctx.base, noticeLine(ctx.club, ctx.contact));
}

/**
 * A Markdown mail written out in HTML (Plan AY, "Chuyển sang HTML"): its frame and
 * content as they are sent today, its {{variables}} kept as written, so it can be
 * changed anywhere from there. The line saying why the reader gets it is left out:
 * it is added when sending.
 */
export async function convertMailToHtml(env: Env, raw: unknown): Promise<{ html: string }> {
  const d = (raw ?? {}) as { body?: unknown; style?: unknown };
  const body = String(d.body ?? '');
  if (body.length > 200_000) throw badRequest('Nội dung quá dài.');
  const ctx = await mailContext(env);
  const compiled = compileMailBody(body, ctx.base);
  const inner = compiled.html.replace(/HBACVAR(\d+)X/g, (_all, i: string) => `{{${compiled.names[Number(i)]}}}`);
  const frame = campaignLayout(inner, ctx.club, ctx.contact, sanitizeMailStyle(d.style), false);
  return {
    html: `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
</head>
<body style="margin:0;padding:24px 12px;background-color:#f1f5f9;">
${frame}
</body>
</html>
`,
  };
}
