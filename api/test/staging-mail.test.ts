import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { routeMail } from '../src/mail/send';

const msg = { to: 'member@example.com', subject: '[HBAC] Bill #14', html: '<p>x</p>' };

describe('staging mail (routeMail)', () => {
  it('leaves production mail alone', () => {
    expect(routeMail({ ENVIRONMENT: 'production' }, msg)).toEqual(msg);
  });

  it('sends every message to the one address, naming who it was for', () => {
    const out = routeMail({ ENVIRONMENT: 'staging', MAIL_REDIRECT_TO: ' inbox@example.com ' }, msg);
    expect(out).toEqual({ to: 'inbox@example.com', subject: '[Staging → member@example.com] [HBAC] Bill #14', html: '<p>x</p>' });
  });

  it('sends nothing from staging without the address', () => {
    expect(routeMail({ ENVIRONMENT: 'staging' }, msg)).toBeNull();
    expect(routeMail({ ENVIRONMENT: 'staging', MAIL_REDIRECT_TO: '  ' }, msg)).toBeNull();
  });

  it('keeps sendMail the only place a provider sends', () => {
    // A second path to provider.send would skip the redirect on staging.
    const src = fileURLToPath(new URL('../src', import.meta.url));
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));
    const offenders = files(src).filter((f) => {
      if (/mail[/\\](send|smtp|resend)\.ts$/.test(f)) return false;
      return /new (Smtp|Resend)Provider|providerFor\(/.test(readFileSync(f, 'utf8'));
    });
    expect(offenders).toEqual([]);
  });
});

describe('the log provider', () => {
  it('only exists in local development', () => {
    const src = readFileSync(fileURLToPath(new URL('../src/mail/send.ts', import.meta.url)), 'utf8');
    expect(src).toMatch(/env\.ENVIRONMENT === 'development' && providerName === 'log'/);
  });
});
