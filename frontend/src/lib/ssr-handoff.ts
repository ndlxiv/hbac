/**
 * The hand-over from the article the Worker rendered into the page's HTML to the real page (Plan DL 1).
 *
 * The Worker's markup is only the article (`api/src/article-ssr.tsx`): the header, the router, the theme and the rest
 * are not rendered there, so React cannot hydrate it (it would find a different tree and throw it away, with a flash).
 * Instead the app is built beside it, out of sight, and swapped in once its article is on screen and its fonts have
 * arrived: the reader sees the text from the first byte and never an empty frame or a skeleton in between.
 * If the real page is slow, broken or on another route, the swap still happens after `MAX_WAIT_MS`.
 */
export const SSR_SELECTOR = '[data-ssr-article]';
const MAX_WAIT_MS = 6000;
const FONT_WAIT_MS = 1200;

/** A container for the app to render into while the Worker's markup is still the page. */
export function hiddenHost(container: HTMLElement): HTMLElement {
  const host = document.createElement('div');
  // Out of the flow (the page's height stays the markup's), laid out for real (so what measures sees real sizes), unseen and unreachable.
  host.style.cssText = 'position:absolute;top:0;left:0;right:0;visibility:hidden;pointer-events:none';
  host.setAttribute('inert', '');
  host.setAttribute('aria-hidden', 'true');
  container.append(host);
  return host;
}

export function handOver(host: HTMLElement, ssr: Element): void {
  let done = false;
  const swap = () => {
    if (done) return;
    done = true;
    observer.disconnect();
    window.clearTimeout(timer);
    // One synchronous step: no frame shows both, or neither.
    ssr.remove();
    host.removeAttribute('style');
    host.removeAttribute('inert');
    host.removeAttribute('aria-hidden');
  };
  const ready = () => {
    if (!host.querySelector('article')) return;
    observer.disconnect();
    const fonts = (document as Document & { fonts?: { ready: Promise<unknown> } }).fonts;
    // The page's own text face is still on its way when the article is first drawn: wait for it (briefly), so the swap does not reflow the text.
    void Promise.race([fonts?.ready, new Promise((r) => window.setTimeout(r, FONT_WAIT_MS))]).then(swap, swap);
  };
  const observer = new MutationObserver(ready);
  observer.observe(host, { childList: true, subtree: true });
  const timer = window.setTimeout(swap, MAX_WAIT_MS);
  ready();
}
