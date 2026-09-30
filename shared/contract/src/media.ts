/**
 * Images uploaded to the club's own storage (R2), for article covers and
 * article bodies. Pasting an external https link still works; this is an
 * addition, not a replacement.
 */

/** Where uploaded images are served from. Public, read-only, bytes only. */
export const MEDIA_PATH_PREFIX = '/api/public/media/';

/** Content-addressed: img/<sha256 prefix>.<ext>. The only key shape ever served. */
export const MEDIA_KEY_PATTERN = /^img\/[0-9a-f]{32}\.(?:webp|jpg|png|gif)$/;

/** Decoded size limit. The client downsizes before sending, so this is a backstop. */
export const MEDIA_MAX_BYTES = 5 * 1024 * 1024;

export const mediaUrl = (key: string) => `${MEDIA_PATH_PREFIX}${key}`;

export interface MediaItem {
  id: number;
  key: string;
  /** Same-origin path, usable directly in <img src> and in Markdown. */
  url: string;
  contentType: string;
  size: number;
  originalName: string;
  uploadedByName: string;
  createdAt: string;
  /** Titles of posts currently using it. Deleting is refused while non-empty. */
  usedBy: string[];
}

/**
 * An uploaded file's bytes: base64 (no data: prefix), or the bytes themselves,
 * which the browser sends as multipart instead of JSON (Plan AM: a third
 * lighter, no encoding on either side) and the server receives as a Uint8Array.
 */
export type UploadBytes = string | BlobLike | Uint8Array;

/** A browser Blob or File, described by what is used of it (the contract has no DOM types). */
export interface BlobLike {
  readonly size: number;
  readonly type: string;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface UploadImageInput {
  filename: string;
  /** The file's bytes (UploadBytes). */
  dataBase64: UploadBytes;
}
