import type { UploadBytes } from './media.js';
/**
 * Member avatars (Plan AA).
 *
 * Served without a session, because an <img> cannot send the bearer token, at
 * an address nobody can guess: the key is a hash of the picture's bytes, and
 * which member a key belongs to is only told by signed-in APIs (decided
 * 29/09/2026). Only the member themselves changes their picture.
 */

/** Where avatars are served from. Public, read-only, bytes only, R2 only. */
export const AVATAR_PATH_PREFIX = '/api/public/avatars/';

/** Content-addressed: avatar/<sha256 prefix>.<ext>. Never matches an article image (img/…) or a receipt (receipt/…). */
export const AVATAR_KEY_PATTERN = /^avatar\/[0-9a-f]{32}\.(?:webp|jpg|png)$/;

/** Decoded size limit. The browser sends about 20–60 KB; this is a backstop. */
export const AVATAR_MAX_BYTES = 1024 * 1024;

/** Side of the square the browser crops to, in pixels: 512 since Plan CX, so the picture opened large stays sharp (256 before). */
export const AVATAR_SIZE = 512;

export const avatarUrl = (key: string) => `${AVATAR_PATH_PREFIX}${key}`;

export interface AvatarInput {
  /** The cropped picture's bytes, base64 (no data: prefix). */
  dataBase64: UploadBytes;
}
