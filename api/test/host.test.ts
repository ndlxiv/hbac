import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { HSTS, hostRedirect, withHsts } from '../src/host';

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
    expect(index).toMatch(/if \(c\.env\.ENVIRONMENT === 'development'\) return next\(\);/);
    expect(index).toMatch(/c\.res = withHsts\(c\.res, url\)/);
  });
});
