import { AVATAR_KEY_PATTERN, AVATAR_PATH_PREFIX, MEDIA_KEY_PATTERN, MEDIA_PATH_PREFIX } from '@hbac/contract';
import type { Env } from './env';

/**
 * GET /api/public/media/<key> (article images) and /api/public/avatars/<key>
 * (member pictures, Plan AA): the public routes that are not contract actions,
 * because they return bytes rather than JSON.
 *
 * It reads R2 and NOTHING else: no D1, so it cannot become a path from an
 * anonymous visitor to member data. A test holds this file to that.
 *
 * Only keys of the exact content-addressed shape are served. Since a key is a
 * hash of the bytes, the object behind a URL never changes, which is what
 * makes the year-long immutable cache safe.
 */
const FOREVER = 'public, max-age=31536000, immutable';

export const serveMedia = (env: Env, request: Request) => serveKey(env, request, MEDIA_PATH_PREFIX, MEDIA_KEY_PATTERN, FOREVER);

/**
 * Each prefix serves only its own folder: an avatar address never reaches an
 * article image or a receipt. A removed picture is deleted from R2, so browsers
 * keep an avatar a day rather than a year.
 */
export const serveAvatar = (env: Env, request: Request) =>
  serveKey(env, request, AVATAR_PATH_PREFIX, AVATAR_KEY_PATTERN, 'public, max-age=86400');

async function serveKey(env: Env, request: Request, prefix: string, pattern: RegExp, cacheControl: string): Promise<Response> {
  const url = new URL(request.url);
  const key = decodeURIComponent(url.pathname.slice(prefix.length));
  if (!pattern.test(key)) return new Response('Not found', { status: 404 });

  const etag = request.headers.get('If-None-Match');
  const object = await env.MEDIA.get(key, etag ? { onlyIf: { etagDoesNotMatch: etag.replace(/"/g, '') } } : undefined);
  if (!object) return new Response('Not found', { status: 404 });

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('ETag', object.httpEtag);
  headers.set('Cache-Control', cacheControl);
  // The type came from sniffing the bytes at upload; never let a browser
  // second-guess it into something executable.
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Content-Security-Policy', "default-src 'none'; sandbox");

  // onlyIf matched the client's copy: R2 returns metadata without a body.
  if (!('body' in object) || !object.body) return new Response(null, { status: 304, headers });
  if (request.method === 'HEAD') return new Response(null, { status: 200, headers });
  return new Response(object.body, { status: 200, headers });
}
