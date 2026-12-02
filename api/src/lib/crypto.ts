import { unauthorized } from './errors';

/**
 * Password hashing and session tokens, on Web Crypto.
 *
 * The Apps Script version had to build both out of Utilities.computeDigest
 * because that was the only primitive available. Workers expose the real
 * SubtleCrypto, so passwords use PBKDF2 with a proper work factor and token
 * verification uses a constant-time comparison of raw bytes.
 */

const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const KEY_BITS = 256;

const enc = new TextEncoder();

function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

async function pbkdf2(password: string, salt: Uint8Array, iterations: number): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, KEY_BITS);
}

/** Stored form: `pbkdf2$<iterations>$<saltHex>$<hashHex>`. */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const bits = await pbkdf2(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${toHex(salt.buffer as ArrayBuffer)}$${toHex(bits)}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  const [scheme, iterStr, saltHex, hashHex] = stored.split('$');
  if (scheme !== 'pbkdf2' || !iterStr || !saltHex || !hashHex) return false;
  const bits = await pbkdf2(password, fromHex(saltHex), Number(iterStr));
  return timingSafeEqual(new Uint8Array(bits), fromHex(hashHex));
}

/** True when a hash should be upgraded on the next successful login. */
export function needsRehash(stored: string | null): boolean {
  if (!stored) return false;
  const [scheme, iterStr] = stored.split('$');
  return scheme !== 'pbkdf2' || Number(iterStr) < PBKDF2_ITERATIONS;
}

// --- Session tokens -------------------------------------------------------

export interface TokenPayload {
  memberId: number;
  /** Token version at issue time. A mismatch means the token was revoked. */
  v: number;
  /** Expiry, epoch seconds. */
  exp: number;
}

const TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days

function b64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(s: string): Uint8Array {
  const pad = s.replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(pad + '='.repeat((4 - (pad.length % 4)) % 4));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Shortest key we will sign with. Below this the token is not worth issuing. */
const MIN_SECRET_LENGTH = 32;

async function hmacKey(secret: string): Promise<CryptoKey> {
  // Fail closed and say why. An unset AUTH_SECRET otherwise surfaces as
  // "Imported HMAC key length (0)" from SubtleCrypto, which says nothing about
  // the actual problem being a missing secret.
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `AUTH_SECRET is missing or too short (need >= ${MIN_SECRET_LENGTH} chars). ` +
        'Set it with: wrangler secret put AUTH_SECRET',
    );
  }
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
}

/** A KV read alone must not reveal a usable six-digit code. Domain separation keeps this independent of sessions. */
export async function otpVerifier(secret: string, memberId: number, version: number, expiresAt: number, code: string): Promise<string> {
  const message = JSON.stringify(['password-otp', memberId, version, expiresAt, code]);
  return toHex(await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(message)));
}

export async function verifyOtp(secret: string, memberId: number, version: number, expiresAt: number, code: string, verifier: string): Promise<boolean> {
  const expected = await otpVerifier(secret, memberId, version, expiresAt, code);
  return timingSafeEqual(fromHex(expected), fromHex(verifier));
}

export async function signToken(
  secret: string,
  payload: Omit<TokenPayload, 'exp'>,
  now = Date.now(),
): Promise<string> {
  const full: TokenPayload = { ...payload, exp: Math.floor(now / 1000) + TOKEN_TTL_SECONDS };
  const body = b64url(enc.encode(JSON.stringify(full)));
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(body));
  return `${body}.${b64url(new Uint8Array(sig))}`;
}

/**
 * Verifies signature and expiry. The caller still has to check `v` against the
 * member's current token_version — that is the revocation half, and it needs a
 * database read this function deliberately does not do.
 */
export async function verifyToken(secret: string, token: string, now = Date.now()): Promise<TokenPayload> {
  const parts = token.split('.');
  // Exactly two parts. "a.b.c.d" must be rejected here rather than producing a
  // base64 decode error further down, which would surface as a 500 instead of
  // a clean 401.
  if (parts.length !== 2) throw unauthorized('AUTH_INVALID');
  const [body, sig] = parts as [string, string];
  if (!body || !sig) throw unauthorized('AUTH_INVALID');

  let payload: TokenPayload;
  try {
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(secret), b64urlDecode(sig), enc.encode(body));
    if (!ok) throw unauthorized('AUTH_INVALID');
    payload = JSON.parse(new TextDecoder().decode(b64urlDecode(body))) as TokenPayload;
  } catch (e) {
    // Anything malformed — bad base64, bad JSON — is an invalid token, not a
    // server fault. Configuration errors (a missing secret) must still escape.
    if (e instanceof Error && e.message.includes('AUTH_SECRET')) throw e;
    throw unauthorized('AUTH_INVALID');
  }

  if (!payload.exp || payload.exp < Math.floor(now / 1000)) throw unauthorized('AUTH_EXPIRED');
  return payload;
}

// --- Live-channel tickets (Plan T) -----------------------------------------

/** How long a ticket opens the live channel. The screen gets a fresh one with every keep-alive. */
export const LIVE_TICKET_TTL_SECONDS = 120;

/**
 * A ticket that lets one presentation screen listen to one event's check-ins.
 * A browser WebSocket cannot send an Authorization header, and the session
 * token must not go into a URL (URLs end up in logs), so the screen gets this
 * instead: the event id and an expiry, nothing about who holds it.
 *
 * Signed over "live." + body, never the bare body: a session token can then
 * never pass as a ticket, nor a ticket as a session token.
 */
export async function signLiveTicket(secret: string, eventId: number, now = Date.now()): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify({ live: eventId, exp: Math.floor(now / 1000) + LIVE_TICKET_TTL_SECONDS })));
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(`live.${body}`));
  return `${body}.${b64url(new Uint8Array(sig))}`;
}

/** True only for a valid, unexpired ticket for exactly this event. Never throws on bad input. */
export async function verifyLiveTicket(secret: string, ticket: string, eventId: number, now = Date.now()): Promise<boolean> {
  const parts = String(ticket ?? '').split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return false;
  try {
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(secret), b64urlDecode(parts[1]), enc.encode(`live.${parts[0]}`));
    if (!ok) return false;
    const p = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[0]))) as { live?: unknown; exp?: unknown };
    return p.live === eventId && typeof p.exp === 'number' && p.exp >= Math.floor(now / 1000);
  } catch (e) {
    if (e instanceof Error && e.message.includes('AUTH_SECRET')) throw e;
    return false;
  }
}

// --- Task-channel tickets (Plan AJ) ------------------------------------------

/**
 * A ticket onto the task board's live channel for one member, 2 minutes, given
 * with every board read. Signed over "tasks." + body: never interchangeable with
 * a session token nor with an event's ticket ("live."), each way.
 */
export async function signTasksTicket(secret: string, memberId: number, now = Date.now()): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify({ tasks: memberId, exp: Math.floor(now / 1000) + LIVE_TICKET_TTL_SECONDS })));
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(`tasks.${body}`));
  return `${body}.${b64url(new Uint8Array(sig))}`;
}

/** The member a valid, unexpired task ticket names, or null. Never throws on bad input. */
export async function verifyTasksTicket(secret: string, ticket: string, now = Date.now()): Promise<number | null> {
  const parts = String(ticket ?? '').split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  try {
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(secret), b64urlDecode(parts[1]), enc.encode(`tasks.${parts[0]}`));
    if (!ok) return null;
    const p = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[0]))) as { tasks?: unknown; exp?: unknown };
    const ok2 = Number.isInteger(p.tasks) && (p.tasks as number) > 0 && typeof p.exp === 'number' && p.exp >= Math.floor(now / 1000);
    return ok2 ? (p.tasks as number) : null;
  } catch (e) {
    if (e instanceof Error && e.message.includes('AUTH_SECRET')) throw e;
    return null;
  }
}

/** Cryptographically uniform 6-digit OTP — no modulo bias. */
export function secureOtpCode(): string {
  const max = 1_000_000;
  const limit = Math.floor(0xffffffff / max) * max;
  const buf = new Uint32Array(1);
  let n: number;
  do {
    crypto.getRandomValues(buf);
    n = buf[0]!;
  } while (n >= limit);
  return String(n % max).padStart(6, '0');
}

/**
 * The part after "+" in a campaign mail's Reply-To (Plan CG 7): the recipient's row and an HMAC over "reply." and
 * it, in lower-case hex (mail servers may fold the case of an address). Never interchangeable with a session token or
 * a ticket, and a reply to an address nobody was given is not filed.
 */
export async function replyToken(secret: string, recipientId: number): Promise<string> {
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(`reply.${recipientId}`)));
  return `${recipientId}x${[...sig.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}

/** The recipient a token names, or null when it is not one this system made. Never throws. */
export async function verifyReplyToken(secret: string, token: string): Promise<number | null> {
  const m = /^(\d{1,12})x([0-9a-f]{16})$/.exec(String(token ?? '').toLowerCase());
  if (!m) return null;
  const id = Number(m[1]);
  return (await replyToken(secret, id)) === `${id}x${m[2]}` ? id : null;
}
