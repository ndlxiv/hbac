import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { loadTurnstile, turnstileSiteKey, type TurnstileApi } from '../../lib/turnstile';

export interface TurnstileHandle {
  /**
   * The current token, waiting for it if the check is still running (a fast
   * typist or a password manager can beat it). Resolves to '' if it never
   * comes: the server then decides, and refuses only when the check is on.
   */
  token(): Promise<string>;
  /** Tokens are single-use: call after every submit to get a fresh one. */
  reset(): void;
}

const WAIT_MS = 15_000;

/**
 * The bot check, always on show above the button it guards (decided
 * 28/09/2026). Cloudflare decides who must tick the box; everyone else sees it
 * turn to a green tick by itself. `onReady` says when a token is in hand, so
 * the button can wait for it.
 */
export const TurnstileBox = forwardRef<TurnstileHandle, { onReady?: (ready: boolean) => void }>(function TurnstileBox({ onReady }, ref) {
  const el = useRef<HTMLDivElement>(null);
  const api = useRef<TurnstileApi | null>(null);
  const widget = useRef<string | null>(null);
  const current = useRef('');
  const waiters = useRef<Array<(t: string) => void>>([]);
  // No widget on this address (staging), or its script could not load: there is no token to wait for.
  const absent = useRef(!turnstileSiteKey());

  const ready = useRef(onReady);
  ready.current = onReady;

  const settle = (t: string) => {
    current.current = t;
    ready.current?.(!!t);
    if (t) waiters.current.splice(0).forEach((w) => w(t));
  };

  useEffect(() => {
    let gone = false;
    const sitekey = turnstileSiteKey();
    // No widget for this address: nothing to wait for, the server decides.
    if (!sitekey) {
      ready.current?.(true);
      return;
    }
    ready.current?.(false);
    loadTurnstile()
      .then((ts) => {
        if (gone || !el.current) return;
        api.current = ts;
        widget.current = ts.render(el.current, {
          sitekey,
          action: 'auth',
          appearance: 'always',
          theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
          language: 'vi',
          callback: settle,
          'expired-callback': () => settle(''),
          // Let the widget retry by itself; we only forget the stale token.
          'error-callback': () => settle(''),
        });
      })
      .catch(() => {
        // Blocked (ad blocker, offline): the button is released and the server decides.
        absent.current = true;
        ready.current?.(true);
        waiters.current.splice(0).forEach((w) => w(''));
      });
    return () => {
      gone = true;
      if (api.current && widget.current) api.current.remove(widget.current);
    };
  }, []);

  useImperativeHandle(ref, () => ({
    token: () =>
      // Without a widget the request goes at once: waiting here held every sign-in on staging for the full 15 s.
      absent.current || current.current
        ? Promise.resolve(current.current)
        : new Promise<string>((resolve) => {
            waiters.current.push(resolve);
            setTimeout(() => {
              waiters.current = waiters.current.filter((w) => w !== resolve);
              resolve('');
            }, WAIT_MS);
          }),
    reset: () => {
      if (!api.current || !widget.current) return;
      current.current = '';
      ready.current?.(false);
      api.current.reset(widget.current);
    },
  }));

  // Space kept for the widget (65 px tall) so the button does not jump when it appears.
  // Cloudflare draws a 1 px light border inside its frame, which no style of ours can
  // reach. The widget's own box is clipped 2 px in on every side, with rounded corners,
  // at whatever size the widget takes (300 px, or narrower on a phone's sign-in card).
  // 2 px, not 1: the sign-in card is centred on the screen, so the widget often sits on
  // half a pixel (y = 616.5 on a 1920×1080 screen) or on a 125 %/150 % scaled laptop,
  // and a 1 px clip then left a light line along its top edge in dark mode (17/10/2026).
  // No line height: the frame is inline, and the gap a line leaves under it had kept
  // the bottom border inside the clip.
  return turnstileSiteKey() ? (
    <div className="flex min-h-[65px] justify-center">
      <div ref={el} data-testid="turnstile" className="text-[0px] leading-[0] [clip-path:inset(2px_round_9px)]" />
    </div>
  ) : null;
});
