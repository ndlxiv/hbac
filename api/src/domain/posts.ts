import type {
  AdminPost, Member, PostCategory, PostInput, PostListResult, PublicPost, PublicPostDetail,
} from '@hbac/contract';
import { logEvent } from '../db/log';
import type { Env } from '../env';
import { postPublished } from './events';
import { imageKeysIn, releaseImages } from './media';
import { MEDIA_KEY_PATTERN, MEDIA_PATH_PREFIX, vnIso, vnStamp } from '@hbac/contract';
import { badRequest, notFound, fieldError } from '../lib/errors';

/**
 * Articles for the public site.
 *
 * `posts` is the only table an unauthenticated request may read, and the
 * public-facing selects below are written to make that visible: they name
 * their columns explicitly and join to `members` for nothing but a display
 * name. No query here can widen into member emails or bank details.
 */

const MAX_LIMIT = 50;

interface PostRow {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  cover_url: string | null;
  category: PostCategory;
  status: 'DRAFT' | 'PUBLISHED';
  published_at: string | null;
  author_name: string;
}

/** Only ever the author's display name — never their id or email. */
const PUBLIC_COLUMNS = `
  p.slug, p.title, p.excerpt, p.cover_url, p.category, p.published_at,
  m.full_name AS author_name`;

function toPublic(r: PostRow): PublicPost {
  return {
    slug: r.slug,
    title: r.title,
    excerpt: r.excerpt,
    coverUrl: r.cover_url,
    category: r.category,
    publishedAt: r.published_at ?? '',
    authorName: r.author_name,
  };
}

export async function listPublishedPosts(
  env: Env,
  filter: { category?: PostCategory; limit?: number; offset?: number } = {},
): Promise<PostListResult> {
  // Clamped so an anonymous caller cannot ask for the whole table; the public
  // endpoint is the one place with no rate limit in front of it.
  const limit = Math.min(Math.max(Number(filter.limit) || 9, 1), MAX_LIMIT);
  const offset = Math.max(Number(filter.offset) || 0, 0);

  const byCategory = filter.category ? 'AND p.category = ?' : '';
  const binds = filter.category ? [filter.category] : [];

  const [rows, count] = await env.DB.batch<any>([
    env.DB.prepare(`
      SELECT ${PUBLIC_COLUMNS}
      FROM posts p JOIN members m ON m.id = p.author_id
      WHERE p.status = 'PUBLISHED' ${byCategory}
      ORDER BY p.published_at DESC, p.id DESC
      LIMIT ? OFFSET ?`).bind(...binds, limit, offset),
    env.DB.prepare(`
      SELECT COUNT(*) AS n FROM posts p
      WHERE p.status = 'PUBLISHED' ${byCategory}`).bind(...binds),
  ]);

  return {
    posts: (rows?.results ?? []).map(toPublic),
    total: Number(count?.results?.[0]?.n ?? 0),
  };
}

export async function getPublishedPost(env: Env, slug: string): Promise<PublicPostDetail> {
  const row = await env.DB.prepare(`
    SELECT ${PUBLIC_COLUMNS}, p.body
    FROM posts p JOIN members m ON m.id = p.author_id
    WHERE p.slug = ? AND p.status = 'PUBLISHED'`).bind(String(slug)).first<PostRow>();

  // A draft must 404 exactly like a missing article: distinguishing them would
  // tell an anonymous visitor that an unpublished piece exists at that slug.
  if (!row) throw notFound('Không tìm thấy bài viết.');

  return { ...toPublic(row), body: row.body };
}

// --- Admin -----------------------------------------------------------------

const ADMIN_SELECT = `
  p.id, p.public_id, p.slug, p.title, p.excerpt, p.body, p.cover_url, p.category, p.status,
  p.published_at, p.scheduled_at, m.full_name AS author_name`;

/** The editor also sees when a draft is due to go public (Plan Z). */
interface AdminRow extends PostRow {
  public_id: string;
  scheduled_at: string | null;
}

function toAdmin(r: AdminRow): AdminPost {
  return { ...toPublic(r), id: r.id, publicId: r.public_id, body: r.body, status: r.status, ...(r.scheduled_at ? { scheduledAt: vnIso(r.scheduled_at) } : {}) };
}

export async function listAllPosts(env: Env): Promise<AdminPost[]> {
  const { results } = await env.DB.prepare(`
    SELECT ${ADMIN_SELECT}
    FROM posts p JOIN members m ON m.id = p.author_id
    ORDER BY COALESCE(p.published_at, p.created_at) DESC, p.id DESC
    LIMIT 200`).all<AdminRow>();
  return results.map(toAdmin);
}

export async function getPostForEdit(env: Env, postId: number): Promise<AdminPost> {
  const row = await env.DB.prepare(`
    SELECT ${ADMIN_SELECT}
    FROM posts p JOIN members m ON m.id = p.author_id
    WHERE p.id = ?`).bind(postId).first<AdminRow>();
  if (!row) throw notFound('Không tìm thấy bài viết.');
  return toAdmin(row);
}

/** Vietnamese-aware slug: strips diacritics so URLs stay ASCII. */
export function slugify(input: string): string {
  return String(input ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

const CATEGORIES: PostCategory[] = ['tin-tuc', 'thong-bao', 'su-kien'];

/**
 * Accepts a cover image URL, or throws with a reason someone can act on.
 *
 * Only https: — the page is served over https, so an http: image is blocked as
 * mixed content and the author would see a silent breakage with no clue why.
 *
 * Google Drive gets special handling: the link people copy from the share
 * dialog points at an HTML viewer page, not the image bytes, so it can never
 * render in an <img>. Rewriting it is far kinder than letting them paste the
 * obvious thing and get a broken picture.
 */
export function normaliseCoverUrl(raw: string): string | null {
  const url = String(raw ?? '').trim();
  if (!url) return null;

  // An image uploaded to our own storage: a same-origin path, not a URL.
  if (url.startsWith(MEDIA_PATH_PREFIX)) {
    if (!MEDIA_KEY_PATTERN.test(url.slice(MEDIA_PATH_PREFIX.length))) throw fieldError('coverUrl', 'Liên kết ảnh đã tải lên không hợp lệ.');
    return url;
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw fieldError('coverUrl', 'Liên kết ảnh không hợp lệ. Dán URL đầy đủ, bắt đầu bằng https://');
  }

  if (parsed.protocol !== 'https:') {
    throw fieldError('coverUrl', 'Liên kết ảnh phải bắt đầu bằng https://. Ảnh http:// sẽ bị trình duyệt chặn.');
  }

  if (parsed.hostname === 'drive.google.com') {
    // https://drive.google.com/file/d/<ID>/view → the direct image endpoint
    const fromPath = parsed.pathname.match(/^\/file\/d\/([^/]+)/);
    if (fromPath?.[1]) return `https://lh3.googleusercontent.com/d/${fromPath[1]}`;

    // https://drive.google.com/open?id=<ID> and ?export=view&id=<ID>
    const fromQuery = parsed.searchParams.get('id');
    if (fromQuery) return `https://lh3.googleusercontent.com/d/${fromQuery}`;
  }

  return url;
}

function validate(data: PostInput) {
  const title = String(data?.title ?? '').trim();
  if (!title) throw fieldError('title', 'Thiếu tiêu đề.');

  const body = String(data?.body ?? '').trim();
  if (!body) throw fieldError('body', 'Thiếu nội dung.');

  const category = CATEGORIES.includes(data?.category) ? data.category : 'tin-tuc';

  // Fall back to the title so an author never has to think about URLs.
  const slug = slugify(data?.slug || title);
  if (!slug) throw fieldError('slug', 'Không tạo được đường dẫn từ tiêu đề.');

  return {
    title,
    body,
    category,
    slug,
    excerpt: String(data?.excerpt ?? '').trim().slice(0, 400),
    coverUrl: normaliseCoverUrl(String(data?.coverUrl ?? '')),
  };
}

export async function createPost(env: Env, actor: Member, data: PostInput) {
  const v = validate(data);
  let result: D1Result;
  try {
    result = await env.DB.prepare(
      `INSERT INTO posts (slug, title, excerpt, body, cover_url, category, author_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).bind(v.slug, v.title, v.excerpt, v.body, v.coverUrl, v.category, Number(actor.memberId)).run();
  } catch (e) {
    if (String(e).includes('UNIQUE')) throw fieldError('slug', `Đường dẫn "${v.slug}" đã được dùng cho bài khác.`);
    throw e;
  }

  await logEvent(env.DB, 'INFO', 'CREATE_POST', `${v.slug}: ${v.title}`, actor.fullName);
  const id = Number(result.meta.last_row_id);
  const row = await env.DB.prepare('SELECT public_id FROM posts WHERE id = ?').bind(id).first<{ public_id: string }>();
  return { id, publicId: row!.public_id, slug: v.slug };
}

export async function updatePost(env: Env, actor: Member, postId: number, data: PostInput) {
  const v = validate(data);
  // What the article showed before: pictures it no longer uses are let go once nothing needs them (Plan AM).
  const before = await env.DB.prepare('SELECT body, cover_url, public_id FROM posts WHERE id = ?').bind(postId).first<{ body: string; cover_url: string | null; public_id: string }>();
  try {
    const res = await env.DB.prepare(
      `UPDATE posts SET slug = ?, title = ?, excerpt = ?, body = ?, cover_url = ?, category = ?,
              updated_at = datetime('now', '+7 hours')
       WHERE id = ?`,
    ).bind(v.slug, v.title, v.excerpt, v.body, v.coverUrl, v.category, postId).run();
    if (res.meta.changes === 0) throw notFound('Không tìm thấy bài viết.');
  } catch (e) {
    if (String(e).includes('UNIQUE')) throw fieldError('slug', `Đường dẫn "${v.slug}" đã được dùng cho bài khác.`);
    throw e;
  }

  await logEvent(env.DB, 'INFO', 'UPDATE_POST', `${v.slug}: ${v.title}`, actor.fullName);
  const now = new Set(imageKeysIn(v.body, v.coverUrl));
  releaseImages(env, imageKeysIn(before?.body, before?.cover_url).filter((k) => !now.has(k)));
  // The address as stored (Plan AM): the editor's "Đã đăng" dialog links straight to it.
  return { id: postId, publicId: before!.public_id, slug: v.slug };
}

export async function setPostStatus(env: Env, actor: Member, postId: number, published: boolean) {
  // published_at is set on FIRST publish only (COALESCE): re-publishing after
  // an edit should not reshuffle the article to the top of the list.
  // Publishing or unpublishing by hand cancels any schedule (Plan Z).
  const res = published
    ? await env.DB.prepare(
        `UPDATE posts SET status = 'PUBLISHED', scheduled_at = NULL,
                published_at = COALESCE(published_at, datetime('now', '+7 hours')),
                updated_at = datetime('now', '+7 hours')
         WHERE id = ?`,
      ).bind(postId).run()
    : await env.DB.prepare(
        `UPDATE posts SET status = 'DRAFT', scheduled_at = NULL, updated_at = datetime('now', '+7 hours') WHERE id = ?`,
      ).bind(postId).run();

  if (res.meta.changes === 0) throw notFound('Không tìm thấy bài viết.');

  await logEvent(env.DB, 'INFO', published ? 'PUBLISH_POST' : 'UNPUBLISH_POST', `#${postId}`, actor.fullName);
  return { success: true as const };
}

export async function deletePost(env: Env, actor: Member, postId: number) {
  const post = await env.DB.prepare('SELECT slug, title, body, cover_url FROM posts WHERE id = ?').bind(postId).first<{ slug: string; title: string; body: string; cover_url: string | null }>();
  if (!post) throw notFound('Không tìm thấy bài viết.');

  await env.DB.batch([
    env.DB.prepare('DELETE FROM posts WHERE id = ?').bind(postId),
    // Anyone's working copy of it goes too.
    env.DB.prepare('DELETE FROM post_drafts WHERE post_key = ?').bind(String(postId)),
  ]);
  // The title goes in the log because the row is gone: without it the entry
  // would say only that something numbered 12 was deleted.
  await logEvent(env.DB, 'WARN', 'DELETE_POST', `${post.slug}: ${post.title}`, actor.fullName);
  // Its pictures go too, unless the library or another article still has them (Plan AM).
  releaseImages(env, imageKeysIn(post.body, post.cover_url));
  return { success: true as const };
}

// --- Scheduled publishing (Plan Z) -------------------------------------------

/**
 * "2026-09-30T08:00" (Vietnam wall clock, on the hour, from the editor) as the
 * stored "2026-09-30 08:00:00", or why not: it must be on the hour (the cron
 * runs hourly), in the future, and within a year.
 */
export function parseScheduleAt(input: unknown, nowStamp: string): { at: string } | { problem: string } {
  const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):00(?::00)?$/.exec(String(input ?? '').trim());
  if (!m) return { problem: 'Chọn ngày và giờ đăng (theo giờ tròn).' };
  const [, day, hour] = m;
  if (Number(hour) > 23 || Number.isNaN(Date.parse(`${day}T00:00:00Z`))) return { problem: 'Ngày giờ không hợp lệ.' };
  const at = `${day} ${hour}:00:00`;
  if (at <= nowStamp) return { problem: 'Giờ đăng phải ở sau bây giờ.' };
  const limit = `${Number(nowStamp.slice(0, 4)) + 1}${nowStamp.slice(4)}`;
  if (at > limit) return { problem: 'Chỉ hẹn trong vòng một năm.' };
  return { at };
}

export async function schedulePost(env: Env, actor: Member, postId: number, at: unknown) {
  const post = await env.DB.prepare('SELECT status, title FROM posts WHERE id = ?').bind(postId).first<{ status: string; title: string }>();
  if (!post) throw notFound('Không tìm thấy bài viết.');
  if (at === null || at === undefined || at === '') {
    await env.DB.prepare("UPDATE posts SET scheduled_at = NULL, updated_at = datetime('now', '+7 hours') WHERE id = ?").bind(postId).run();
    await logEvent(env.DB, 'INFO', 'UNSCHEDULE_POST', `#${postId}`, actor.fullName);
    return { success: true as const };
  }
  if (post.status === 'PUBLISHED') throw badRequest('Bài đã đăng rồi.');
  const r = parseScheduleAt(at, vnStamp(Date.now()));
  if ('problem' in r) throw badRequest(r.problem);
  await env.DB.prepare("UPDATE posts SET scheduled_at = ?, updated_at = datetime('now', '+7 hours') WHERE id = ?").bind(r.at, postId).run();
  await logEvent(env.DB, 'INFO', 'SCHEDULE_POST', `#${postId} ${r.at}`, actor.fullName);
  return { success: true as const };
}

/** Publishes every draft whose hour has come; the hourly cron calls it. Returns how many. */
export async function publishDuePosts(env: Env): Promise<number> {
  const { results } = await env.DB.prepare(
    `UPDATE posts SET status = 'PUBLISHED', published_at = COALESCE(published_at, scheduled_at), scheduled_at = NULL,
            updated_at = datetime('now', '+7 hours')
     WHERE status = 'DRAFT' AND scheduled_at IS NOT NULL AND scheduled_at <= datetime('now', '+7 hours')
     RETURNING title, slug, author_id`,
  ).all<{ title: string; slug: string; author_id: number }>();
  const n = results.length;
  if (n > 0) await logEvent(env.DB, 'INFO', 'PUBLISH_SCHEDULED', `${n} bài`);
  // Plan CN 2: each author is told their article went up (never failing the job).
  for (const p of results) await postPublished(env, { title: p.title, slug: p.slug, authorId: p.author_id });
  return n;
}

