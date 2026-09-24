import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Verifies the signature Apps Script attaches to every mail request.
 *
 * The scheme must match `signMailRequest_` in backend/src/61_mail_transport.js
 * exactly: HMAC-SHA256 over `timestamp + "." + rawBody`, hex-encoded. The
 * cross-boundary test in test/signature-compat.test.ts pins that agreement, so
 * changing one side without the other fails CI rather than production.
 */
export const SIGNATURE_HEADER = 'x-hbac-signature';
export const TIMESTAMP_HEADER = 'x-hbac-timestamp';

/** How far out of date a request may be. Bounds the replay window. */
export const MAX_SKEW_MS = 5 * 60 * 1000;

export function sign(secret: string, timestamp: string, rawBody: string): string {
  return createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
}

export type VerifyResult = { ok: true } | { ok: false; reason: string };

export function verify(
  secret: string,
  timestamp: string | undefined,
  signature: string | undefined,
  rawBody: string,
  now = Date.now(),
): VerifyResult {
  if (!secret) return { ok: false, reason: 'server missing MAILER_SHARED_SECRET' };
  if (!timestamp || !signature) return { ok: false, reason: 'missing signature headers' };

  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return { ok: false, reason: 'bad timestamp' };
  // Rejecting future timestamps too: otherwise a captured request could be
  // signed far ahead and replayed indefinitely.
  if (Math.abs(now - ts) > MAX_SKEW_MS) return { ok: false, reason: 'timestamp outside allowed window' };

  const expected = Buffer.from(sign(secret, timestamp, rawBody), 'utf8');
  const given = Buffer.from(signature, 'utf8');
  // Length check first: timingSafeEqual throws on a length mismatch.
  if (expected.length !== given.length) return { ok: false, reason: 'signature mismatch' };
  if (!timingSafeEqual(expected, given)) return { ok: false, reason: 'signature mismatch' };

  return { ok: true };
}
