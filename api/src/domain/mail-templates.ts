import type { MailTemplate, Me, Ok } from '@hbac/contract';
import { vnIso } from '@hbac/contract';
import { logEvent } from '../db/log';
import { nameTaken } from '../db/names';
import type { Env } from '../env';
import { badRequest, notFound } from '../lib/errors';
import { sanitizeCampaign, styleOf } from './campaigns';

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
  updated_at: string;
}

const toTemplate = (r: TemplateRow): MailTemplate => ({ id: r.id, name: r.name, subject: r.subject, body: r.body, style: styleOf(r.style), updatedAt: vnIso(r.updated_at) });
const SELECT = 'SELECT id, name, subject, body, style, updated_at FROM mail_templates';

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
    `INSERT INTO mail_templates (name, subject, body, style, sort_order, created_by)
     VALUES (?, ?, ?, ?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM mail_templates), ?) RETURNING id`,
  )
    .bind(t.name, t.subject, t.body, JSON.stringify(t.style), Number(me.memberId))
    .first<{ id: number }>();
  await logEvent(env.DB, 'INFO', 'CREATE_MAIL_TEMPLATE', `#${res?.id} "${t.name}"`, me.fullName);
  return one(env, Number(res?.id));
}

export async function updateMailTemplate(env: Env, me: Me, id: number, raw: unknown): Promise<MailTemplate> {
  const t = sanitizeCampaign(raw);
  await one(env, id);
  if (await nameTaken(env.DB, 'mail_templates', t.name, id)) throw badRequest('Đã có mẫu cùng tên.');
  await env.DB.prepare("UPDATE mail_templates SET name = ?, subject = ?, body = ?, style = ?, updated_at = datetime('now', '+7 hours') WHERE id = ?")
    .bind(t.name, t.subject, t.body, JSON.stringify(t.style), id)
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
