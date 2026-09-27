import type { Env } from '../env';
import { AppError } from './errors';

/**
 * The bot check on the sign-in screen: Cloudflare Turnstile in managed mode.
 *
 * A real person is rarely asked anything; Cloudflare shows a checkbox only when
 * it suspects a bot. The browser gets a one-time token and sends it with the
 * request; we ask Cloudflare whether it is genuine BEFORE looking at the
 * password or sending any email, so a bot never reaches the expensive or
 * sensitive part.
 *
 * Off until TURNSTILE_SECRET is set. When it is set, anything short of a
 * confirmed pass is refused, including Cloudflare being unreachable.
 */

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
/** The widget on the login screen declares this action; a token minted for anything else is refused. */
export const TURNSTILE_ACTION = 'auth';

interface SiteverifyResult {
  success: boolean;
  action?: string;
  'error-codes'?: string[];
}

export async function verifyHuman(env: Env, token: unknown, where: string): Promise<void> {
  if (!env.TURNSTILE_SECRET) return;
  const response = typeof token === 'string' ? token.trim() : '';
  // Tokens are at most 2048 characters (Cloudflare's own limit).
  if (!response || response.length > 2048) throw new AppError('BOT_CHECK_FAILED', 400, `${where}: no token`);

  let result: SiteverifyResult | null = null;
  try {
    const body = new FormData();
    body.append('secret', env.TURNSTILE_SECRET);
    body.append('response', response);
    const res = await fetch(VERIFY_URL, { method: 'POST', body });
    result = (await res.json()) as SiteverifyResult;
  } catch (e) {
    throw new AppError('BOT_CHECK_FAILED', 400, `${where}: siteverify unreachable ${String(e)}`);
  }
  // Test keys answer without an action; real ones carry the widget's.
  const actionOk = !result.action || result.action === TURNSTILE_ACTION;
  if (!result.success || !actionOk) {
    throw new AppError('BOT_CHECK_FAILED', 400, `${where}: ${(result['error-codes'] ?? []).join(',') || `action ${result.action}`}`);
  }
}
