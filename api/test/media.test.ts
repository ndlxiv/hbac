import { readFileSync } from 'node:fs';
import { MEDIA_KEY_PATTERN, MEDIA_MAX_BYTES } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { normaliseCoverUrl } from '../src/domain/posts';
import { cleanFilename, decodeUpload, mediaKeyFor, sniffImage } from '../src/lib/image';

const bytes = (...parts: Array<number[] | string>) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)).concat(Array(16).fill(0)));
const b64 = (u: Uint8Array) => Buffer.from(u).toString('base64');

describe('sniffImage — the type comes from the bytes, not the name', () => {
  it.each([
    ['JPEG', bytes([0xff, 0xd8, 0xff, 0xe0]), 'image/jpeg'],
    ['PNG', bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'image/png'],
    ['GIF89a', bytes('GIF89a'), 'image/gif'],
    ['GIF87a', bytes('GIF87a'), 'image/gif'],
    ['WebP', bytes('RIFF', [0, 0, 0, 0], 'WEBP'), 'image/webp'],
  ])('recognises %s', (_n, b, mime) => {
    expect(sniffImage(b)?.mime).toBe(mime);
  });

  it.each([
    ['SVG, which can carry script', bytes('<svg xmlns="http://www.w3.org/2000/svg"><script>')],
    ['HTML renamed to .png', bytes('<!doctype html><html>')],
    ['PDF', bytes('%PDF-1.7')],
    ['RIFF that is not WebP (a WAV)', bytes('RIFF', [0, 0, 0, 0], 'WAVE')],
    ['too short to tell', new Uint8Array([0xff, 0xd8, 0xff])],
  ])('refuses %s', (_n, b) => {
    expect(sniffImage(b)).toBeNull();
  });
});

describe('decodeUpload', () => {
  const png = bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  it('decodes plain base64 and tolerates a data: prefix and line breaks', () => {
    expect(decodeUpload(b64(png))).toEqual(png);
    expect(decodeUpload(`data:image/png;base64,${b64(png)}`)).toEqual(png);
    expect(decodeUpload(b64(png).replace(/(.{8})/g, '$1\n'))).toEqual(png);
  });

  it('refuses an oversized upload from its length, before decoding it', () => {
    const huge = 'A'.repeat(Math.ceil(((MEDIA_MAX_BYTES + 1024) * 4) / 3));
    expect(() => decodeUpload(huge)).toThrow('quá lớn');
  });

  it.each([[''], [null], ['not base64 !!'], ['<script>']])('refuses %j', (v) => {
    expect(() => decodeUpload(v)).toThrow();
  });
});

describe('mediaKeyFor', () => {
  it('is deterministic, content-addressed and matches the only servable shape', async () => {
    const a = await mediaKeyFor(new Uint8Array([1, 2, 3]), 'webp');
    const b = await mediaKeyFor(new Uint8Array([1, 2, 3]), 'webp');
    const c = await mediaKeyFor(new Uint8Array([1, 2, 4]), 'webp');
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toMatch(MEDIA_KEY_PATTERN);
  });
});

describe('MEDIA_KEY_PATTERN', () => {
  it.each(['img/../../secrets.txt', 'img/abc.webp', 'img/' + 'a'.repeat(32) + '.svg', 'other/' + 'a'.repeat(32) + '.png', 'img/' + 'A'.repeat(32) + '.png'])(
    'does not serve %j',
    (k) => {
      expect(MEDIA_KEY_PATTERN.test(k)).toBe(false);
    },
  );
});

describe('cleanFilename', () => {
  it('drops any path and control characters, and bounds the length', () => {
    expect(cleanFilename('C:\\Users\\x\\ảnh bìa.jpg')).toBe('ảnh bìa.jpg');
    expect(cleanFilename('../../etc/passwd')).toBe('passwd');
    expect(cleanFilename('a\u0000b.png')).toBe('ab.png');
    expect(cleanFilename('x'.repeat(300))).toHaveLength(120);
  });
});

describe('normaliseCoverUrl with uploaded images', () => {
  const key = `img/${'0123456789abcdef'.repeat(2)}.webp`;
  it('accepts our own media path as-is', () => {
    expect(normaliseCoverUrl(`/api/public/media/${key}`)).toBe(`/api/public/media/${key}`);
  });

  it('refuses a media path that is not a real key', () => {
    expect(() => normaliseCoverUrl('/api/public/media/img/../x')).toThrow();
  });

  it('still refuses other relative paths', () => {
    expect(() => normaliseCoverUrl('/logo/cover.png')).toThrow();
  });
});

describe('public media route', () => {
  // The one anonymous route outside the contract. It must stay an R2 read and
  // nothing more: touching D1 here would be a public path to member data.
  const src = readFileSync(new URL('../src/media-serve.ts', import.meta.url), 'utf8');

  it('never touches the database', () => {
    expect(src).not.toMatch(/env\.DB|D1Database|prepare\(/);
  });

  it('serves only keys matching the content-addressed pattern of its own prefix', () => {
    expect(src).toMatch(/pattern\.test\(key\)/);
    expect(src).toMatch(/serveKey\(env, request, MEDIA_PATH_PREFIX, MEDIA_KEY_PATTERN,/);
    expect(src).toMatch(/serveKey\(env, request, AVATAR_PATH_PREFIX, AVATAR_KEY_PATTERN,/);
  });

  it('forbids sniffing and scripting on the served bytes', () => {
    expect(src).toMatch(/X-Content-Type-Options', 'nosniff'/);
    expect(src).toMatch(/sandbox/);
  });
});

describe('uploads as bytes (Plan AM)', async () => {
  const { restoreBlobs } = await import('../src/lib/multipart');
  const { decodeUpload } = await import('../src/lib/image');

  it('puts the files back where the browser took them out, however deep', () => {
    const a = new Uint8Array([1, 2]), b = new Uint8Array([3]);
    const files = new Map([[0, a], [1, b]]);
    expect(restoreBlobs({ data: { filename: 'x.webp', dataBase64: { $blob: 0 } } }, files)).toEqual({ data: { filename: 'x.webp', dataBase64: a } });
    expect(restoreBlobs({ data: { receipts: [{ dataBase64: { $blob: 1 } }], note: 'n' } }, files)).toEqual({ data: { receipts: [{ dataBase64: b }], note: 'n' } });
    expect(restoreBlobs({ x: { $blob: 7 } }, files)).toEqual({ x: null });
    expect(restoreBlobs({ x: { $blob: 0, extra: 1 } }, files)).toEqual({ x: { $blob: 0, extra: 1 } });
  });

  it('takes bytes as they are, with the same limits as base64', () => {
    const bytes = new Uint8Array([9, 9, 9]);
    expect(decodeUpload(bytes)).toBe(bytes);
    expect(() => decodeUpload(new Uint8Array(0))).toThrow();
    expect(() => decodeUpload(new Uint8Array(11), 'Ảnh', 10)).toThrow('quá lớn');
    expect(decodeUpload(btoa('abc'))).toEqual(new Uint8Array([97, 98, 99]));
  });
});

describe('articles keep their pictures (Plan AM)', async () => {
  const { imageKeysIn } = await import('../src/domain/media');
  const k1 = 'img/0123456789abcdef0123456789abcdef.webp';
  const k2 = 'img/fedcba9876543210fedcba9876543210.jpg';

  it('finds the library pictures in an article, once each', () => {
    expect(imageKeysIn(`![a](/api/public/media/${k1}) và ![b](/api/public/media/${k1})`, `/api/public/media/${k2}`)).toEqual([k1, k2]);
    expect(imageKeysIn('![x](https://drive.google.com/abc)', null, undefined)).toEqual([]);
  });

  it('deleting from the library removes the file only when no article or draft uses it', () => {
    const src = readFileSync(new URL('../src/domain/media.ts', import.meta.url), 'utf8');
    const del = src.slice(src.indexOf('export async function deleteMedia('));
    expect(del).toContain('const kept = await imageInUse(env, row.key);');
    expect(del).toContain('if (!kept) await env.MEDIA.delete(row.key);');
    expect(del).not.toMatch(/throw badRequest\(`Ảnh đang được dùng/);
    const use = src.slice(src.indexOf('export async function imageInUse('));
    expect(use).toContain('FROM posts');
    expect(use).toContain('FROM post_drafts');
    // Plan AN, fixed in the code since Plan CJ: a picture the public pages show keeps its file too.
    expect(use).toContain('if (siteContentUses(key)) return true;');
  });
});
