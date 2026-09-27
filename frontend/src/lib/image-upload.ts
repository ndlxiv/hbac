import { MEDIA_MAX_BYTES } from '@hbac/contract';

/**
 * Preparing a picture for upload, in the browser.
 *
 * A phone photo is 3–8 MB; an article image needs perhaps 300 KB. Shrinking
 * here saves the member's data plan, the Worker's request budget and R2
 * storage, and the server still checks every byte it receives.
 */

export const MAX_EDGE = 1600;

/** Scales (w, h) down to fit within `max` on the long edge; never scales up. */
export function fitWithin(w: number, h: number, max = MAX_EDGE): { width: number; height: number } {
  if (w <= 0 || h <= 0) return { width: 0, height: 0 };
  const scale = Math.min(1, max / Math.max(w, h));
  return { width: Math.round(w * scale), height: Math.round(h * scale) };
}

/** Replaces the selection [start, end) of `text` with `insert`; returns the new text and caret. */
export function insertAtCursor(text: string, start: number, end: number, insert: string): { text: string; caret: number } {
  const s = Math.max(0, Math.min(start, text.length));
  const e = Math.max(s, Math.min(end, text.length));
  return { text: text.slice(0, s) + insert + text.slice(e), caret: s + insert.length };
}

/** Markdown for an image on its own paragraph, with alt text from the filename. */
export function markdownImage(url: string, filename: string): string {
  const alt = filename.replace(/\.[^.]+$/, '').replace(/[[\]]/g, '').trim() || 'ảnh';
  return `\n\n![${alt}](${url})\n\n`;
}

const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

export function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ''));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

function canvasBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Downsizes to MAX_EDGE and re-encodes as WebP (JPEG where WebP encoding is
 * unsupported). GIFs pass through untouched so animation survives. If
 * re-encoding would make the file bigger, the original is kept.
 */
export async function prepareImage(file: File): Promise<{ filename: string; dataBase64: string; size: number }> {
  if (!ACCEPTED.includes(file.type)) throw new Error('Chỉ nhận ảnh JPEG, PNG, WebP hoặc GIF.');

  let out: Blob = file;
  if (file.type !== 'image/gif') {
    const bitmap = await createImageBitmap(file);
    const { width, height } = fitWithin(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    let encoded = await canvasBlob(canvas, 'image/webp', 0.85);
    // Browsers that cannot encode WebP silently return PNG instead.
    if (!encoded || encoded.type !== 'image/webp') encoded = await canvasBlob(canvas, 'image/jpeg', 0.85);
    if (encoded && encoded.size < file.size) out = encoded;
  }

  if (out.size > MEDIA_MAX_BYTES) throw new Error(`Ảnh quá lớn (tối đa ${MEDIA_MAX_BYTES / 1024 / 1024} MB).`);
  return { filename: file.name, dataBase64: await toBase64(out), size: out.size };
}
