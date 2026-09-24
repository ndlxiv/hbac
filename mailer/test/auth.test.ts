import { describe, expect, it } from 'vitest';
import { MAX_SKEW_MS, sign, verify } from '../src/auth.js';

const SECRET = 'secret';
const BODY = '{"to":"a@b.c"}';

describe('verify', () => {
  const now = 1_700_000_000_000;
  const ts = String(now);
  const good = sign(SECRET, ts, BODY);

  it('accepts a correctly signed, fresh request', () => {
    expect(verify(SECRET, ts, good, BODY, now)).toEqual({ ok: true });
  });

  it('refuses when the server has no secret configured', () => {
    // Fail closed: an unset secret must not mean "accept everything".
    expect(verify('', ts, good, BODY, now).ok).toBe(false);
  });

  it('refuses a missing signature or timestamp', () => {
    expect(verify(SECRET, undefined, good, BODY, now).ok).toBe(false);
    expect(verify(SECRET, ts, undefined, BODY, now).ok).toBe(false);
  });

  it('refuses a signature made with a different secret', () => {
    expect(verify(SECRET, ts, sign('other', ts, BODY), BODY, now).ok).toBe(false);
  });

  it('refuses a replay from outside the time window', () => {
    const stale = String(now - MAX_SKEW_MS - 1000);
    expect(verify(SECRET, stale, sign(SECRET, stale, BODY), BODY, now).ok).toBe(false);
  });

  it('refuses a timestamp from the future', () => {
    // Otherwise a captured request could be pre-signed and replayed for ever.
    const future = String(now + MAX_SKEW_MS + 1000);
    expect(verify(SECRET, future, sign(SECRET, future, BODY), BODY, now).ok).toBe(false);
  });

  it('refuses a non-numeric timestamp without throwing', () => {
    expect(verify(SECRET, 'not-a-number', good, BODY, now).ok).toBe(false);
  });

  it('refuses a signature of the wrong length without throwing', () => {
    // timingSafeEqual throws on mismatched lengths; the guard must come first.
    expect(() => verify(SECRET, ts, 'abc', BODY, now)).not.toThrow();
    expect(verify(SECRET, ts, 'abc', BODY, now).ok).toBe(false);
  });
});
