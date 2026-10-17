import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Env } from '../src/env';
import { renderShellWithMeta } from '../src/seo';
import { isSecondaryHost, robotsTxt, sitemapXml } from '../src/sitemap';

/** A D1 stand-in: every query answers with `rows` (first() gives the first). */
function fakeEnv(rows: Array<Record<string, unknown>>, publicOrigin?: string): Env {
  const stmt = {
    bind: () => stmt,
    all: async () => ({ results: rows }),
    first: async () => rows[0] ?? null,
  };
  return { DB: { prepare: () => stmt }, PUBLIC_ORIGIN: publicOrigin } as unknown as Env;
}

const SHELL = '<html><head><title>HBAC Hub</title></head><body></body></html>';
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
    const env = fakeEnv([{ title: 'Kết quả </script><script>alert(1)</script>', excerpt: 'Tóm tắt', cover_url: '/api/public/media/img/a.webp', published_at: '2026-09-20 10:00:00', updated_at: '2026-09-21 10:00:00' }], 'https://hbac.io.vn');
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
  });

  it('keeps a missing or unpublished article out of the index', async () => {
    const res = await renderShellWithMeta(fakeEnv([], 'https://hbac.io.vn'), new Request('https://hbac.io.vn/news/ban-nhap'), shell());
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex');
    expect(await res.text()).not.toContain('NewsArticle');
  });
});

describe('/join follows the recruitment switch (decided 17/10/2026)', () => {
  /** A D1 stand-in that answers site_content with the recruitment section, posts with nothing. */
  async function envWithRound(enabled: boolean): Promise<Env> {
    const { DEFAULT_SITE_CONTENT } = await import('@hbac/contract');
    const recruitment = { ...DEFAULT_SITE_CONTENT.recruitment, enabled };
    const rowsFor = (sql: string) => (/site_content/.test(sql) ? [{ section: 'recruitment', data: JSON.stringify(recruitment) }] : []);
    return {
      DB: {
        prepare: (sql: string) => {
          const stmt = { bind: () => stmt, all: async () => ({ results: rowsFor(sql) }), first: async () => rowsFor(sql)[0] ?? null };
          return stmt;
        },
      },
      PUBLIC_ORIGIN: 'https://hbac.io.vn',
    } as unknown as Env;
  }

  it('closed: an old link says the round is closed and stays out of the index and the sitemap', async () => {
    const env = await envWithRound(false);
    const res = await renderShellWithMeta(env, new Request('https://hbac.io.vn/join'), shell());
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex');
    expect(await res.text()).toContain('<title>Đợt tuyển thành viên đã đóng | ');
    const xml = await (await sitemapXml(env, new URL('https://hbac.io.vn/sitemap.xml'))).text();
    expect(xml).not.toContain('/join');
    expect(xml).toContain('<loc>https://hbac.io.vn/hbaac</loc>');
  });

  it('open: the page is the recruitment page, indexed and listed', async () => {
    const env = await envWithRound(true);
    const res = await renderShellWithMeta(env, new Request('https://hbac.io.vn/join'), shell());
    expect(res.headers.get('X-Robots-Tag')).toBeNull();
    expect(await res.text()).toContain('<title>Tuyển thành viên | ');
    const xml = await (await sitemapXml(env, new URL('https://hbac.io.vn/sitemap.xml'))).text();
    expect(xml).toContain('<loc>https://hbac.io.vn/join</loc>');
  });
});
