/**
 * One address per page, for search engines and for sessions.
 *
 *   http://…      → https://…, always, on production and staging (never in local development).
 *   www.<domain>  → <domain>, always.
 *   any other host (the old *.workers.dev address) → CANONICAL_ORIGIN, once
 *   that variable is set in wrangler.toml. Unset, nothing is redirected, so
 *   deploying this before the custom domain is live cannot break the site.
 *
 * Only page visits move. /api/* is never redirected: a tab still open on the
 * old address keeps working, and a 301 would turn its POSTs into GETs.
 */
export function hostRedirect(url: URL, method: string, canonicalOrigin?: string): string | null {
  if (method !== 'GET' && method !== 'HEAD') return null;
  if (url.pathname.startsWith('/api/')) return null;
  if (isLocal(url.hostname)) return null;

  const rest = `${url.pathname}${url.search}`;
  if (url.protocol === 'http:') {
    const host = url.hostname.startsWith('www.') ? url.hostname.slice(4) : url.hostname;
    return `https://${host}${rest}`;
  }
  if (url.hostname.startsWith('www.')) return `${url.protocol}//${url.hostname.slice(4)}${url.port ? `:${url.port}` : ''}${rest}`;

  if (!canonicalOrigin) return null;
  let canonical: URL;
  try {
    canonical = new URL(canonicalOrigin);
  } catch {
    return null;
  }
  return url.host === canonical.host ? null : `${canonical.origin}${rest}`;
}

function isLocal(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname.endsWith('.localhost');
}

/**
 * HSTS: once a browser has seen the site over https it never uses plain http
 * for it again, not even for the first request of a typed address. A year, and
 * every subdomain (all of them are served by Cloudflare over https). Not
 * preloaded: that list is hard to leave. To withdraw it, send max-age=0 for a
 * while before removing the header.
 */
export const HSTS = 'max-age=31536000; includeSubDomains';

/**
 * The response with HSTS added, when it went out over https. A WebSocket
 * upgrade (101) is left exactly as it is: copying it would drop the socket.
 */
export function withHsts(res: Response, url: URL): Response {
  if (url.protocol !== 'https:' || res.status === 101 || isLocal(url.hostname)) return res;
  if (res.headers.get('Strict-Transport-Security') === HSTS) return res;
  const out = new Response(res.body, res);
  out.headers.set('Strict-Transport-Security', HSTS);
  return out;
}
