import { mediaUrl, type MediaItem, type Me, type Ok, vnIso } from '@hbac/contract';
import { logEvent } from '../db/log';
import type { Env } from '../env';
import { badRequest, notFound } from '../lib/errors';
import { cleanFilename, decodeUpload, mediaKeyFor, sniffImage } from '../lib/image';

/**
 * The media library: upload to R2, list, delete.
 *
 * Bytes go to R2 under a content-addressed key; the `media` table is the
 * index. R2 is written first and the row second, so a failure between the two
 * leaves at worst an unindexed object — never a row pointing at nothing.
 */

interface MediaRow {
  id: number;
  key: string;
  content_type: string;
  size: number;
  original_name: string;
  uploaded_by_name: string;
  created_at: string;
}

const SELECT = `
  SELECT md.id, md.key, md.content_type, md.size, md.original_name, md.created_at, m.full_name AS uploaded_by_name
  FROM media md JOIN members m ON m.id = md.uploaded_by`;

/** Where each page of the public site is named in the library ("used by"). */
const SITE_PAGE_NAMES: Record<string, string> = {
  competition: 'Trang HBAAC',
  about: 'Trang chủ',
  activities: 'Trang chủ',
  recruitment: 'Trang Tuyển thành viên',
};

/** Posts, and pages of the public site, that reference a key. */
async function usage(env: Env, keys: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>(keys.map((k) => [k, []]));
  if (keys.length === 0) return out;
  const [posts, pages] = await env.DB.batch([
    env.DB.prepare('SELECT title, cover_url, body FROM posts'),
    env.DB.prepare('SELECT section, data FROM site_content'),
  ]);
  for (const p of (posts?.results ?? []) as Array<{ title: string; cover_url: string | null; body: string }>) {
    for (const k of keys) {
      if ((p.cover_url ?? '').includes(k) || p.body.includes(k)) out.get(k)!.push(p.title);
    }
  }
  for (const s of (pages?.results ?? []) as Array<{ section: string; data: string }>) {
    for (const k of keys) {
      const name = SITE_PAGE_NAMES[s.section] ?? 'Trang công khai';
      if (s.data.includes(k) && !out.get(k)!.includes(name)) out.get(k)!.push(name);
    }
  }
  return out;
}

function toItem(r: MediaRow, usedBy: string[]): MediaItem {
  return {
    id: r.id,
    key: r.key,
    url: mediaUrl(r.key),
    contentType: r.content_type,
    size: r.size,
    originalName: r.original_name,
    uploadedByName: r.uploaded_by_name,
    createdAt: vnIso(r.created_at),
    usedBy,
  };
}

export async function listMedia(env: Env): Promise<MediaItem[]> {
  const { results } = await env.DB.prepare(`${SELECT} ORDER BY md.id DESC LIMIT 200`).all<MediaRow>();
  const used = await usage(env, results.map((r) => r.key));
  return results.map((r) => toItem(r, used.get(r.key) ?? []));
}

/**
 * One picture into the library (Plan AM: fast). The same bytes uploaded twice
 * are one object and one row (content-addressed), answered at once. Nothing
 * scans the articles here (only the library listing says which use what), the
 * row is read back by the INSERT itself, and the log line waits for the answer.
 */
export async function uploadImage(env: Env, me: Me, data: unknown): Promise<MediaItem> {
  const input = (data ?? {}) as { filename?: unknown; dataBase64?: unknown };
  const bytes = decodeUpload(input.dataBase64);
  const type = sniffImage(bytes);
  if (!type) throw badRequest('Chỉ nhận ảnh JPEG, PNG, WebP hoặc GIF.');

  const key = await mediaKeyFor(bytes, type.ext);
  const existing = await env.DB.prepare(`${SELECT} WHERE md.key = ?`).bind(key).first<MediaRow>();
  if (existing) return toItem(existing, []);

  await env.MEDIA.put(key, bytes, {
    httpMetadata: { contentType: type.mime, cacheControl: 'public, max-age=31536000, immutable' },
  });
  const name = cleanFilename(input.filename);
  const row = await env.DB.prepare(
    `INSERT INTO media (key, content_type, size, original_name, uploaded_by) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (key) DO UPDATE SET key = excluded.key
     RETURNING id, key, content_type, size, original_name, created_at`,
  )
    .bind(key, type.mime, bytes.length, name, Number(me.memberId))
    .first<Omit<MediaRow, 'uploaded_by_name'>>();
  if (!row) throw notFound('Không lưu được ảnh.');

  const log = logEvent(env.DB, 'INFO', 'UPLOAD_MEDIA', `${key} ${bytes.length}B ${name}`, me.fullName).catch(() => undefined);
  if (env.defer) env.defer(log);
  else await log;
  return toItem({ ...row, uploaded_by_name: me.fullName }, []);
}

/**
 * Whether any article (published, draft or scheduled), anyone's unsaved draft
 * or the public site's copy (the HBAAC page's pictures, Plan AN) still shows
 * this picture. One query, no article read into the Worker.
 */
export async function imageInUse(env: Env, key: string): Promise<boolean> {
  const hit = await env.DB.prepare(
    `SELECT 1 FROM posts WHERE instr(body, ?1) > 0 OR instr(COALESCE(cover_url, ''), ?1) > 0
     UNION ALL SELECT 1 FROM post_drafts WHERE instr(data, ?1) > 0
     UNION ALL SELECT 1 FROM site_content WHERE instr(data, ?1) > 0 LIMIT 1`,
  )
    .bind(key)
    .first();
  return Boolean(hit);
}

/** The library pictures an article's text and cover point at. */
export function imageKeysIn(...texts: Array<string | null | undefined>): string[] {
  const out = new Set<string>();
  for (const t of texts) for (const m of (t ?? '').matchAll(/img\/[0-9a-f]{32}\.(?:jpg|png|webp|gif)/g)) out.add(m[0]);
  return [...out];
}

/**
 * Pictures an article stopped using (edited out, or the article deleted): each
 * file goes once nothing else needs it, neither the library nor another article
 * or draft. Never throws; runs after the answer.
 */
export function releaseImages(env: Env, keys: string[]): void {
  if (keys.length === 0) return;
  const work = (async () => {
    for (const key of keys) {
      const listed = await env.DB.prepare('SELECT 1 FROM media WHERE key = ?').bind(key).first();
      if (!listed && !(await imageInUse(env, key))) await env.MEDIA.delete(key);
    }
  })().catch((e) => console.warn('release images failed:', e instanceof Error ? e.message : e));
  env.defer?.(work);
}

/**
 * Deleting from the library (Plan AM): the picture leaves the library at once.
 * Articles are independent of it: an article that uses the picture keeps it
 * (its file stays, as the article's own copy) and only a picture nobody uses
 * is removed for good.
 */
export async function deleteMedia(env: Env, me: Me, id: number): Promise<Ok> {
  const row = await env.DB.prepare(`${SELECT} WHERE md.id = ?`).bind(id).first<MediaRow>();
  if (!row) throw notFound('Không tìm thấy ảnh.');

  await env.DB.prepare('DELETE FROM media WHERE id = ?').bind(id).run();
  const kept = await imageInUse(env, row.key);
  if (!kept) await env.MEDIA.delete(row.key);
  await logEvent(env.DB, 'INFO', 'DELETE_MEDIA', `${row.key} ${row.original_name}${kept ? ' (gỡ khỏi thư viện, bài vẫn giữ ảnh)' : ''}`, me.fullName);
  return { success: true };
}
