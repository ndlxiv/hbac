import { describe, expect, it } from 'vitest';
import { resized, srcSetFor } from './image-variants';

describe('image variants (Plan AE 2.2)', () => {
  it('makes smaller copies of the site pictures only', () => {
    expect(resized('/api/public/media/img/abc.webp', 480)).toBe('/cdn-cgi/image/width=480,quality=80,format=auto,fit=scale-down/api/public/media/img/abc.webp');
    expect(resized('https://drive.google.com/x', 480)).toBeNull();
    expect(resized('//evil.example/x.png', 480)).toBeNull();
    expect(resized('/cdn-cgi/image/width=1/x.png', 480)).toBeNull();
  });
  it('lists the copies, then the original', () => {
    expect(srcSetFor('/api/public/media/img/a.webp', [480, 800])).toBe(
      '/cdn-cgi/image/width=480,quality=80,format=auto,fit=scale-down/api/public/media/img/a.webp 480w, /cdn-cgi/image/width=800,quality=80,format=auto,fit=scale-down/api/public/media/img/a.webp 800w, /api/public/media/img/a.webp 1600w',
    );
    expect(srcSetFor('https://example.com/a.jpg', [480])).toBeUndefined();
  });
});
