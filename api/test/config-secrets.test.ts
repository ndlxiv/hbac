import { describe, expect, it } from 'vitest';
import { canStoreSecrets, decryptSecret, encryptSecret } from '../src/lib/config-secrets';
import type { Env } from '../src/env';

const env = (key?: string) => ({ CONFIG_ENCRYPTION_KEY: key }) as Env;
const KEY = 'k'.repeat(40);
const OTHER = 'j'.repeat(40);

/**
 * These protect a live SMTP password sitting in a database table, so the
 * failure modes matter more than the happy path.
 */
describe('config secret encryption', () => {
  it('round-trips a secret', async () => {
    const e = env(KEY);
    expect(await decryptSecret(e, await encryptSecret(e, 'hunter2'))).toBe('hunter2');
  });

  it('round-trips non-ASCII and long values', async () => {
    const e = env(KEY);
    for (const secret of ['mật-khẩu-tiếng-việt', 'x'.repeat(500), '🔑 emoji']) {
      expect(await decryptSecret(e, await encryptSecret(e, secret))).toBe(secret);
    }
  });

  it('produces a different ciphertext each time', async () => {
    // A fixed IV would leak that two accounts share a password.
    const e = env(KEY);
    expect(await encryptSecret(e, 'same')).not.toBe(await encryptSecret(e, 'same'));
  });

  it('never leaves the plaintext in the stored value', async () => {
    const stored = await encryptSecret(env(KEY), 'sieu-bi-mat-123');
    expect(stored).not.toContain('sieu-bi-mat');
    expect(stored.startsWith('v1.')).toBe(true);
  });

  it('refuses to encrypt without a key, and says which one', async () => {
    // Falling back to a default key, or to plaintext, would make this
    // decorative rather than protective.
    await expect(encryptSecret(env(undefined), 'x')).rejects.toThrow(/CONFIG_ENCRYPTION_KEY/);
    await expect(encryptSecret(env('too-short'), 'x')).rejects.toThrow(/CONFIG_ENCRYPTION_KEY/);
  });

  it('returns empty rather than throwing when the key is wrong', async () => {
    // A rotated key must degrade to "no password configured", not take down
    // every screen that reads mail settings.
    const stored = await encryptSecret(env(KEY), 'hunter2');
    expect(await decryptSecret(env(OTHER), stored)).toBe('');
  });

  it('detects tampering instead of returning garbage', async () => {
    const e = env(KEY);
    const stored = await encryptSecret(e, 'hunter2');
    const [v, iv, ct] = stored.split('.');
    // GCM authenticates the ciphertext, so a flipped character fails the tag.
    const flipped = ct!.slice(0, -2) + (ct!.endsWith('AA') ? 'BB' : 'AA');
    expect(await decryptSecret(e, `${v}.${iv}.${flipped}`)).toBe('');
  });

  it.each(['', 'garbage', 'v1.only-two', 'v2.aaa.bbb', 'v1..'])(
    'returns empty for the malformed value %j',
    async (stored) => {
      expect(await decryptSecret(env(KEY), stored)).toBe('');
    },
  );

  it('reports whether the deployment can store secrets at all', () => {
    expect(canStoreSecrets(env(KEY))).toBe(true);
    expect(canStoreSecrets(env('short'))).toBe(false);
    expect(canStoreSecrets(env(undefined))).toBe(false);
  });
});
