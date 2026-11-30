import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Env } from '../src/env';
import { needsMeta, renderShellWithMeta } from '../src/seo';
import { isSecondaryHost, robotsTxt, sitemapXml } from '../src/sitemap';

/** A D1 stand-in: every query answers with `rows` (first() gives the first). */
function fakeEnv(rows: Array<Record<string, unknown>>, publicOrigin?: string): Env {
  const stmt = {
    bind: () => stmt,
    all: async () => ({ results: rows }),
    first: async () => rows[0] ?? null,
  };
  const batch = async (all: unknown[]) => all.map(() => ({ results: rows }));
  return { DB: { prepare: () => stmt, batch }, PUBLIC_ORIGIN: publicOrigin } as unknown as Env;
}

const SHELL = '<html><head><title>HBAC</title></head><body><div id="root"></div></body></html>';
const shell = () => new Response(SHELL, { headers: { 'Content-Type': 'text/html' } });

describe('sitemap.ts stays on the public side of the boundary', () => {
  const src = readFileSync(new URL('../src/sitemap.ts', import.meta.url), 'utf8');
  it('reads the posts table and nothing else', () => {
    expect(src.match(/FROM\s+(\w+)/gi)).toEqual(['FROM posts']);
    expect(src).toMatch(/status = 'PUBLISHED'/);
  });
  it('never mentions private columns', () => {
    for (const word of ['email', 'bank_', 'password', 'body']) expect(src).not.toContain(word);
  });
});

describe('robots.txt', () => {
  it('lets the real address be crawled, blocks the API and member pages, and names the sitemap', async () => {
    const txt = await robotsTxt(fakeEnv([], 'https://hbac.io.vn'), new URL('https://hbac.io.vn/robots.txt')).text();
    expect(txt).toContain('Allow: /\n');
    expect(txt).toContain('Allow: /api/public/media/');
    expect(txt).toContain('Disallow: /api/');
    expect(txt).toContain('Disallow: /tasks');
    expect(txt).toContain('Sitemap: https://hbac.io.vn/sitemap.xml');
  });

  it('keeps the old address out entirely', async () => {
    const env = fakeEnv([], 'https://hbac.io.vn');
    const url = new URL('https://hbac.ndlxiv.workers.dev/robots.txt');
    expect(isSecondaryHost(env, url)).toBe(true);
    expect(await robotsTxt(env, url).text()).toBe('User-agent: *\nDisallow: /\n');
  });

  it('blocks every member-area page the SPA has', () => {
    const paths = readFileSync(new URL('../../frontend/src/routes/paths.ts', import.meta.url), 'utf8');
    const block = paths.slice(paths.indexOf('export const paths = {'), paths.indexOf('} as const;', paths.indexOf('export const paths = {')));
    const firstSegments = [...new Set([...block.matchAll(/'(\/[a-z-]+)/g)].map((m) => m[1]))];
    const robots = readFileSync(new URL('../src/sitemap.ts', import.meta.url), 'utf8');
    expect(firstSegments.length).toBeGreaterThan(10);
    for (const seg of firstSegments) expect(robots, `${seg} is not in PRIVATE_PATHS`).toContain(`'${seg}'`);
  });
});

describe('sitemap.xml', () => {
  it('lists the public pages and every published article, escaped, on the real address', async () => {
    const env = fakeEnv(
      [
        { slug: 'hbaac-2026 & more', published_at: '2026-09-20 10:00:00', updated_at: '2026-09-25 08:00:00' },
        { slug: 'workshop', published_at: '2026-08-01 10:00:00', updated_at: null },
      ],
      'https://hbac.io.vn',
    );
    const xml = await (await sitemapXml(env, new URL('https://hbac.ndlxiv.workers.dev/sitemap.xml'))).text();
    expect(xml).toContain('<loc>https://hbac.io.vn/</loc><lastmod>2026-09-20</lastmod>');
    expect(xml).toContain('<loc>https://hbac.io.vn/hbaac</loc>');
    expect(xml).toContain('<loc>https://hbac.io.vn/news/hbaac-2026%20%26%20more</loc><lastmod>2026-09-25</lastmod>');
    expect(xml).toContain('<loc>https://hbac.io.vn/news/workshop</loc><lastmod>2026-08-01</lastmod>');
    expect(xml).not.toContain('workers.dev');
  });
});

describe('seo.ts: canonical address, structured data, noindex', () => {
  it('describes the club on the home page, with the real address as canonical', async () => {
    const res = await renderShellWithMeta(fakeEnv([], 'https://hbac.io.vn'), new Request('https://hbac.ndlxiv.workers.dev/'), shell());
    const html = await res.text();
    expect(html).toContain('<link rel="canonical" href="https://hbac.io.vn/" />');
    expect(html).toContain('"@type":"Organization"');
    expect(html).toContain('"@type":"WebSite"');
    // Served on the old address, it is kept out of the index.
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex');
  });

  it('names the site "HBAC", with what else people search for, and ties it to HUST', async () => {
    const res = await renderShellWithMeta(fakeEnv([], 'https://hbac.io.vn'), new Request('https://hbac.io.vn/'), shell());
    const html = await res.text();
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]!));
    const site = blocks.find((b) => b['@type'] === 'WebSite');
    const club = blocks.find((b) => b['@type'] === 'Organization');
    expect(site.name).toBe('HBAC');
    expect(site.alternateName).toEqual(expect.arrayContaining(['HUST Business Analytics Club', 'HBAC HUST']));
    expect(club.alternateName).toEqual(expect.arrayContaining(['HBAC', 'HBAC HUST']));
    expect(club.parentOrganization.alternateName).toContain('HUST');
    expect(html).toContain('<meta property="og:site_name" content="HBAC" />');
    expect(html).toMatch(/<meta name="description" content="HBAC \(HUST Business Analytics Club\)[^"]*\(HUST\)/);
  });

  it('describes an article, and a title cannot break out of the script tag', async () => {
    const env = fakeEnv([{ title: 'Kết quả </script><script>alert(1)</script>', excerpt: 'Tóm tắt', cover_url: '/api/public/media/img/a.webp', published_at: '2026-09-20 10:00:00', updated_at: '2026-09-21 10:00:00', slug: 'ket-qua', body: 'Nội dung', category: 'tin-tuc', author_name: 'An' }], 'https://hbac.io.vn');
    const res = await renderShellWithMeta(env, new Request('https://hbac.io.vn/news/ket-qua'), shell());
    const html = await res.text();
    expect(html).toContain('"@type":"NewsArticle"');
    expect(html).toContain('"datePublished":"2026-09-20T10:00:00+07:00"');
    expect(html).toContain('"image":["https://hbac.io.vn/api/public/media/img/a.webp"]');
    // Every block closes where it opened: the title's own </script> never ends one early (JSON-LD, and the data block of Plan AE 4.1).
    expect(html.match(/<\/script>/g)?.length).toBe(html.match(/<script\b/g)?.length);
    expect(html).not.toContain('<script>alert(1)');
    expect(res.headers.get('X-Robots-Tag')).toBeNull();
  });

  it('carries the first data of the page, escaped, only from public reads', async () => {
    const env = fakeEnv([{ title: 'Kết quả </script><script>alert(1)</script>', excerpt: 'Tóm tắt', cover_url: null, published_at: '2026-09-20 10:00:00', updated_at: null, slug: 'ket-qua', body: 'Nội dung', category: 'tin-tuc', author_name: 'An' }], 'https://hbac.io.vn');
    const html = await (await renderShellWithMeta(env, new Request('https://hbac.io.vn/news/ket-qua'), shell())).text();
    const block = /<script type="application\/json" id="hbac-boot">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '';
    expect(block).not.toContain('<');
    const boot = JSON.parse(block);
    expect(boot.post.slug).toBe('ket-qua');
    expect(boot.post.data.title).toContain('</script>');
    expect(JSON.stringify(boot)).not.toMatch(/email|bank_|password/);
    // The article's text is in #root too (Plan DL 1), with the title escaped as text.
    expect(html).toMatch(/<div id="root"><div [^>]*data-ssr-article/);
    expect(html).toContain('Nội dung');
    expect(html).not.toContain('<script>alert(1)');
  });

  it('puts nothing of an article in #root when there is none to show (a draft or a missing slug)', async () => {
    const html = await (await renderShellWithMeta(fakeEnv([], 'https://hbac.io.vn'), new Request('https://hbac.io.vn/news/ban-nhap'), shell())).text();
    expect(html).toContain('<div id="root"></div>');
    expect(html).not.toContain('data-ssr-article');
  });

  it('keeps a missing or unpublished article out of the index', async () => {
    const res = await renderShellWithMeta(fakeEnv([], 'https://hbac.io.vn'), new Request('https://hbac.io.vn/news/ban-nhap'), shell());
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex');
    expect(await res.text()).not.toContain('NewsArticle');
  });
});

describe('/join is gone (Plan DF, 29/11/2026)', () => {
  const env = {
    DB: { prepare: () => { const stmt = { bind: () => stmt, all: async () => ({ results: [] }), first: async () => null }; return stmt; } },
    PUBLIC_ORIGIN: 'https://hbac.io.vn',
  } as unknown as Env;

  it('is neither in the sitemap nor a page worth rewriting', async () => {
    const xml = await (await sitemapXml(env, new URL('https://hbac.io.vn/sitemap.xml'))).text();
    expect(xml).toContain('<loc>https://hbac.io.vn/hbaac</loc>');
    expect(xml).not.toContain('/join');
    expect(needsMeta('/join')).toBe(false);
  });
});

describe('the largest picture is asked for with the page (Plan DL 2)', () => {
  const row = (cover: string | null) => ({
    id: 1, slug: 'bai', title: 'Bài', excerpt: '', body: 'Chữ', category: 'tin-tuc', status: 'PUBLISHED',
    cover_url: cover, published_at: '2026-11-01 08:00:00', updated_at: null, author_name: 'A', total: 1, n: 1,
  });
  const page = async (path: string, cover: string | null) =>
    (await renderShellWithMeta(fakeEnv([row(cover)]), new Request(`https://hbac.io.vn${path}`), shell())).text();
  const preload = (html: string) => html.match(/<link rel="preload" as="image"[^>]*>/g) ?? [];

  it('an article: its cover, in the copies and sizes the page shows', async () => {
    const [tag, ...more] = preload(await page('/news/bai', '/api/public/media/img/a.webp'));
    expect(more).toEqual([]);
    expect(tag).toContain('width=800');
    expect(tag).toContain('imagesizes="(min-width: 800px) 768px, 100vw"');
    expect(tag).toContain('fetchpriority="high"');
    expect(tag).not.toContain('href=');
  });
  it('the news list: the first card, at the card sizes', async () => {
    const [tag] = preload(await page('/news', '/api/public/media/img/a.webp'));
    expect(tag).toContain('width=480');
    expect(tag).toContain('414px');
  });
  it('an outside cover is hinted by its own address, escaped', async () => {
    const [tag] = preload(await page('/news/bai', 'https://example.com/a.jpg?x="><script>'));
    expect(tag).toContain('href="https://example.com/a.jpg?x=&quot;&gt;&lt;script&gt;"');
  });
  it('nothing without a cover, on the home page or on a later page of the list', async () => {
    expect(preload(await page('/news/bai', null))).toEqual([]);
    expect(preload(await page('/', '/api/public/media/img/a.webp'))).toEqual([]);
    expect(preload(await page('/news/pages/2', '/api/public/media/img/a.webp'))).toEqual([]);
  });
});
