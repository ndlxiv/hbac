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
  // reach: the widget sits 1 px outside a rounded box that clips it, so the border is
  // cut away and its logo and links stay whole.
  return turnstileSiteKey() ? (
    <div className="flex min-h-[63px] justify-center">
      <div className="overflow-hidden rounded-[10px]">
        <div ref={el} data-testid="turnstile" className="-m-px" />
      </div>
    </div>
  ) : null;
});
