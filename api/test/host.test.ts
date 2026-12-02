import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { HSTS, hostRedirect, looksLikeFile, withHsts, withSecurityHeaders } from '../src/host';

const at = (u: string) => new URL(u);
const CANON = 'https://hbac.io.vn';

describe('hostRedirect', () => {
  it('sends www to the bare domain, keeping path and query', () => {
    expect(hostRedirect(at('https://www.hbac.io.vn/news/pages/2?category=events'), 'GET')).toBe('https://hbac.io.vn/news/pages/2?category=events');
  });

  it('upgrades plain http to https, dropping www in the same hop', () => {
    expect(hostRedirect(at('http://hbac.io.vn/hbaac?x=1'), 'GET')).toBe('https://hbac.io.vn/hbaac?x=1');
    expect(hostRedirect(at('http://www.hbac.io.vn/'), 'GET')).toBe('https://hbac.io.vn/');
  });

  it('moves the old workers.dev address to the canonical origin once set', () => {
    expect(hostRedirect(at('https://hbac.ndlxiv.workers.dev/hbaac'), 'GET', CANON)).toBe('https://hbac.io.vn/hbaac');
  });

  it('does nothing for the old address while no canonical origin is set', () => {
    expect(hostRedirect(at('https://hbac.ndlxiv.workers.dev/hbaac'), 'GET')).toBeNull();
  });

  it('leaves the canonical host alone', () => {
    expect(hostRedirect(at('https://hbac.io.vn/'), 'GET', CANON)).toBeNull();
  });

  it('never redirects the API or non-GET requests', () => {
    expect(hostRedirect(at('https://hbac.ndlxiv.workers.dev/api/auth/login'), 'GET', CANON)).toBeNull();
    expect(hostRedirect(at('https://hbac.ndlxiv.workers.dev/login'), 'POST', CANON)).toBeNull();
    expect(hostRedirect(at('https://www.hbac.io.vn/api/public/posts'), 'GET', CANON)).toBeNull();
  });

  it('never redirects local development', () => {
    expect(hostRedirect(at('http://localhost:8787/news'), 'GET', CANON)).toBeNull();
    expect(hostRedirect(at('http://127.0.0.1:8787/'), 'GET', CANON)).toBeNull();
  });

  it('ignores a malformed canonical origin rather than breaking every page', () => {
    expect(hostRedirect(at('https://hbac.ndlxiv.workers.dev/'), 'GET', 'not a url')).toBeNull();
  });
});

describe('withHsts', () => {
  const page = () => new Response('<html>', { headers: { 'Content-Type': 'text/html' } });
  it('adds HSTS to what goes out over https', () => {
    expect(withHsts(page(), new URL('https://hbac.io.vn/')).headers.get('Strict-Transport-Security')).toBe(HSTS);
    expect(withHsts(page(), new URL('https://staging.hbac.io.vn/api/me')).headers.get('Strict-Transport-Security')).toBe(HSTS);
  });
  it('leaves plain http, local development and a WebSocket upgrade alone', () => {
    expect(withHsts(page(), new URL('http://hbac.io.vn/')).headers.get('Strict-Transport-Security')).toBeNull();
    expect(withHsts(page(), new URL('https://localhost:8788/')).headers.get('Strict-Transport-Security')).toBeNull();
    const upgrade = { status: 101, headers: new Headers() } as unknown as Response;
    expect(withHsts(upgrade, new URL('https://hbac.io.vn/api/live/events/1'))).toBe(upgrade);
  });
  it('is a year and every subdomain, never preloaded', () => {
    expect(HSTS).toBe('max-age=31536000; includeSubDomains');
  });
});

describe('who gets https', () => {
  const index = readFileSync(fileURLToPath(new URL('../src/index.ts', import.meta.url)), 'utf8');
  it('every environment but local development redirects and sends HSTS', () => {
    // Development returns before the redirect and HSTS (it still gets the security headers).
    expect(index).toMatch(/if \(c\.env\.ENVIRONMENT === 'development'\) \{\s*await next\(\);\s*if \(c\.res\.status === 101\) return;\s*c\.res = withSecurityHeaders\(c\.res\);\s*return;\s*\}/);
    expect(index).toMatch(/if \(c\.res\.status === 101\) return;\s*c\.res = withSecurityHeaders\(withHsts\(c\.res, url\)\)/);
  });
});

describe('withSecurityHeaders (28/11/2026)', () => {
  it('lets only this site frame a page: the <meta> CSP cannot say frame-ancestors', () => {
    const out = withSecurityHeaders(new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } }));
    expect(out.headers.get('Content-Security-Policy')).toBe("frame-ancestors 'self'");
    expect(out.headers.get('X-Frame-Options')).toBe('SAMEORIGIN');
    expect(out.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(out.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
  });

  it("keeps an answer's own CSP (a picture's sandbox)", () => {
    const out = withSecurityHeaders(new Response('x', { headers: { 'Content-Security-Policy': "default-src 'none'; sandbox" } }));
    expect(out.headers.get('Content-Security-Policy')).toBe("default-src 'none'; sandbox");
  });

  it('leaves a WebSocket upgrade alone', () => {
    const res = { status: 101 } as Response;
    expect(withSecurityHeaders(res)).toBe(res);
  });

  it('is applied to every answer, development included', () => {
    const src = readFileSync(fileURLToPath(new URL('../src/index.ts', import.meta.url)), 'utf8');
    expect(src.match(/withSecurityHeaders\(/g)?.length).toBe(2);
  });
});

describe('looksLikeFile (28/11/2026)', () => {
  it("a script, a style or a picture that is not there is a 404, never the page's HTML", () => {
    for (const p of ['/assets/index-abc123.js', '/assets/x.css', '/logo/icon-48.png', '/favicon.ico', '/site.webmanifest', '/assets/anything']) {
      expect(looksLikeFile(p), p).toBe(true);
    }
  });

  it('pages, old and new, still get the shell', () => {
    for (const p of ['/', '/portal', '/news/tin-mo-dau', '/docs/quy-trinh-muon-phong', '/members/3f2a', '/bills', '/login']) {
      expect(looksLikeFile(p), p).toBe(false);
    }
  });
});
