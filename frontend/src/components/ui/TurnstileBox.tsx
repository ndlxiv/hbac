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
 * The bot check. Invisible for a real person ("interaction-only"): Cloudflare
 * shows a checkbox here only when it suspects a bot.
 */
export const TurnstileBox = forwardRef<TurnstileHandle>(function TurnstileBox(_props, ref) {
  const el = useRef<HTMLDivElement>(null);
  const api = useRef<TurnstileApi | null>(null);
  const widget = useRef<string | null>(null);
  const current = useRef('');
  const waiters = useRef<Array<(t: string) => void>>([]);

  const settle = (t: string) => {
    current.current = t;
    if (t) waiters.current.splice(0).forEach((w) => w(t));
  };

  useEffect(() => {
    let gone = false;
    loadTurnstile()
      .then((ts) => {
        if (gone || !el.current) return;
        api.current = ts;
        widget.current = ts.render(el.current, {
          sitekey: turnstileSiteKey(),
          action: 'auth',
          appearance: 'interaction-only',
          theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
          language: 'vi',
          callback: settle,
          'expired-callback': () => settle(''),
          // Let the widget retry by itself; we only forget the stale token.
          'error-callback': () => settle(''),
        });
      })
      .catch(() => {
        // Blocked (ad blocker, offline): anyone waiting gets '' and the server decides.
        waiters.current.splice(0).forEach((w) => w(''));
      });
    return () => {
      gone = true;
      if (api.current && widget.current) api.current.remove(widget.current);
    };
  }, []);

  useImperativeHandle(ref, () => ({
    token: () =>
      current.current
        ? Promise.resolve(current.current)
        : new Promise<string>((resolve) => {
            waiters.current.push(resolve);
            setTimeout(() => {
              waiters.current = waiters.current.filter((w) => w !== resolve);
              resolve('');
            }, WAIT_MS);
          }),
    reset: () => {
      current.current = '';
      if (api.current && widget.current) api.current.reset(widget.current);
    },
  }));

  // Empty unless Cloudflare asks for a tick; then the checkbox appears here, centred.
  return <div ref={el} data-testid="turnstile" className="flex justify-center empty:hidden" />;
});
