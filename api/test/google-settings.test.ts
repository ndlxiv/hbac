import { describe, expect, it } from 'vitest';
import { getGoogleSettings, parseServiceKey } from '../src/domain/google-settings';
import type { Env } from '../src/env';
import { googleCredentials } from '../src/lib/google';
import { encryptSecret } from '../src/lib/config-secrets';

/** Plan AF: a service account key set from the web. */

const PEM = '-----BEGIN PRIVATE KEY-----\nMIIEv...\n-----END PRIVATE KEY-----\n';
const file = (over: Record<string, unknown> = {}) =>
  JSON.stringify({ type: 'service_account', client_email: 'hbac-sheets@hbac-club.iam.gserviceaccount.com', private_key: PEM, ...over });

describe('parseServiceKey', () => {
  it('takes client_email and private_key from a key file', () => {
    expect(parseServiceKey(file())).toEqual({ email: 'hbac-sheets@hbac-club.iam.gserviceaccount.com', privateKey: PEM });
  });
  it('refuses what is not a service account key, and says why', () => {
    expect(() => parseServiceKey('')).toThrow(/Chọn file/);
    expect(() => parseServiceKey('không phải json')).toThrow(/không phải JSON/);
    expect(() => parseServiceKey(file({ type: 'authorized_user' }))).toThrow(/service_account/);
    expect(() => parseServiceKey(file({ client_email: 'a@gmail.com' }))).toThrow(/client_email/);
    expect(() => parseServiceKey(file({ private_key: 'abc' }))).toThrow(/private_key/);
    expect(() => parseServiceKey('x'.repeat(30_000))).toThrow(/quá lớn/);
  });
});

/** Just enough of D1 for `SELECT key, value FROM system_config WHERE key IN (…)`. */
function fakeEnv(config: Record<string, string>, extra: Partial<Env> = {}): Env {
  const DB = {
    prepare: () => ({
      bind: (...keys: string[]) => ({
        all: async () => ({ results: Object.entries(config).filter(([k]) => keys.includes(k)).map(([key, value]) => ({ key, value })) }),
      }),
    }),
  };
  return { DB, CONFIG_ENCRYPTION_KEY: 'k'.repeat(40), ...extra } as unknown as Env;
}

describe('which account is used', () => {
  it('none, the Worker secret, then the web one first', async () => {
    expect((await getGoogleSettings(fakeEnv({}))).source).toBe('none');
    const secretOnly = fakeEnv({}, { GOOGLE_SA_EMAIL: 'old@x.iam.gserviceaccount.com', GOOGLE_SA_KEY: PEM });
    expect(await getGoogleSettings(secretOnly)).toMatchObject({ source: 'secret', serviceEmail: 'old@x.iam.gserviceaccount.com' });

    const base = fakeEnv({});
    const enc = await encryptSecret(base, PEM);
    const both = fakeEnv(
      { GOOGLE_SA_EMAIL: 'web@x.iam.gserviceaccount.com', GOOGLE_SA_KEY_ENC: enc, GOOGLE_SA_UPDATED_BY: 'An', GOOGLE_SA_UPDATED_AT: '2026-09-29 10:00:00' },
      { GOOGLE_SA_EMAIL: 'old@x.iam.gserviceaccount.com', GOOGLE_SA_KEY: PEM },
    );
    const shown = await getGoogleSettings(both);
    expect(shown).toMatchObject({ source: 'web', serviceEmail: 'web@x.iam.gserviceaccount.com', updatedBy: 'An', updatedAt: '2026-09-29T10:00:00+07:00', canStore: true });
    // The screen never gets the key, encrypted or not.
    expect(JSON.stringify(shown)).not.toMatch(/PRIVATE|MIIE|v1\./);
    expect(await googleCredentials(both)).toMatchObject({ source: 'web', email: 'web@x.iam.gserviceaccount.com', privateKey: PEM });
  });
  it('says so when the stored key can no longer be decrypted', async () => {
    const other = fakeEnv({ GOOGLE_SA_EMAIL: 'web@x.iam.gserviceaccount.com', GOOGLE_SA_KEY_ENC: 'v1.AAAA.BBBB' });
    await expect(googleCredentials(other)).rejects.toThrow(/Cài lại ở Cài đặt → Google/);
  });
});
