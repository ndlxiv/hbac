import { MEDIA_MAX_BYTES } from '@hbac/contract';
import { badRequest } from './errors';

/**
 * Deciding what an upload IS, from its bytes.
 *
 * The filename and any declared type are ignored: both are whatever the
 * client says. SVG is deliberately absent — it is XML that can carry script,
 * and served from our origin it would run with our cookies and storage.
 */

export interface ImageType {
  mime: 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp';
  ext: 'jpg' | 'png' | 'gif' | 'webp';
}

const startsWith = (b: Uint8Array, sig: number[], at = 0) => sig.every((v, i) => b[at + i] === v);
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

export function sniffImage(bytes: Uint8Array): ImageType | null {
  if (bytes.length < 12) return null;
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return { mime: 'image/jpeg', ext: 'jpg' };
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { mime: 'image/png', ext: 'png' };
  if (startsWith(bytes, ascii('GIF87a')) || startsWith(bytes, ascii('GIF89a'))) return { mime: 'image/gif', ext: 'gif' };
  if (startsWith(bytes, ascii('RIFF')) && startsWith(bytes, ascii('WEBP'), 8)) return { mime: 'image/webp', ext: 'webp' };
  return null;
}

const sizeLabel = (n: number) => (n >= 1024 * 1024 ? `${n / 1024 / 1024} MB` : `${n / 1024} KB`);

/** Base64 → bytes, refusing anything over the limit BEFORE decoding it. */
export function decodeUpload(b64: unknown, what = 'Ảnh', max = MEDIA_MAX_BYTES): Uint8Array {
  // The bytes themselves, from a multipart upload (Plan AM): no decoding, the same limits.
  if (b64 instanceof Uint8Array) {
    if (b64.length === 0) throw badRequest(`Chưa chọn ${what.toLowerCase()}.`);
    if (b64.length > max) throw badRequest(`${what} quá lớn (tối đa ${sizeLabel(max)}).`);
    return b64;
  }
  const s = String(b64 ?? '').replace(/^data:[^,]*,/, '').replace(/\s+/g, '');
  if (!s) throw badRequest(`Chưa chọn ${what.toLowerCase()}.`);
  // 4 base64 chars carry 3 bytes; checking the length first keeps a 100 MB
  // body from being decoded just to be refused.
  if (Math.floor((s.length * 3) / 4) > max + 3) {
    throw badRequest(`${what} quá lớn (tối đa ${sizeLabel(max)}).`);
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(s)) throw badRequest(`Dữ liệu ${what.toLowerCase()} không hợp lệ.`);
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  if (out.length > max) throw badRequest(`${what} quá lớn (tối đa ${sizeLabel(max)}).`);
  return out;
}

/** Content address: identical bytes always get the same key, so re-uploads dedupe. */
export async function mediaKeyFor(bytes: Uint8Array, ext: ImageType['ext'], folder: 'img' | 'avatar' = 'img'): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const hex = [...digest.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${folder}/${hex}.${ext}`;
}

/** A display-safe original filename: no path, bounded length. */
export function cleanFilename(raw: unknown): string {
  const base = String(raw ?? '').split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex -- control characters are what this matches, on purpose
  return base.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 120);
}
