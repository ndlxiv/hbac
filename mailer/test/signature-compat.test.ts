import { describe, expect, it } from 'vitest';
// @ts-expect-error -- plain JS harness from the backend workspace, no types.
import { createGasEnv } from '../../backend/test/harness.js';
import { verify } from '../src/auth.js';

/**
 * The single most important test in the mailer.
 *
 * The Apps Script side signs with Utilities.computeHmacSha256Signature and
 * hand-rolled hex encoding (Apps Script has no Buffer); the mailer verifies
 * with node:crypto. Those are two completely separate implementations of the
 * same scheme, and nothing but this test stops them from drifting apart — a
 * drift that would only show up as "all email stopped" in production.
 *
 * It signs with the REAL backend code and verifies with the REAL mailer code.
 */
const SECRET = 'a-shared-secret-value';

function signWithAppsScript(secret: string, timestamp: string, body: string): string {
  const env = createGasEnv({
    config: { MAIL_TRANSPORT: 'smtp' },
    props: { MAILER_URL: 'https://mail.example/api/send', MAILER_SHARED_SECRET: secret },
  });
  return env.run(
    `signMailRequest_(${JSON.stringify(secret)}, ${JSON.stringify(timestamp)}, ${JSON.stringify(body)})`,
  ) as string;
}

describe('Apps Script signature is accepted by the mailer', () => {
  it('verifies a signature produced by the real backend code', () => {
    const timestamp = String(Date.now());
    const body = JSON.stringify({ to: 'a@b.c', subject: 'Nhắc nợ', html: '<p>hi</p>' });

    const signature = signWithAppsScript(SECRET, timestamp, body);

    expect(signature).toMatch(/^[0-9a-f]{64}$/);
    expect(verify(SECRET, timestamp, signature, body)).toEqual({ ok: true });
  });

  it('handles Vietnamese text identically on both sides', () => {
    // Non-ASCII is where two hand-rolled encoders most easily disagree.
    const timestamp = String(Date.now());
    const body = JSON.stringify({ to: 'a@b.c', subject: 'Quá hạn', html: '<p>Nguyễn Văn An nợ 200.000 đ</p>' });

    const signature = signWithAppsScript(SECRET, timestamp, body);

    expect(verify(SECRET, timestamp, signature, body)).toEqual({ ok: true });
  });

  it('rejects the signature if a single byte of the body changes', () => {
    const timestamp = String(Date.now());
    const body = JSON.stringify({ to: 'a@b.c', subject: 'S', html: '<p>200000</p>' });
    const signature = signWithAppsScript(SECRET, timestamp, body);

    const tampered = body.replace('200000', '900000');
    expect(verify(SECRET, timestamp, signature, tampered).ok).toBe(false);
  });
});
