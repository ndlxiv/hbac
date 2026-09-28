import { MEDIA_MAX_BYTES } from '@hbac/contract';
import { decodeImage, isImageFile } from './image-decode';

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

/** What the server stores (it sniffs the bytes); anything else is re-encoded here first. */
const STORED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

/** Files normalizeImage made, so a second pass (at upload) does not re-encode them. */
const normalized = new WeakSet<Blob>();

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

/** "IMG_0042.HEIC" → "IMG_0042.webp" when the bytes changed format. */
export function renameFor(name: string, type: string): string {
  const ext = type === 'image/webp' ? 'webp' : type === 'image/jpeg' ? 'jpg' : type === 'image/png' ? 'png' : 'gif';
  const base = name.replace(/\.[^.]+$/, '') || 'anh';
  return `${base}.${ext}`;
}

/**
 * Any picture a member picks, ready to upload: downsized to MAX_EDGE and
 * re-encoded as WebP (JPEG where WebP encoding is unsupported). HEIC, TIFF,
 * AVIF and BMP always become WebP, since the server stores none of them. GIFs
 * pass through untouched so animation survives. A JPEG, PNG or WebP keeps its
 * original bytes when re-encoding would not make it smaller.
 */
export async function normalizeImage(file: File): Promise<File> {
  if (normalized.has(file)) return file;
  if (!isImageFile(file)) throw new Error(`${file.name} không phải ảnh.`);

  let out: Blob = file;
  if (file.type !== 'image/gif') {
    const bitmap = await decodeImage(file);
    const { width, height } = fitWithin(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    let encoded = await canvasBlob(canvas, 'image/webp', 0.85);
    // Browsers that cannot encode WebP silently return PNG instead.
    if (!encoded || encoded.type !== 'image/webp') encoded = await canvasBlob(canvas, 'image/jpeg', 0.85);
    const keepOriginal = STORED.includes(file.type) && (!encoded || encoded.size >= file.size);
    if (!keepOriginal) {
      if (!encoded) throw new Error(`Không chuyển được ảnh ${file.name}.`);
      out = encoded;
    }
  }

  if (out.size > MEDIA_MAX_BYTES) throw new Error(`Ảnh quá lớn (tối đa ${MEDIA_MAX_BYTES / 1024 / 1024} MB).`);
  const ready = out === file ? file : new File([out], renameFor(file.name, out.type), { type: out.type });
  normalized.add(ready);
  return ready;
}

/** A picture as the upload actions take it. */
export async function prepareImage(file: File): Promise<{ filename: string; dataBase64: string; size: number }> {
  const ready = await normalizeImage(file);
  return { filename: ready.name, dataBase64: await toBase64(ready), size: ready.size };
}
