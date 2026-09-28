/**
 * Reading a picture of any common format in the browser (Plan W).
 *
 * The browser's own decoder handles JPEG, PNG, WebP, GIF, AVIF and BMP
 * everywhere, and HEIC and TIFF in Safari. Chrome, Edge and Firefox cannot read
 * HEIC (iPhone photos) or TIFF (scanners): for those two a decoder is loaded,
 * only when such a file is actually picked, so nobody else downloads it.
 */

const IMAGE_EXT = /\.(jpe?g|jfif|png|webp|gif|avif|bmp|heic|heif|tiff?)$/i;

type Named = { type: string; name: string };

/** A picture we can try to read: any image type except SVG (which can carry script), or a known extension when the browser gave no type. */
export function isImageFile(f: Named): boolean {
  if (/svg/i.test(f.type) || /\.svgz?$/i.test(f.name)) return false;
  return f.type.startsWith('image/') || IMAGE_EXT.test(f.name);
}

export const isHeic = (f: Named): boolean => /^image\/hei[cf]/i.test(f.type) || /\.hei[cf]$/i.test(f.name);
export const isTiff = (f: Named): boolean => /^image\/tiff?$/i.test(f.type) || /\.tiff?$/i.test(f.name);

/** Decodes a picked file to a bitmap, falling back to a loaded decoder for HEIC and TIFF. */
export async function decodeImage(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file);
  } catch {
    if (isHeic(file)) {
      const { default: heic2any } = await import('heic2any');
      const jpeg = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 });
      return createImageBitmap(Array.isArray(jpeg) ? jpeg[0]! : jpeg);
    }
    if (isTiff(file)) {
      const { default: UTIF } = await import('utif');
      const buf = await file.arrayBuffer();
      const [page] = UTIF.decode(buf);
      if (!page) throw new Error(`Không đọc được ảnh ${file.name}.`);
      UTIF.decodeImage(buf, page);
      const rgba = new Uint8ClampedArray(UTIF.toRGBA8(page));
      return createImageBitmap(new ImageData(rgba, page.width, page.height));
    }
    throw new Error(`Không đọc được ảnh ${file.name}.`);
  }
}
