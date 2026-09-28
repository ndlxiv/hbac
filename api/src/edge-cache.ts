/**
 * The edge cache for anonymous reads (Plan AE 2.1): Cloudflare's Cache API
 * (`caches.default`, per data centre) in front of the public JSON actions,
 * the public pages seo.ts writes and uploaded images. A landing view used to
 * cost 3 D1 queries and an article view a slug lookup, every time.
 *
 * Rules, all enforced here:
 * - GET only, and never a request carrying Authorization: a member's own
 *   answer must never be stored where anyone else could be served it.
 * - Only 200 answers are kept. A draft stays a 404 for everyone, uncached.
 * - The browser keeps the Cache-Control the handler chose; only the stored
 *   copy carries the edge lifetime.
 *
 * The trade: an article edited or published shows at the edge within `ttl`
 * seconds (60 for pages and data). Purging is per data centre only, so a
 * short lifetime is simpler than chasing every copy.
 */

const ORIGINAL = 'X-Origin-Cache-Control';

/** Whether this request may be answered from, or stored in, the shared cache. */
export function cacheable(req: Request): boolean {
  return req.method === 'GET' && !req.headers.has('Authorization');
}

export interface EdgeCacheOptions {
  /** Seconds the stored copy lives. */
  ttl: number;
  /** Extra key material, e.g. the build a page's HTML belongs to. */
  variant?: string;
  /** Finishes the store after answering (ctx.waitUntil). */
  defer?: (work: Promise<unknown>) => void;
  /** The Cache API; `caches.default` in a Worker, absent in plain Node tests. */
  cache?: Cache | null;
}

const defaultCache = (): Cache | null => (typeof caches !== 'undefined' ? (caches as unknown as { default: Cache }).default : null);

function keyFor(req: Request, variant?: string): Request {
  const url = new URL(req.url);
  if (variant) url.searchParams.set('__v', variant);
  return new Request(url.toString(), { method: 'GET' });
}

/** Answers from the edge when it can, otherwise runs `produce` and stores a 200 for `ttl` seconds. */
export async function edgeCached(req: Request, opts: EdgeCacheOptions, produce: () => Promise<Response>): Promise<Response> {
  const cache = opts.cache === undefined ? defaultCache() : opts.cache;
  if (!cache || !cacheable(req)) return produce();
  const key = keyFor(req, opts.variant);

  const hit = await cache.match(key).catch(() => undefined);
  if (hit) {
    const out = new Response(hit.body, hit);
    const original = out.headers.get(ORIGINAL);
    out.headers.delete(ORIGINAL);
    if (original) out.headers.set('Cache-Control', original);
    else out.headers.delete('Cache-Control');
    out.headers.set('X-Edge-Cache', 'HIT');
    return out;
  }

  const res = await produce();
  if (res.status !== 200 || res.headers.has('Set-Cookie')) return res;
  const stored = new Response(res.clone().body, res);
  const original = res.headers.get('Cache-Control');
  if (original) stored.headers.set(ORIGINAL, original);
  stored.headers.set('Cache-Control', `public, max-age=${opts.ttl}`);
  const put = cache.put(key, stored).catch(() => undefined);
  if (opts.defer) opts.defer(put);
  else await put;
  const out = new Response(res.body, res);
  out.headers.set('X-Edge-Cache', 'MISS');
  return out;
}
