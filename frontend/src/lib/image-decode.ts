/**
 * Reading a picture of any common format in the browser (Plan W).
 *
 * The browser's own decoder handles JPEG, PNG, WebP, GIF, AVIF and BMP
 * everywhere, and HEIC and TIFF in Safari (so on every iPhone). Chrome, Edge and
 * Firefox cannot read TIFF (scanners): a small decoder is loaded, only when such
 * a file is picked. They cannot read HEIC either, and that stays so (decided
 * 28/09/2026): the only decoders need eval, which the CSP rightly refuses, so
 * the member is told to convert the photo to JPG.
 */

export const HEIC_UNSUPPORTED = 'Trình duyệt này chưa đọc được ảnh HEIC. Hãy đổi ảnh sang JPG, hoặc tải lên từ iPhone.';

const IMAGE_EXT = /\.(jpe?g|jfif|png|webp|gif|avif|bmp|heic|heif|tiff?)$/i;

type Named = { type: string; name: string };

/** A picture we can try to read: any image type except SVG (which can carry script), or a known extension when the browser gave no type. */
export function isImageFile(f: Named): boolean {
  if (/svg/i.test(f.type) || /\.svgz?$/i.test(f.name)) return false;
  return f.type.startsWith('image/') || IMAGE_EXT.test(f.name);
}

export const isHeic = (f: Named): boolean => /^image\/hei[cf]/i.test(f.type) || /\.hei[cf]$/i.test(f.name);
export const isTiff = (f: Named): boolean => /^image\/tiff?$/i.test(f.type) || /\.tiff?$/i.test(f.name);

/** Decodes a picked file to a bitmap, falling back to a loaded decoder for TIFF; HEIC the browser cannot read is refused with a clear message. */
export async function decodeImage(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file);
  } catch {
    if (isHeic(file)) throw new Error(HEIC_UNSUPPORTED);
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
