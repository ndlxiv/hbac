import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * The icons the page declares (29/09/2026): every file exists at the size it
 * claims, Google gets multiples of 48, and the browser's own guesses at the
 * root (/favicon.ico, /apple-touch-icon.png) are real files, not the app shell.
 */
const root = new URL('../../frontend/', import.meta.url);
const html = readFileSync(new URL('index.html', root), 'utf8');
const file = (href: string) => new URL(`public${href}`, root);
const pngSize = (buf: Buffer) => [buf.readUInt32BE(16), buf.readUInt32BE(20)];

describe('favicons', () => {
  const icons = [...html.matchAll(/<link rel="icon" type="image\/png" sizes="(\d+)x(\d+)" href="([^"]+)"/g)];

  it('every declared PNG exists at its declared size', () => {
    expect(icons.length).toBeGreaterThanOrEqual(3);
    for (const [, w, h, href] of icons) {
      const buf = readFileSync(file(href!));
      expect(buf.subarray(1, 4).toString(), href).toBe('PNG');
      expect(pngSize(buf), href).toEqual([Number(w), Number(h)]);
    }
  });

  it('offers Google a multiple of 48 px', () => {
    expect(icons.some(([, w]) => Number(w) % 48 === 0)).toBe(true);
  });

  it('keeps the root files browsers ask for without reading the page', () => {
    expect(html).toContain('<link rel="icon" href="/favicon.ico"');
    expect(readFileSync(file('/favicon.ico')).readUInt16LE(2)).toBe(1); // an icon resource
    expect(html).toContain('<link rel="apple-touch-icon" href="/apple-touch-icon.png" />');
    expect(pngSize(readFileSync(file('/apple-touch-icon.png')))).toEqual([180, 180]);
  });

  it('has a manifest whose icons exist', () => {
    expect(html).toContain('<link rel="manifest" href="/site.webmanifest" />');
    const manifest = JSON.parse(readFileSync(file('/site.webmanifest'), 'utf8')) as { short_name: string; icons: Array<{ src: string; sizes: string }> };
    expect(manifest.short_name).toBe('HBAC');
    for (const icon of manifest.icons) {
      expect(existsSync(file(icon.src)), icon.src).toBe(true);
      expect(pngSize(readFileSync(file(icon.src))).join('x'), icon.src).toBe(icon.sizes);
    }
  });
});
