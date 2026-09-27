/**
 * Cloudflare Turnstile, the bot check on the sign-in screen.
 *
 * The script is loaded on demand, only by that screen, so no other page pays
 * for it. The site key is public by design (it is in every page that shows the
 * widget); the secret lives only on the server (TURNSTILE_SECRET).
 */

/** The widget for hbac.io.vn and hbac.ndlxiv.workers.dev (Cloudflare dashboard → Turnstile). */
const SITE_KEY = '0x4AAAAAAFFNAhwNLMJRBBkM';
/** Cloudflare's always-passing test key, for local development (pairs with the test secret in .dev.vars). */
const TEST_SITE_KEY = '1x00000000000000000000AA';

export const turnstileSiteKey = (hostname = location.hostname) =>
  hostname === 'localhost' || hostname === '127.0.0.1' ? TEST_SITE_KEY : SITE_KEY;

export interface TurnstileApi {
  render(
    el: HTMLElement,
    opts: {
      sitekey: string;
      action?: string;
      appearance?: 'always' | 'execute' | 'interaction-only';
      theme?: 'light' | 'dark' | 'auto';
      language?: string;
      callback?: (token: string) => void;
      'expired-callback'?: () => void;
      'error-callback'?: () => boolean | void;
    },
  ): string;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loading: Promise<TurnstileApi> | null = null;

/** Loads the Turnstile script once; later calls share the same promise. */
export function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile missing')));
    s.onerror = () => {
      loading = null;
      reject(new Error('turnstile blocked'));
    };
    document.head.appendChild(s);
  });
  return loading;
}
