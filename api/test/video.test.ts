import { readFileSync } from 'node:fs';
import { DEFAULT_SITE_CONTENT, parseVideoUrl } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { sanitizeCompetition } from '../src/domain/site-content';

describe('parseVideoUrl', () => {
  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10s', 'youtube', 'dQw4w9WgXcQ', false],
    ['https://youtu.be/dQw4w9WgXcQ?si=abc', 'youtube', 'dQw4w9WgXcQ', false],
    ['https://m.youtube.com/watch?v=dQw4w9WgXcQ', 'youtube', 'dQw4w9WgXcQ', false],
    ['https://www.youtube.com/shorts/dQw4w9WgXcQ', 'youtube', 'dQw4w9WgXcQ', true],
    ['https://www.youtube.com/live/dQw4w9WgXcQ', 'youtube', 'dQw4w9WgXcQ', false],
    ['https://www.facebook.com/hbac.bkhn/videos/1234567890/', 'facebook', 'https://www.facebook.com/hbac.bkhn/videos/1234567890', false],
    ['https://www.facebook.com/watch/?v=1234567890', 'facebook', 'https://www.facebook.com/watch/?v=1234567890', false],
    ['https://fb.watch/abcDEF123/', 'facebook', 'https://fb.watch/abcDEF123/', false],
    ['https://www.facebook.com/reel/1234567890', 'facebook', 'https://www.facebook.com/reel/1234567890', true],
  ])('%s', (url, provider, id, vertical) => {
    expect(parseVideoUrl(url)).toMatchObject({ provider, id, vertical });
  });

  it('builds the embed on the two allowed hosts only', () => {
    expect(parseVideoUrl('https://youtu.be/dQw4w9WgXcQ')!.embedUrl).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?/);
    expect(parseVideoUrl('https://fb.watch/abc/')!.embedUrl).toMatch(/^https:\/\/www\.facebook\.com\/plugins\/video\.php\?href=https%3A%2F%2Ffb\.watch/);
  });

  it.each([
    'http://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://www.youtube.com.evil.xyz/watch?v=dQw4w9WgXcQ',
    'https://evil.xyz/youtube.com/watch?v=dQw4w9WgXcQ',
    'https://www.youtube.com/watch?v=short',
    'https://www.youtube.com/@hbac',
    'https://www.facebook.com/hbac.bkhn',
    'https://www.facebook.com/hbac.bkhn/videos/not-a-number',
    'javascript:alert(1)',
    'https://vimeo.com/123',
    '',
  ])('refuses %j', (url) => {
    expect(parseVideoUrl(url)).toBeNull();
  });
});

describe('HBAAC recap video in site content', () => {
  const c = DEFAULT_SITE_CONTENT.competition;
  it('is optional, and absent in content saved before it existed', () => {
    const { recapVideoUrl: _u, recapTitle: _t, ...old } = c;
    expect(sanitizeCompetition(old)).toMatchObject({ recapVideoUrl: '', recapTitle: '' });
  });
  it('keeps a valid link and refuses anything else', () => {
    expect(sanitizeCompetition({ ...c, recapVideoUrl: 'https://youtu.be/dQw4w9WgXcQ', recapTitle: 'Recap 2025' }).recapVideoUrl).toBe('https://youtu.be/dQw4w9WgXcQ');
    expect(() => sanitizeCompetition({ ...c, recapVideoUrl: 'https://vimeo.com/1' })).toThrow('YouTube');
  });
});

describe('CSP', () => {
  const html = readFileSync(new URL('../../frontend/index.html', import.meta.url), 'utf8');
  const csp = /content="(default-src[^"]*)"/.exec(html)![1]!;
  it('allows frames from exactly the two video hosts and the Turnstile bot check', () => {
    expect(/frame-src ([^;]*)/.exec(csp)![1]!.trim().split(/\s+/).sort()).toEqual([
      'https://challenges.cloudflare.com', 'https://www.facebook.com', 'https://www.youtube-nocookie.com',
    ]);
  });
  it('shows images picked from the device (blob:) so a receipt can be previewed before upload', () => {
    expect(/img-src ([^;]*)/.exec(csp)![1]!.trim().split(/\s+/)).toContain('blob:');
  });
  it('allows scripts only from the site itself, the Turnstile bot check and Cloudflare Web Analytics', () => {
    expect(csp).toMatch(/script-src 'self' 'sha256-/);
    expect(/script-src ([^;]*)/.exec(csp)![1]!.trim().split(/\s+/).filter((s) => s.startsWith('https:'))).toEqual([
      'https://challenges.cloudflare.com', 'https://static.cloudflareinsights.com',
    ]);
    expect(csp).not.toMatch(/script-src[^;]*(youtube|facebook)/);
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  });
  it('sends data only to the site itself and the analytics endpoint', () => {
    expect(/connect-src ([^;]*)/.exec(csp)![1]!.trim().split(/\s+/)).toEqual(["'self'", 'https://cloudflareinsights.com']);
  });
});
