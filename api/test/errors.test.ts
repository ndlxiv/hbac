import { describe, expect, it } from 'vitest';
import { AppError, badRequest, forbidden, tooManyRequests, unauthorized } from '../src/lib/errors';

/**
 * The log level the router assigns is derived from the status, so these pin
 * the statuses that decide whether a failure shows up as WARN (a blocked
 * attempt worth noticing) or INFO (an ordinary validation miss).
 */
describe('AppError', () => {
  it('carries a code the client may see and a context it may not', () => {
    const e = new AppError('LOGIN_FAILED', 401, 'attempt 3/5 · a@b.c');
    expect(e.code).toBe('LOGIN_FAILED');
    expect(e.context).toBe('attempt 3/5 · a@b.c');
    // The message the client receives is the code alone — context never joins it.
    expect(e.message).toBe('LOGIN_FAILED');
  });

  it('defaults context to undefined so a log line simply omits it', () => {
    expect(new AppError('X', 400).context).toBeUndefined();
  });

  it.each([
    [unauthorized('AUTH_INVALID', 'ctx'), 401],
    [forbidden('ctx'), 403],
    [tooManyRequests('OTP_COOLDOWN', 'ctx'), 429],
    [badRequest('nope'), 400],
  ])('assigns the status that drives the log level', (err, status) => {
    expect(err.status).toBe(status);
  });

  it('marks blocked attempts with statuses the router logs as WARN', () => {
    // 401/403/429 are the "someone tried something they could not do" set.
    for (const e of [unauthorized(), forbidden(), tooManyRequests('LOGIN_LOCKED')]) {
      expect([401, 403, 429]).toContain(e.status);
    }
  });
});
