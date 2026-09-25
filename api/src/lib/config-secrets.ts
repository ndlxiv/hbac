import type { Env } from '../env';

/**
 * Encryption for secrets that live in the database rather than in deployment
 * secrets — currently the SMTP password and the Resend API key.
 *
 * They are in `system_config` so an admin can change email provider from the
 * Settings screen instead of needing `wrangler secret put`. Storing a live
 * mail password as plaintext in a table would be trading one problem for a
 * worse one, so it is encrypted at rest with a key that never leaves the
 * deployment secrets. This mirrors how ediploma-v5 keeps per-unit SMTP
 * credentials.
 *
 * AES-256-GCM. The IV is random per encryption and stored alongside the
 * ciphertext; GCM's tag makes tampering detectable rather than silently
 * producing garbage.
 *
 * Format: `v1.<iv>.<ciphertext+tag>`, both base64url.
 */

const VERSION = 'v1';
const IV_BYTES = 12; // 96 bits — the size GCM is specified for
const enc = new TextEncoder();

/** Fixed, non-secret salt: the key material itself is the secret. */
const KEY_SALT = enc.encode('hbac-finance/config-secrets/v1');

function b64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function unb64url(s: string): Uint8Array {
  const p = s.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(p + '='.repeat((4 - (p.length % 4)) % 4)), (c) => c.charCodeAt(0));
}

const MIN_KEY_LENGTH = 32;

async function aesKey(env: Env): Promise<CryptoKey> {
  const secret = env.CONFIG_ENCRYPTION_KEY ?? '';
  // Fail closed and say what to do. Falling back to a default key, or to
  // storing plaintext, would make the encryption decorative.
  if (secret.length < MIN_KEY_LENGTH) {
    throw new Error(
      `CONFIG_ENCRYPTION_KEY is missing or too short (need >= ${MIN_KEY_LENGTH} chars). ` +
        'Set it with: wrangler secret put CONFIG_ENCRYPTION_KEY',
    );
  }

  const material = await crypto.subtle.importKey('raw', enc.encode(secret), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: KEY_SALT, info: enc.encode('aes-gcm') },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptSecret(env: Env, plaintext: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(env), enc.encode(plaintext));
  return `${VERSION}.${b64url(iv)}.${b64url(new Uint8Array(ct))}`;
}

/**
 * Returns '' rather than throwing when the stored value cannot be read.
 *
 * A rotated key or a corrupted row must not take down every screen that reads
 * mail configuration; it should degrade to "no password configured", which the
 * UI already shows and the send path already reports.
 */
export async function decryptSecret(env: Env, stored: string): Promise<string> {
  if (!stored) return '';

  const parts = stored.split('.');
  if (parts.length !== 3 || parts[0] !== VERSION) return '';

  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: unb64url(parts[1]!) },
      await aesKey(env),
      unb64url(parts[2]!),
    );
    return new TextDecoder().decode(plain);
  } catch {
    return '';
  }
}

/** True when the deployment can store secrets in the database at all. */
export function canStoreSecrets(env: Env): boolean {
  return (env.CONFIG_ENCRYPTION_KEY ?? '').length >= MIN_KEY_LENGTH;
}
