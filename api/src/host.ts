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
/**
 * Headers every answer carries (28/11/2026). The page's CSP is a <meta> tag, and a browser ignores frame-ancestors
 * there, so any site could frame the member area and have a signed-in member press Duyệt or Xoá through it
 * (clickjacking): only this site frames itself now (the editors' previews are same-origin). An answer with a CSP of
 * its own (a picture's sandbox) keeps it. nosniff stops a file being read as another type; the referrer leaves this
 * site as its origin only, so no member path (a khoản's address) goes to YouTube or a bank's app.
 */
export function withSecurityHeaders(res: Response): Response {
  if (res.status === 101) return res;
  const out = new Response(res.body, res);
  out.headers.set('X-Content-Type-Options', 'nosniff');
  out.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (!out.headers.has('Content-Security-Policy')) out.headers.set('Content-Security-Policy', "frame-ancestors 'self'");
  out.headers.set('X-Frame-Options', 'SAMEORIGIN');
  return out;
}

/**
 * A path that names a file, not a page (28/11/2026). A missing one is a 404: answered with the page's HTML, a tab
 * left open across a deploy asked for its old script and got a page ("MIME type text/html"), and that page could be
 * kept under the script's address.
 */
export function looksLikeFile(pathname: string): boolean {
  return pathname.startsWith('/assets/') || /\.(m?js|css|map|woff2?|ttf|png|jpe?g|webp|avif|gif|svg|ico|webmanifest|txt|xml)$/i.test(pathname);
}

export function withHsts(res: Response, url: URL): Response {
  if (url.protocol !== 'https:' || res.status === 101 || isLocal(url.hostname)) return res;
  if (res.headers.get('Strict-Transport-Security') === HSTS) return res;
  const out = new Response(res.body, res);
  out.headers.set('Strict-Transport-Security', HSTS);
  return out;
}
