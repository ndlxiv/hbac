/**
 * Browser cache lifetime for static files the Worker hands back from ASSETS.
 *
 * Vite puts a content hash in every file under /assets/, so a changed file is
 * a new URL and the old one can be kept forever. Files in /logo/ keep their
 * names across deploys, and so do the photos in /images/: a day, then revalidated.
 * Anything else (the HTML shell) is left to the assets layer, which revalidates.
 */
export function cacheControlFor(pathname: string): string | null {
  if (pathname.startsWith('/assets/')) return 'public, max-age=31536000, immutable';
  if (pathname.startsWith('/logo/') || pathname.startsWith('/images/')) return 'public, max-age=86400, stale-while-revalidate=604800';
  return null;
}

export function withCacheControl(pathname: string, res: Response): Response {
  const value = res.ok ? cacheControlFor(pathname) : null;
  if (!value) return res;
  const out = new Response(res.body, res);
  out.headers.set('Cache-Control', value);
  return out;
}
