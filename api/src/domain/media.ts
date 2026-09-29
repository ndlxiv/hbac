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

/** Posts that reference a key, as cover or anywhere in the body. */
async function usage(env: Env, keys: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>(keys.map((k) => [k, []]));
  if (keys.length === 0) return out;
  const { results } = await env.DB.prepare('SELECT title, cover_url, body FROM posts').all<{
    title: string;
    cover_url: string | null;
    body: string;
  }>();
  for (const p of results) {
    for (const k of keys) {
      if ((p.cover_url ?? '').includes(k) || p.body.includes(k)) out.get(k)!.push(p.title);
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

export async function deleteMedia(env: Env, me: Me, id: number): Promise<Ok> {
  const row = await env.DB.prepare(`${SELECT} WHERE md.id = ?`).bind(id).first<MediaRow>();
  if (!row) throw notFound('Không tìm thấy ảnh.');

  // A published article with a hole where its picture was is worse than a
  // stray file, so an image in use cannot be deleted.
  const usedBy = (await usage(env, [row.key])).get(row.key) ?? [];
  if (usedBy.length > 0) throw badRequest(`Ảnh đang được dùng trong: ${usedBy.join(', ')}. Gỡ khỏi bài trước khi xoá.`);

  await env.MEDIA.delete(row.key);
  await env.DB.prepare('DELETE FROM media WHERE id = ?').bind(id).run();
  await logEvent(env.DB, 'INFO', 'DELETE_MEDIA', `${row.key} ${row.original_name}`, me.fullName);
  return { success: true };
}
