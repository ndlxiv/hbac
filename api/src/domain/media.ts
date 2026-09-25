import { mediaUrl, type MediaItem, type Me, type Ok } from '@hbac/contract';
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
    createdAt: `${r.created_at.replace(' ', 'T')}Z`,
    usedBy,
  };
}

export async function listMedia(env: Env): Promise<MediaItem[]> {
  const { results } = await env.DB.prepare(`${SELECT} ORDER BY md.id DESC LIMIT 200`).all<MediaRow>();
  const used = await usage(env, results.map((r) => r.key));
  return results.map((r) => toItem(r, used.get(r.key) ?? []));
}

export async function uploadImage(env: Env, me: Me, data: unknown): Promise<MediaItem> {
  const input = (data ?? {}) as { filename?: unknown; dataBase64?: unknown };
  const bytes = decodeUpload(input.dataBase64);
  const type = sniffImage(bytes);
  if (!type) throw badRequest('Chỉ nhận ảnh JPEG, PNG, WebP hoặc GIF.');

  const key = await mediaKeyFor(bytes, type.ext);
  const existing = await env.DB.prepare(`${SELECT} WHERE md.key = ?`).bind(key).first<MediaRow>();
  if (existing) return toItem(existing, (await usage(env, [key])).get(key) ?? []);

  await env.MEDIA.put(key, bytes, {
    httpMetadata: { contentType: type.mime, cacheControl: 'public, max-age=31536000, immutable' },
  });
  const name = cleanFilename(input.filename);
  await env.DB.prepare(
    'INSERT OR IGNORE INTO media (key, content_type, size, original_name, uploaded_by) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(key, type.mime, bytes.length, name, Number(me.memberId))
    .run();

  await logEvent(env.DB, 'INFO', 'UPLOAD_MEDIA', `${key} ${bytes.length}B ${name}`, me.fullName);
  const row = await env.DB.prepare(`${SELECT} WHERE md.key = ?`).bind(key).first<MediaRow>();
  if (!row) throw notFound('Không lưu được ảnh.');
  return toItem(row, []);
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
