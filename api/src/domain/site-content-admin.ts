import { SITE_SECTIONS, type Me, type SiteContent, type SiteContentForEdit, type SiteSection, vnIso } from '@hbac/contract';
import { logEvent } from '../db/log';
import type { Env } from '../env';
import { badRequest } from '../lib/errors';
import { getSiteContent, sanitizeSection } from './site-content';

/**
 * Editing the public site copy (permission site.manage).
 *
 * Kept out of site-content.ts because it names who edited what — member data
 * that must never share a file with the anonymous read.
 */

export async function getSiteContentForEdit(env: Env): Promise<SiteContentForEdit> {
  const [content, { results }] = await Promise.all([
    getSiteContent(env),
    env.DB.prepare(
      `SELECT sc.section, sc.updated_at, m.full_name
       FROM site_content sc LEFT JOIN members m ON m.id = sc.updated_by`,
    ).all<{ section: SiteSection; updated_at: string; full_name: string | null }>(),
  ]);
  const updated = Object.fromEntries(SITE_SECTIONS.map((s) => [s, null])) as SiteContentForEdit['updated'];
  for (const r of results) {
    if (SITE_SECTIONS.includes(r.section)) updated[r.section] = { by: r.full_name, at: vnIso(r.updated_at) };
  }
  return { content, updated };
}

export async function updateSiteContent(env: Env, me: Me, section: unknown, data: unknown): Promise<SiteContent> {
  const s = String(section) as SiteSection;
  if (!SITE_SECTIONS.includes(s)) throw badRequest('Mục nội dung không tồn tại.');
  const clean = sanitizeSection(s, data);

  await env.DB.prepare(
    `INSERT INTO site_content (section, data, updated_by, updated_at) VALUES (?, ?, ?, datetime('now', '+7 hours'))
     ON CONFLICT(section) DO UPDATE SET data = excluded.data, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
  )
    .bind(s, JSON.stringify(clean), Number(me.memberId))
    .run();

  const detail = s === 'recruitment' ? `recruitment (${(clean as SiteContent['recruitment']).enabled ? 'BẬT' : 'TẮT'})` : s;
  await logEvent(env.DB, 'INFO', 'UPDATE_SITE_CONTENT', detail, me.fullName);
  return getSiteContent(env);
}
