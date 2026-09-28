import { describe, expect, it } from 'vitest';
import { turnstileSiteKey } from './turnstile';

describe('turnstileSiteKey', () => {
  it('uses the real widget where it is registered', () => {
    expect(turnstileSiteKey('hbac.io.vn')).toMatch(/^0x/);
  });
  it("uses Cloudflare's test key locally", () => {
    expect(turnstileSiteKey('localhost')).toBe('1x00000000000000000000AA');
    expect(turnstileSiteKey('127.0.0.1')).toBe('1x00000000000000000000AA');
  });
  it('shows no check where the widget would only error (staging until it is added)', () => {
    expect(turnstileSiteKey('staging.hbac.io.vn')).toBeNull();
    expect(turnstileSiteKey('hbac.ndlxiv.workers.dev')).toBeNull(); // switched off 28/09/2026
    expect(turnstileSiteKey('evil.example')).toBeNull();
  });
});
