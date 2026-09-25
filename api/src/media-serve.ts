import { MEDIA_KEY_PATTERN, MEDIA_PATH_PREFIX } from '@hbac/contract';
import type { Env } from './env';

/**
 * GET /api/public/media/<key> — the one public route that is not a contract
 * action, because it returns bytes rather than JSON.
 *
 * It reads R2 and NOTHING else: no D1, so it cannot become a path from an
 * anonymous visitor to member data. A test holds this file to that.
 *
 * Only keys of the exact content-addressed shape are served. Since a key is a
 * hash of the bytes, the object behind a URL never changes, which is what
 * makes the year-long immutable cache safe.
 */
export async function serveMedia(env: Env, request: Request): Promise<Response> {
  const url = new URL(request.url);
  const key = decodeURIComponent(url.pathname.slice(MEDIA_PATH_PREFIX.length));
  if (!MEDIA_KEY_PATTERN.test(key)) return new Response('Not found', { status: 404 });

  const etag = request.headers.get('If-None-Match');
  const object = await env.MEDIA.get(key, etag ? { onlyIf: { etagDoesNotMatch: etag.replace(/"/g, '') } } : undefined);
  if (!object) return new Response('Not found', { status: 404 });

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('ETag', object.httpEtag);
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  // The type came from sniffing the bytes at upload; never let a browser
  // second-guess it into something executable.
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Content-Security-Policy', "default-src 'none'; sandbox");

  // onlyIf matched the client's copy: R2 returns metadata without a body.
  if (!('body' in object) || !object.body) return new Response(null, { status: 304, headers });
  if (request.method === 'HEAD') return new Response(null, { status: 200, headers });
  return new Response(object.body, { status: 200, headers });
}
