import type { Env } from './env';

/**
 * Server-rendered metadata for public pages.
 *
 * The app is a SPA, so a crawler that does not run JavaScript sees an empty
 * shell — which is how a shared link ends up as a blank card with no title and
 * no image. The reference site this design borrows from has exactly that
 * problem: fetching it returns only its <title>.
 *
 * Full server rendering would fix it too, but it means maintaining two render
 * paths for the same content. Rewriting a handful of meta tags in the shell
 * costs one D1 read and covers the case that actually matters: a link pasted
 * into Facebook, Zalo or a search result.
 */

const SITE = 'HBAC | HUST Business Analytics Club';

interface Meta {
  title: string;
  description: string;
  image?: string;
  type: 'website' | 'article';
}

const DEFAULTS: Meta = {
  title: SITE,
  description:
    'Câu lạc bộ học thuật về phân tích kinh doanh và dữ liệu tại Đại học Bách khoa Hà Nội. Workshop, dự án thực tế và cuộc thi HBAAC.',
  type: 'website',
};

const STATIC_PAGES: Record<string, Partial<Meta>> = {
  '/news': { title: `Tin tức | ${SITE}`, description: 'Hoạt động, thông báo và sự kiện của câu lạc bộ HBAC.' },
  '/join': {
    title: `Tuyển thành viên | ${SITE}`,
    description: 'Tham gia HBAC: học phân tích dữ liệu, làm dự án thật và tổ chức cuộc thi HBAAC cùng sinh viên Bách khoa.',
  },
  '/hbaac': {
    title: `HBAAC | HUST Business Analytics & AI Challenge`,
    description: 'Cuộc thi phân tích dữ liệu và ứng dụng AI thường niên do HBAC tổ chức, dành cho sinh viên cao đẳng, đại học trên cả nước.',
  },
};

function escapeAttr(v: string): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function metaFor(env: Env, pathname: string, origin: string): Promise<Meta> {
  const listPage = pathname.match(/^\/news\/pages\/(\d+)\/?$/);
  if (listPage) return { ...DEFAULTS, ...STATIC_PAGES['/news'], title: `Tin tức, trang ${listPage[1]} | ${SITE}` };

  const article = pathname.match(/^\/news\/([^/]+)\/?$/);
  if (article?.[1]) {
    const slug = decodeURIComponent(article[1]);
    const row = await env.DB.prepare(
      `SELECT title, excerpt, cover_url FROM posts WHERE slug = ? AND status = 'PUBLISHED'`,
    )
      .bind(slug)
      .first<{ title: string; excerpt: string; cover_url: string | null }>();

    // An unpublished or missing slug falls back to the site defaults rather
    // than leaking that a draft exists at that address.
    if (row) {
      return {
        title: `${row.title} | HBAC`,
        description: row.excerpt || DEFAULTS.description,
        ...(row.cover_url ? { image: row.cover_url } : {}),
        type: 'article',
      };
    }
  }

  const staticMeta = STATIC_PAGES[pathname.replace(/\/$/, '') || '/'];
  return { ...DEFAULTS, ...staticMeta, type: staticMeta ? 'website' : DEFAULTS.type };
}

/** Rewrites the shell's title and social tags for the requested path. */
export async function renderShellWithMeta(env: Env, request: Request, shell: Response): Promise<Response> {
  const url = new URL(request.url);
  const meta = await metaFor(env, url.pathname, url.origin);
  // Crawlers need an absolute URL; an uploaded cover is stored as a path.
  const image = meta.image ? new URL(meta.image, url.origin).toString() : `${url.origin}/logo/og-cover.jpg`;

  const tags = [
    `<title>${escapeAttr(meta.title)}</title>`,
    `<meta name="description" content="${escapeAttr(meta.description)}" />`,
    `<meta property="og:site_name" content="${escapeAttr(SITE)}" />`,
    `<meta property="og:type" content="${meta.type}" />`,
    `<meta property="og:title" content="${escapeAttr(meta.title)}" />`,
    `<meta property="og:description" content="${escapeAttr(meta.description)}" />`,
    `<meta property="og:image" content="${escapeAttr(image)}" />`,
    `<meta property="og:url" content="${escapeAttr(url.origin + url.pathname)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<link rel="canonical" href="${escapeAttr(url.origin + url.pathname)}" />`,
  ].join('\n    ');

  const html = (await shell.text()).replace(/<title>.*?<\/title>/s, tags);

  // Cache briefly at the edge: crawlers and repeat visitors hit this a lot,
  // and an article's metadata changes rarely.
  const headers = new Headers(shell.headers);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'public, max-age=60, s-maxage=300');

  return new Response(html, { status: shell.status, headers });
}

/** Public paths whose shell is worth rewriting. */
export function needsMeta(pathname: string): boolean {
  if (pathname.startsWith('/api/')) return false;
  // Anything with a file extension is a real asset.
  if (/\.[a-z0-9]+$/i.test(pathname)) return false;
  return pathname === '/' || pathname === '/news' || pathname.startsWith('/news/') || pathname === '/hbaac' || pathname === '/join';
}
