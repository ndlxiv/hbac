import { articleSlugOf, postsFilterFor, vnIso, type PublicBoot } from '@hbac/contract';
import { getPublishedPost, listPublishedPosts } from './domain/posts';
import { getSiteContent } from './domain/site-content';
import type { Env } from './env';
import { isSecondaryHost, searchOrigin } from './sitemap';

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

/**
 * The name Google shows above a result is the WebSite's `name` (short and
 * stable: "HBAC"), with `alternateName` as what else people type for it
 * ("hbac hust", decided 29/09/2026). og:site_name matches it.
 */
const SITE_NAME = 'HBAC';
const ALTERNATE_NAMES = ['HUST Business Analytics Club', 'HBAC HUST', 'CLB Phân tích Kinh doanh HUST'];

/** The university the club belongs to: ties "hbac" to "HUST" and "Bách khoa" for search engines. */
const HUST = {
  '@type': 'CollegeOrUniversity',
  name: 'Đại học Bách khoa Hà Nội',
  alternateName: ['Hanoi University of Science and Technology', 'HUST'],
  url: 'https://hust.edu.vn/',
};

interface Meta {
  title: string;
  description: string;
  image?: string;
  type: 'website' | 'article';
  /** Dates of an article, for its structured data. */
  published?: string | null;
  modified?: string | null;
  /** An address that shows nothing real (a missing or unpublished article): keep it out of the index. */
  noindex?: boolean;
}

/** The club's accounts elsewhere, for the Organization structured data (as on the site's footer). */
const SAME_AS = [
  'https://www.facebook.com/hbac.bkhn',
  'https://www.instagram.com/humansofhbac',
  'https://www.tiktok.com/@hbac.2021',
  'https://www.linkedin.com/company/hust-business-analytics-club-hbac',
];

const DEFAULTS: Meta = {
  title: SITE,
  description:
    'HBAC (HUST Business Analytics Club): câu lạc bộ học thuật về phân tích kinh doanh và dữ liệu tại Đại học Bách khoa Hà Nội (HUST). Workshop, dự án thực tế và cuộc thi HBAAC.',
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

async function metaFor(env: Env, pathname: string): Promise<Meta> {
  const listPage = pathname.match(/^\/news\/pages\/(\d+)\/?$/);
  if (listPage) return { ...DEFAULTS, ...STATIC_PAGES['/news'], title: `Tin tức, trang ${listPage[1]} | ${SITE}` };

  const article = pathname.match(/^\/news\/([^/]+)\/?$/);
  if (article?.[1]) {
    const slug = decodeURIComponent(article[1]);
    const row = await env.DB.prepare(
      `SELECT title, excerpt, cover_url, published_at, updated_at FROM posts WHERE slug = ? AND status = 'PUBLISHED'`,
    )
      .bind(slug)
      .first<{ title: string; excerpt: string; cover_url: string | null; published_at: string | null; updated_at: string | null }>();

    // An unpublished or missing slug falls back to the site defaults rather
    // than leaking that a draft exists at that address; it is kept out of the index.
    if (row) {
      return {
        title: `${row.title} | HBAC`,
        description: row.excerpt || DEFAULTS.description,
        ...(row.cover_url ? { image: row.cover_url } : {}),
        type: 'article',
        published: row.published_at,
        modified: row.updated_at,
      };
    }
    return { ...DEFAULTS, noindex: true };
  }

  const staticMeta = STATIC_PAGES[pathname.replace(/\/$/, '') || '/'];
  return { ...DEFAULTS, ...staticMeta, type: staticMeta ? 'website' : DEFAULTS.type };
}

/** D1's 'YYYY-MM-DD HH:MM:SS' (UTC) as ISO 8601. */
const isoOf = (utc: string | null | undefined) => (utc ? vnIso(utc) : undefined);

/**
 * Structured data (schema.org JSON-LD): who the club is on the home page, and
 * what an article is on an article page. It is what lets a search result show
 * the club's name and logo, and an article's date and picture.
 */
function structuredData(meta: Meta, pathname: string, origin: string, image: string): object[] {
  const club = {
    '@type': 'Organization',
    name: 'HUST Business Analytics Club',
    alternateName: ['HBAC', 'HBAC HUST'],
    url: `${origin}/`,
    logo: `${origin}/logo/ava.png`,
    parentOrganization: HUST,
    sameAs: SAME_AS,
  };
  if (pathname === '/') {
    return [
      { '@context': 'https://schema.org', ...club },
      { '@context': 'https://schema.org', '@type': 'WebSite', name: SITE_NAME, alternateName: ALTERNATE_NAMES, url: `${origin}/`, inLanguage: 'vi' },
    ];
  }
  if (meta.type === 'article') {
    return [
      {
        '@context': 'https://schema.org',
        '@type': 'NewsArticle',
        headline: meta.title.replace(/ \| HBAC$/, ''),
        description: meta.description,
        image: [image],
        datePublished: isoOf(meta.published),
        dateModified: isoOf(meta.modified ?? meta.published),
        author: club,
        publisher: club,
        mainEntityOfPage: `${origin}${pathname}`,
        inLanguage: 'vi',
      },
    ];
  }
  return [];
}

/** JSON inside a <script> must not be able to close it. */
const jsonForScript = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');

/**
 * The first data of a public page (Plan AE 4.1): what the public actions would
 * answer for it, so the page renders without a round trip to the API. Only
 * public reads (site_content, published posts, through the same functions the
 * public actions use). Best effort: without it the page asks the API, as before.
 */
async function bootFor(env: Env, url: URL): Promise<PublicBoot> {
  const filter = postsFilterFor(url.pathname, url.searchParams);
  const slug = articleSlugOf(url.pathname);
  const [siteContent, posts, post] = await Promise.all([
    getSiteContent(env).catch(() => undefined),
    filter ? listPublishedPosts(env, filter).catch(() => undefined) : undefined,
    // A draft or a missing slug throws a 404: no data, and the page shows its not-found state as before.
    slug ? getPublishedPost(env, slug).catch(() => undefined) : undefined,
  ]);
  return {
    ...(siteContent ? { siteContent } : {}),
    ...(filter && posts ? { posts: { filter, data: posts } } : {}),
    ...(slug && post ? { post: { slug, data: post } } : {}),
  };
}

/** Rewrites the shell's title and social tags for the requested path. */
export async function renderShellWithMeta(env: Env, request: Request, shell: Response): Promise<Response> {
  const url = new URL(request.url);
  const [found, boot] = await Promise.all([metaFor(env, url.pathname), bootFor(env, url).catch((): PublicBoot => ({}))]);
  // /join with no round open (decided 17/10/2026): an old link shows that the round is
  // closed, and that page is kept out of search results.
  const meta = isJoin(url.pathname) && boot.siteContent && !boot.siteContent.recruitment.enabled ? JOIN_CLOSED : found;
  // Links and structured data name the address search engines should index,
  // whichever one was asked (the old workers.dev address serves the same pages).
  const origin = searchOrigin(env, url);
  // Crawlers need an absolute URL; an uploaded cover is stored as a path.
  const image = meta.image ? new URL(meta.image, origin).toString() : `${origin}/logo/og-cover.jpg`;
  const page = origin + url.pathname;

  const tags = [
    `<title>${escapeAttr(meta.title)}</title>`,
    `<meta name="description" content="${escapeAttr(meta.description)}" />`,
    `<meta property="og:site_name" content="${escapeAttr(SITE_NAME)}" />`,
    `<meta property="og:type" content="${meta.type}" />`,
    `<meta property="og:title" content="${escapeAttr(meta.title)}" />`,
    `<meta property="og:description" content="${escapeAttr(meta.description)}" />`,
    `<meta property="og:image" content="${escapeAttr(image)}" />`,
    `<meta property="og:url" content="${escapeAttr(page)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<link rel="canonical" href="${escapeAttr(page)}" />`,
    ...structuredData(meta, url.pathname, origin, image).map((d) => `<script type="application/ld+json">${jsonForScript(d)}</script>`),
  ].join('\n    ');

  // Not executed (a data block), so the CSP's script hashes do not apply; `<` is escaped so it cannot close the tag.
  const bootTag = Object.keys(boot).length ? `\n    <script type="application/json" id="hbac-boot">${jsonForScript(boot)}</script>` : '';
  const html = (await shell.text()).replace(/<title>.*?<\/title>/s, tags + bootTag);

  // Cache briefly at the edge: crawlers and repeat visitors hit this a lot,
  // and an article's metadata changes rarely.
  const headers = new Headers(shell.headers);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'public, max-age=60, s-maxage=300');
  if (meta.noindex || isSecondaryHost(env, url)) headers.set('X-Robots-Tag', 'noindex');

  return new Response(html, { status: shell.status, headers });
}

const isJoin = (pathname: string) => pathname.replace(/\/$/, '') === '/join';

const JOIN_CLOSED: Meta = {
  ...DEFAULTS,
  title: `Đợt tuyển thành viên đã đóng | ${SITE}`,
  description: 'Hiện HBAC chưa mở đợt tuyển mới. Thông báo mở đơn luôn được đăng trên Fanpage trước tiên.',
  noindex: true,
};

/** Public paths whose shell is worth rewriting. */
export function needsMeta(pathname: string): boolean {
  if (pathname.startsWith('/api/')) return false;
  // Anything with a file extension is a real asset.
  if (/\.[a-z0-9]+$/i.test(pathname)) return false;
  return pathname === '/' || pathname === '/news' || pathname.startsWith('/news/') || pathname === '/hbaac' || pathname === '/join';
}
