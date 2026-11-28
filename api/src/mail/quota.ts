/**
 * Recognises "you have hit a sending limit" among generic delivery failures.
 *
 * Ported from ediploma-v5's EmailQuotaDetector. It matters because the two
 * cases need opposite responses: a quota error means stop the batch and tell an
 * admin, while an ordinary failure means skip this address and carry on. Both
 * arrive as an exception with a vendor-specific message, so matching on the
 * message is the only signal available.
 */

const QUOTA_MARKERS = [
  // SMTP enhanced status code for "mailbox full / quota"
  '5.4.5',
  '4.4.5',
  // Gmail SMTP
  'daily user sending quota exceeded',
  'daily user sending limit exceeded',
  'daily sending quota exceeded',
  'daily sending limit exceeded',
  'you have reached a limit for sending mail',
  // Google API / OAuth REST
  'dailylimitexceeded',
  'daily_limit_exceeded',
  'quotaexceeded',
  'ratelimitexceeded',
  // Cloudflare Email Service (Plan CV): E_DAILY_LIMIT_EXCEEDED matches 'daily_limit_exceeded' above
  'rate_limit_exceeded',
  // AWS SES
  'daily message quota exceeded',
  'dailyquotaexceeded',
  'throttling',
  // Generic HTTP providers (Resend, Brevo, …)
  'too many requests',
  'rate limit',
] as const;

export function isQuotaExceeded(error: unknown): boolean {
  const seen = new Set<unknown>();
  let current: unknown = error;

  // Walk the cause chain: providers commonly wrap the real reason.
  while (current && !seen.has(current)) {
    seen.add(current);
    const message = String((current as Error)?.message ?? current).toLowerCase();
    if (message && QUOTA_MARKERS.some((m) => message.includes(m))) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}
