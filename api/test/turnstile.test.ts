import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../src/env';
import { verifyHuman } from '../src/lib/turnstile';

const env = (secret?: string) => ({ TURNSTILE_SECRET: secret }) as unknown as Env;
const answer = (body: unknown) => vi.fn(async () => new Response(JSON.stringify(body)));

afterEach(() => vi.unstubAllGlobals());

describe('verifyHuman: the Turnstile check', () => {
  it('is off until the secret is set (nobody locked out before the keys exist)', async () => {
    const fetch = answer({ success: false });
    vi.stubGlobal('fetch', fetch);
    await expect(verifyHuman(env(), undefined, 'login')).resolves.toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('refuses a missing or oversized token without asking Cloudflare', async () => {
    const fetch = answer({ success: true });
    vi.stubGlobal('fetch', fetch);
    await expect(verifyHuman(env('s'), '', 'login')).rejects.toThrow('BOT_CHECK_FAILED');
    await expect(verifyHuman(env('s'), 'x'.repeat(2049), 'login')).rejects.toThrow('BOT_CHECK_FAILED');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('passes a token Cloudflare confirms, sending the secret and the token', async () => {
    const fetch = answer({ success: true, action: 'auth' });
    vi.stubGlobal('fetch', fetch);
    await expect(verifyHuman(env('the-secret'), 'tok', 'login')).resolves.toBeUndefined();
    const body = (fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body as FormData;
    expect(body.get('secret')).toBe('the-secret');
    expect(body.get('response')).toBe('tok');
  });

  it('refuses a rejected token, a token minted for another action, and an unreachable Cloudflare', async () => {
    vi.stubGlobal('fetch', answer({ success: false, 'error-codes': ['timeout-or-duplicate'] }));
    await expect(verifyHuman(env('s'), 'tok', 'login')).rejects.toThrow('BOT_CHECK_FAILED');
    vi.stubGlobal('fetch', answer({ success: true, action: 'something-else' }));
    await expect(verifyHuman(env('s'), 'tok', 'login')).rejects.toThrow('BOT_CHECK_FAILED');
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('network'); }));
    await expect(verifyHuman(env('s'), 'tok', 'login')).rejects.toThrow('BOT_CHECK_FAILED');
  });
});

describe('the sign-in handlers check for bots first', () => {
  const src = readFileSync(new URL('../src/routes/handlers.ts', import.meta.url), 'utf8');
  for (const [action, call] of [['login', 'login('], ['requestPasswordCode', 'requestPasswordCode('], ['setPasswordWithCode', 'setPasswordWithCode(']] as const) {
    it(`${action}: verifyHuman runs before the ${call.slice(0, -1)} call`, () => {
      const start = src.indexOf(`  ${action}: async`);
      expect(start).toBeGreaterThan(-1);
      const block = src.slice(start, src.indexOf('\n  },', start));
      expect(block.indexOf('verifyHuman(')).toBeGreaterThan(-1);
      expect(block.indexOf('verifyHuman(')).toBeLessThan(block.indexOf(`await ${call}`) === -1 ? block.lastIndexOf(call) : block.indexOf(`await ${call}`));
    });
  }
});
