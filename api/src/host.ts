/**
 * One address per page, for search engines and for sessions.
 *
 *   http://…      → https://…, always (outside local development).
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
