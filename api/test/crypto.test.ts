import { describe, expect, it } from 'vitest';
import {
  hashPassword, needsRehash, secureOtpCode, signToken, verifyPassword, verifyToken,
} from '../src/lib/crypto';

const SECRET = 'a'.repeat(40);

describe('password hashing', () => {
  it('round-trips a correct password', async () => {
    const stored = await hashPassword('correct horse battery');
    expect(await verifyPassword('correct horse battery', stored)).toBe(true);
  });

  it('rejects a wrong password', async () => {
    const stored = await hashPassword('right');
    expect(await verifyPassword('wrong', stored)).toBe(false);
  });

  it('salts, so the same password hashes differently each time', async () => {
    // Without a per-password salt, identical passwords share a hash and one
    // rainbow table breaks every account at once.
    expect(await hashPassword('same')).not.toBe(await hashPassword('same'));
  });

  it('treats a member with no password as unverifiable rather than open', async () => {
    expect(await verifyPassword('anything', null)).toBe(false);
    expect(await verifyPassword('', null)).toBe(false);
  });

  it('does not throw on a malformed stored value', async () => {
    // Legacy rows migrated from the old scheme look like this.
    expect(await verifyPassword('x', 'garbage')).toBe(false);
    expect(await verifyPassword('x', 'SOME$OLD$HASH')).toBe(false);
  });

  it('flags a legacy hash for upgrade but not a current one', async () => {
    expect(needsRehash('SOME$OLD$HASH')).toBe(true);
    expect(needsRehash('pbkdf2$1000$aa$bb')).toBe(true); // too few iterations
    expect(needsRehash(await hashPassword('x'))).toBe(false);
    expect(needsRehash(null)).toBe(false);
  });
});

describe('session tokens', () => {
  const payload = { memberId: 7, v: 3 };

  it('round-trips a valid token', async () => {
    const token = await signToken(SECRET, payload);
    const decoded = await verifyToken(SECRET, token);
    expect(decoded).toMatchObject(payload);
  });

  it('rejects a token signed with another secret', async () => {
    const token = await signToken('b'.repeat(40), payload);
    await expect(verifyToken(SECRET, token)).rejects.toThrow('AUTH_INVALID');
  });

  it('rejects a tampered payload', async () => {
    // Re-encoding the body as someone else must not pass without the key.
    const token = await signToken(SECRET, { memberId: 7, v: 3 });
    const [, sig] = token.split('.');
    const forged = btoa(JSON.stringify({ memberId: 1, v: 3, exp: 9_999_999_999 }))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    await expect(verifyToken(SECRET, `${forged}.${sig}`)).rejects.toThrow('AUTH_INVALID');
  });

  it('still accepts a token issued before RBAC, ignoring its role field', async () => {
    // Deploying RBAC must not log everyone out: old tokens carry `role`.
    const legacy = await signToken(SECRET, { ...payload, role: 'admin' } as never);
    await expect(verifyToken(SECRET, legacy)).resolves.toMatchObject(payload);
  });

  it('rejects an expired token', async () => {
    const token = await signToken(SECRET, payload, Date.now() - 400 * 24 * 60 * 60 * 1000);
    await expect(verifyToken(SECRET, token)).rejects.toThrow('AUTH_EXPIRED');
  });

  it.each(['', 'no-dot', 'a.b.c.d'])('rejects a malformed token %j without throwing raw', async (t) => {
    await expect(verifyToken(SECRET, t)).rejects.toThrow(/AUTH_/);
  });

  it('refuses to sign with a missing or weak secret, saying why', async () => {
    // An unset AUTH_SECRET otherwise surfaces as an opaque SubtleCrypto
    // DataError that says nothing about configuration.
    await expect(signToken('', payload)).rejects.toThrow(/AUTH_SECRET/);
    await expect(signToken('short', payload)).rejects.toThrow(/AUTH_SECRET/);
  });
});

describe('secureOtpCode', () => {
  it('always returns six digits', () => {
    for (let i = 0; i < 200; i++) expect(secureOtpCode()).toMatch(/^\d{6}$/);
  });

  it('spreads across the range rather than clustering', () => {
    const seen = new Set(Array.from({ length: 300 }, () => secureOtpCode()));
    expect(seen.size).toBeGreaterThan(280);
  });
});
