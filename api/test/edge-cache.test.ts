import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { edgeCached } from '../src/edge-cache';

/** Plan AE 2.1: anonymous reads served from the edge, and nothing else. */

function fakeCache() {
  const store = new Map<string, Response>();
  const cache = {
    match: async (req: Request) => store.get(req.url)?.clone(),
    put: async (req: Request, res: Response) => void store.set(req.url, res),
  } as unknown as Cache;
  return { cache, store };
}

const page = (body = 'trang', status = 200, headers: Record<string, string> = { 'Cache-Control': 'public, max-age=60, s-maxage=300' }) =>
  async () => new Response(body, { status, headers });

describe('edgeCached', () => {
  it('stores a public 200 and serves the next visitor from it, with the browser headers unchanged', async () => {
    const { cache, store } = fakeCache();
    let runs = 0;
    const produce = async () => { runs++; return page()(); };
    const req = () => new Request('https://hbac.io.vn/api/public/site-content');
    const first = await edgeCached(req(), { ttl: 60, cache }, produce);
    const second = await edgeCached(req(), { ttl: 60, cache }, produce);
    expect(runs).toBe(1);
    expect(first.headers.get('X-Edge-Cache')).toBe('MISS');
    expect(second.headers.get('X-Edge-Cache')).toBe('HIT');
    expect(await second.text()).toBe('trang');
    expect(second.headers.get('Cache-Control')).toBe('public, max-age=60, s-maxage=300');
    expect([...store.values()][0]!.headers.get('Cache-Control')).toBe('public, max-age=60');
  });

  it('never stores or serves a request that carries a token', async () => {
    const { cache, store } = fakeCache();
    const req = new Request('https://hbac.io.vn/api/public/posts', { headers: { Authorization: 'Bearer x' } });
    const res = await edgeCached(req, { ttl: 60, cache }, page('riêng'));
    expect(res.headers.get('X-Edge-Cache')).toBeNull();
    expect(store.size).toBe(0);
  });

  it('keeps nothing but a 200 (a draft stays an uncached 404)', async () => {
    const { cache, store } = fakeCache();
    await edgeCached(new Request('https://hbac.io.vn/api/public/posts/nhap'), { ttl: 60, cache }, page('{}', 404));
    await edgeCached(new Request('https://hbac.io.vn/api/public/posts/x', { method: 'POST' }), { ttl: 60, cache }, page());
    expect(store.size).toBe(0);
  });

  it('keys pages by build, so a deploy never serves a stored page pointing at removed scripts', async () => {
    const { cache } = fakeCache();
    let runs = 0;
    const produce = async () => { runs++; return page()(); };
    const req = () => new Request('https://hbac.io.vn/news');
    await edgeCached(req(), { ttl: 60, cache, variant: '"build-1"' }, produce);
    await edgeCached(req(), { ttl: 60, cache, variant: '"build-1"' }, produce);
    await edgeCached(req(), { ttl: 60, cache, variant: '"build-2"' }, produce);
    expect(runs).toBe(2);
  });
});

describe('where the edge cache is used', () => {
  const index = readFileSync(fileURLToPath(new URL('../src/index.ts', import.meta.url)), 'utf8');
  it('only public GET actions go through it', () => {
    expect(index).toMatch(/spec\.auth === 'public' && spec\.method === 'GET'\s*\n?\s*\? \(c: any\) => edgeCached/);
  });
});
