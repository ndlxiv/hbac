import { describe, expect, it } from 'vitest';
import { resized, srcSetFor, srcSetUpTo } from './image-variants';

describe('image variants (Plan AE 2.2)', () => {
  it('makes smaller copies of the site pictures only', () => {
    expect(resized('/api/public/media/img/abc.webp', 480)).toBe('/cdn-cgi/image/width=480,quality=80,format=auto,fit=scale-down/api/public/media/img/abc.webp');
    expect(resized('https://drive.google.com/x', 480)).toBeNull();
    expect(resized('//evil.example/x.png', 480)).toBeNull();
    expect(resized('/cdn-cgi/image/width=1/x.png', 480)).toBeNull();
  });
  it('lists the copies, the largest a copy at the width of the original, never the original', () => {
    const c = (w: number) => `/cdn-cgi/image/width=${w},quality=80,format=auto,fit=scale-down/api/public/media/img/a.webp ${w}w`;
    expect(srcSetFor('/api/public/media/img/a.webp', [480, 800])).toBe([c(480), c(800), c(1280), c(1600)].join(', '));
    expect(srcSetFor('/api/public/media/img/a.webp', [960, 1600, 480], 2048)).toBe([c(480), c(960), c(1280), c(1600), c(2048)].join(', '));
    // No step above a small original.
    expect(srcSetFor('/api/public/media/img/a.webp', [320, 640], 800)).toBe([c(320), c(640), c(800)].join(', '));
    expect(srcSetFor('/api/public/media/img/a.webp', [480])).not.toMatch(/(^|, )\/api\/public/);
    expect(srcSetFor('https://example.com/a.jpg', [480])).toBeUndefined();
  });
  it('lists only the copies asked for when the largest useful one is known (news cards)', () => {
    const c = (w: number) => `/cdn-cgi/image/width=${w},quality=80,format=auto,fit=scale-down/api/public/media/img/a.webp ${w}w`;
    expect(srcSetUpTo('/api/public/media/img/a.webp', [800, 480, 800])).toBe([c(480), c(800)].join(', '));
    expect(srcSetUpTo('/api/public/media/img/a.webp', [480, 800])).not.toMatch(/width=(1280|1600)/);
    expect(srcSetUpTo('https://example.com/a.jpg', [480])).toBeUndefined();
  });
});
