import { describe, expect, it } from 'vitest';
import { fitWithin, insertAtCursor, markdownImage } from './image-upload';

describe('fitWithin', () => {
  it.each([
    [4000, 3000, { width: 1600, height: 1200 }],
    [3000, 4000, { width: 1200, height: 1600 }],
    [800, 600, { width: 800, height: 600 }],
    [1600, 1600, { width: 1600, height: 1600 }],
    [0, 100, { width: 0, height: 0 }],
  ])('%i×%i → %j', (w, h, want) => {
    expect(fitWithin(w, h)).toEqual(want);
  });
});

describe('insertAtCursor', () => {
  it('inserts at the caret and replaces a selection', () => {
    expect(insertAtCursor('abcd', 2, 2, 'X')).toEqual({ text: 'abXcd', caret: 3 });
    expect(insertAtCursor('abcd', 1, 3, 'X')).toEqual({ text: 'aXd', caret: 2 });
  });

  it('clamps positions outside the text', () => {
    expect(insertAtCursor('ab', 10, 20, 'X')).toEqual({ text: 'abX', caret: 3 });
  });
});

describe('markdownImage', () => {
  it('uses the filename as alt text, without brackets that would break the syntax', () => {
    expect(markdownImage('/api/public/media/img/a.webp', 'Sự kiện [2026].jpg')).toBe(
      '\n\n![Sự kiện 2026](/api/public/media/img/a.webp)\n\n',
    );
    expect(markdownImage('/x', '.png')).toContain('![ảnh]');
  });
});

describe('mediaKeyOf (Plan AM)', async () => {
  const { mediaKeyOf } = await import('./image-upload');
  it('is the key the server gives the same bytes: img/<first 16 bytes of SHA-256>.<ext>', async () => {
    const bytes = new TextEncoder().encode('abc').buffer as ArrayBuffer;
    // SHA-256("abc") = ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad
    expect(await mediaKeyOf(bytes, 'image/webp')).toBe('img/ba7816bf8f01cfea414140de5dae2223.webp');
    expect(await mediaKeyOf(bytes, 'image/jpeg')).toBe('img/ba7816bf8f01cfea414140de5dae2223.jpg');
    expect(await mediaKeyOf(bytes, 'image/heic')).toBeNull();
  });
});
