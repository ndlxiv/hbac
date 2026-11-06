import { createHash } from 'node:crypto';

export const PLACEHOLDER = "'sha256-REPLACED_AT_BUILD'";

/**
 * The page with the CSP placeholder replaced by the hash of each inline script, or null with why.
 *
 * Line endings become LF first: a browser turns CRLF into LF before it hashes a script (HTML's
 * input preprocessing), so hashing a CRLF file (a Windows checkout) pinned bytes no browser ever
 * computes, and the theme script was refused.
 */
export function pinInlineScripts(source) {
  const html = String(source).replace(/\r\n?/g, '\n');
  if (!html.includes(PLACEHOLDER)) return { error: `placeholder ${PLACEHOLDER} not found in dist/index.html` };
  // Inline scripts only: a <script src=...> has no body to hash.
  const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  if (inline.length === 0) return { error: 'no inline <script> found; the CSP hash would protect nothing' };
  const hashes = inline.map((body) => `'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`).join(' ');
  return { html: html.replace(PLACEHOLDER, hashes), hashes, count: inline.length };
}
