/**
 * Smaller copies of the site's own pictures, made by Cloudflare's image
 * transformations (Plan AE 2.2): a news card shows its cover at most about
 * 640 px wide but used to download the 1600 px upload. Only pictures on the
 * site itself (a path): an outside link is shown as it is.
 *
 * Transformations are switched on per zone in the Cloudflare dashboard. Until
 * they are, those addresses fail and `dropVariants` puts the original back, so
 * a picture never shows broken.
 */

const own = (url: string) => url.startsWith('/') && !url.startsWith('//') && !url.startsWith('/cdn-cgi/');

/** The address of a copy `width` px wide (never wider than the original), or null for an outside picture. */
export function resized(url: string, width: number): string | null {
  return own(url) ? `/cdn-cgi/image/width=${width},quality=80,format=auto,fit=scale-down${url}` : null;
}

/** srcset for a picture shown at up to `widths`, the original last; undefined for an outside picture. */
export function srcSetFor(url: string, widths: readonly number[], originalWidth = 1600): string | undefined {
  if (!own(url)) return undefined;
  return [...widths.map((w) => `${resized(url, w)} ${w}w`), `${url} ${originalWidth}w`].join(', ');
}

/** onError: the copies failed (transformations off), so show the original. */
export function dropVariants(img: HTMLImageElement, original: string): void {
  if (!img.getAttribute('srcset')) return;
  img.removeAttribute('srcset');
  img.removeAttribute('sizes');
  img.src = original;
}
