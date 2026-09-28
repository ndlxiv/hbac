import { describe, expect, it } from 'vitest';
import { isHeic, isImageFile, isTiff } from './image-decode';
import { renameFor } from './image-upload';

const f = (name: string, type = '') => ({ name, type });

describe('isImageFile', () => {
  it('takes every image type, and known extensions when the browser gave no type', () => {
    for (const x of [f('a.jpg', 'image/jpeg'), f('a.png', 'image/png'), f('a.avif', 'image/avif'), f('a.bmp', 'image/bmp'), f('a.heic', 'image/heic'), f('IMG_1.HEIC'), f('scan.tif'), f('a.jfif')]) {
      expect(isImageFile(x), x.name).toBe(true);
    }
  });
  it('refuses SVG (it can carry script) and anything else', () => {
    expect(isImageFile(f('logo.svg', 'image/svg+xml'))).toBe(false);
    expect(isImageFile(f('logo.svg'))).toBe(false);
    expect(isImageFile(f('bill.pdf', 'application/pdf'))).toBe(false);
    expect(isImageFile(f('notes.docx'))).toBe(false);
  });
});

describe('isHeic / isTiff', () => {
  it('know the formats by type or by extension', () => {
    expect(isHeic(f('IMG_0042.HEIC'))).toBe(true);
    expect(isHeic(f('x', 'image/heif'))).toBe(true);
    expect(isHeic(f('a.jpg', 'image/jpeg'))).toBe(false);
    expect(isTiff(f('scan.tiff'))).toBe(true);
    expect(isTiff(f('x', 'image/tiff'))).toBe(true);
  });
});

describe('renameFor', () => {
  it('names the file after what it became', () => {
    expect(renameFor('IMG_0042.HEIC', 'image/webp')).toBe('IMG_0042.webp');
    expect(renameFor('scan.tiff', 'image/jpeg')).toBe('scan.jpg');
    expect(renameFor('.heic', 'image/webp')).toBe('anh.webp');
  });
});
