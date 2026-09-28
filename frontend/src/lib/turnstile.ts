/**
 * Cloudflare Turnstile, the bot check on the sign-in screen.
 *
 * The script is loaded on demand, only by that screen, so no other page pays
 * for it. The site key is public by design (it is in every page that shows the
 * widget); the secret lives only on the server (TURNSTILE_SECRET).
 */

/** The widget "HBAC Hub" (Cloudflare dashboard → Turnstile). */
const SITE_KEY = '0x4AAAAAAFFNAhwNLMJRBBkM';
/** The hostnames that widget lists. Anywhere else it would only error, so it is not shown. */
const WIDGET_HOSTS = ['hbac.io.vn', 'hbac.ndlxiv.workers.dev'];
/** Cloudflare's always-passing test key, for local development (pairs with the test secret in .dev.vars). */
const TEST_SITE_KEY = '1x00000000000000000000AA';

/**
 * The key for this address, or null where no widget is registered (staging,
 * until its hostname is added in the dashboard): the screen then shows no
 * check and the server decides, which with no TURNSTILE_SECRET means none.
 */
export const turnstileSiteKey = (hostname = location.hostname): string | null =>
  hostname === 'localhost' || hostname === '127.0.0.1' ? TEST_SITE_KEY : WIDGET_HOSTS.includes(hostname) ? SITE_KEY : null;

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
