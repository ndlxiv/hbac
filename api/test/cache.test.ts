import { describe, expect, it } from 'vitest';
import { cacheControlFor, withCacheControl } from '../src/cache';

describe('cacheControlFor', () => {
  it('keeps hashed build output forever', () => {
    expect(cacheControlFor('/assets/index-Bx12.js')).toBe('public, max-age=31536000, immutable');
  });

  it('gives unhashed logos a day', () => {
    expect(cacheControlFor('/logo/ava.webp')).toMatch(/^public, max-age=86400/);
    expect(cacheControlFor('/images/hero-members-800.webp')).toMatch(/^public, max-age=86400/);
  });

  it('leaves the shell and unknown paths alone', () => {
    expect(cacheControlFor('/')).toBeNull();
    expect(cacheControlFor('/index.html')).toBeNull();
    expect(cacheControlFor('/news')).toBeNull();
    expect(cacheControlFor('/assetsfoo.js')).toBeNull();
  });
});

describe('withCacheControl', () => {
  it('does not cache a 404 for a year', () => {
    const res = withCacheControl('/assets/gone.js', new Response('x', { status: 404 }));
    expect(res.headers.get('Cache-Control')).toBeNull();
  });

  it('overrides the assets layer default on a hit', () => {
    const res = withCacheControl('/assets/a.js', new Response('x', { headers: { 'Cache-Control': 'public, max-age=0, must-revalidate' } }));
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
  });
});
