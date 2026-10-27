import { getSiteContent } from './domain/site-content';
import type { Env } from './env';

/**
 * What search engines read before anything else: /robots.txt and /sitemap.xml.
 *
 * Public and outside the contract (they are text, not JSON), like the media
 * route. The sitemap reads the posts table and nothing else, and only what is
 * already public: published slugs and their dates (rules/public-surface.md). Whether
 * /join is listed follows the recruitment switch, read through the public site-content
 * function (only `site_content`): a closed round's page is not one to index.
 */

/** Public pages that are not articles. */
const STATIC_PATHS = ['/', '/news', '/hbaac', '/join'];

/**
 * The member area and the sign-in screen: never worth crawling. They are also
 * sent with `X-Robots-Tag: noindex`, which covers any link Google finds anyway.
 */
const PRIVATE_PATHS = [
  '/login', '/portal', '/dashboard', '/create-bill', '/bills', '/approvals', '/notifications', '/members', '/posts',
  '/site-content', '/mail', '/generations', '/events', '/checkin', '/tasks', '/docs', '/settings', '/logs',
];

/** The address search engines should index: PUBLIC_ORIGIN when set, else the one asked. */
export function searchOrigin(env: Env, url: URL): string {
  return env.PUBLIC_ORIGIN || url.origin;
}

/** True for a request to any other address (the old workers.dev one): answer it, but keep it out of the index. */
export function isSecondaryHost(env: Env, url: URL): boolean {
  if (!env.PUBLIC_ORIGIN) return false;
  try {
    return new URL(env.PUBLIC_ORIGIN).host !== url.host;
  } catch {
    return false;
  }
}

export function robotsTxt(env: Env, url: URL): Response {
  const lines = isSecondaryHost(env, url)
    ? // The old address serves the same pages: index the real one only.
      ['User-agent: *', 'Disallow: /']
    : [
        'User-agent: *',
        'Allow: /',
        // Article images are public and worth showing in image search.
        'Allow: /api/public/media/',
        'Disallow: /api/',
        ...PRIVATE_PATHS.map((p) => `Disallow: ${p}`),
        '',
        `Sitemap: ${searchOrigin(env, url)}/sitemap.xml`,
      ];
  return new Response(`${lines.join('\n')}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}

const xmlEscape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** 'YYYY-MM-DD HH:MM:SS' (UTC, as D1 stores it) → 'YYYY-MM-DD'. */
const day = (utc: string | null) => (utc ? utc.slice(0, 10) : null);

export async function sitemapXml(env: Env, url: URL): Promise<Response> {
  const origin = searchOrigin(env, url);
  const { results } = await env.DB.prepare(
    `SELECT slug, published_at, updated_at FROM posts WHERE status = 'PUBLISHED' ORDER BY published_at DESC LIMIT 5000`,
  ).all<{ slug: string; published_at: string | null; updated_at: string | null }>();

  const entry = (path: string, lastmod: string | null) =>
    `  <url><loc>${xmlEscape(origin + path)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`;
  const newest = day(results[0]?.published_at ?? null);
  const recruiting = await getSiteContent(env).then((c) => c.recruitment.enabled, () => true);
  const urls = [
    ...STATIC_PATHS.filter((p) => p !== '/join' || recruiting).map((p) => entry(p, p === '/' || p === '/news' ? newest : null)),
    ...results.map((r) => entry(`/news/${encodeURIComponent(r.slug)}`, day(r.updated_at ?? r.published_at))),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}
