import { vnIso, type Me, type PostCategory, type PostDraftData, type ServerPostDraft } from '@hbac/contract';
import type { Env } from '../env';
import { badRequest, notFound } from '../lib/errors';

/**
 * The editor's working copy, saved on the server as the author types (Plan Z),
 * so another device picks up where they left off. One per article per author:
 * every statement is scoped by member_id. Never read by a public handler, and
 * it never changes the article itself: that is still Lưu nháp / Cập nhật.
 */

const CATEGORIES: readonly PostCategory[] = ['tin-tuc', 'thong-bao', 'su-kien'];
/** Generous caps: a draft may be unfinished, but it may not be a dump. */
const MAX = { title: 300, slug: 120, excerpt: 1000, body: 200_000, coverUrl: 2000 };

/** 'new' (not saved yet) or a post id. */
export function sanitizePostKey(raw: unknown): string {
  const key = String(raw ?? '').trim();
  if (key === 'new' || /^[1-9]\d{0,9}$/.test(key)) return key;
  throw badRequest('Bản nháp không hợp lệ.');
}

export function sanitizeDraft(raw: unknown): PostDraftData {
  const d = (raw ?? {}) as Record<string, unknown>;
  const text = (k: keyof typeof MAX) => String(d[k] ?? '').slice(0, MAX[k]);
  const category = CATEGORIES.includes(d.category as PostCategory) ? (d.category as PostCategory) : 'tin-tuc';
  return { title: text('title'), slug: text('slug'), excerpt: text('excerpt'), body: text('body'), coverUrl: text('coverUrl'), category };
}

async function mustExist(env: Env, key: string): Promise<void> {
  if (key === 'new') return;
  const row = await env.DB.prepare('SELECT id FROM posts WHERE id = ?').bind(Number(key)).first();
  if (!row) throw notFound('Không tìm thấy bài viết.');
}

export async function getPostDraft(env: Env, actor: Me, rawKey: unknown): Promise<ServerPostDraft | null> {
  const key = sanitizePostKey(rawKey);
  const row = await env.DB.prepare('SELECT data, saved_at FROM post_drafts WHERE post_key = ? AND member_id = ?')
    .bind(key, Number(actor.memberId))
    .first<{ data: string; saved_at: string }>();
  if (!row) return null;
  try {
    return { data: sanitizeDraft(JSON.parse(row.data)), savedAt: vnIso(row.saved_at) };
  } catch {
    return null;
  }
}

export async function savePostDraft(env: Env, actor: Me, rawKey: unknown, raw: unknown): Promise<{ savedAt: string }> {
  const key = sanitizePostKey(rawKey);
  await mustExist(env, key);
  const data = JSON.stringify(sanitizeDraft(raw));
  const row = await env.DB.prepare(
    `INSERT INTO post_drafts (post_key, member_id, data) VALUES (?, ?, ?)
     ON CONFLICT (post_key, member_id) DO UPDATE SET data = excluded.data, saved_at = datetime('now', '+7 hours')
     RETURNING saved_at`,
  ).bind(key, Number(actor.memberId), data).first<{ saved_at: string }>();
  return { savedAt: vnIso(row?.saved_at ?? '') ?? '' };
}

export async function deletePostDraft(env: Env, actor: Me, rawKey: unknown): Promise<{ success: true }> {
  const key = sanitizePostKey(rawKey);
  await env.DB.prepare('DELETE FROM post_drafts WHERE post_key = ? AND member_id = ?').bind(key, Number(actor.memberId)).run();
  return { success: true };
}
