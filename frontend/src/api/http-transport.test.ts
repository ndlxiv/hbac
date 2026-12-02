import { afterEach, describe, expect, it, vi } from 'vitest';
import { errorCodeOf, fieldOf, friendlyError } from '@hbac/contract';
import { HttpTransport } from './http-transport';

const answer = (body: unknown) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status: 400 })));

afterEach(() => vi.unstubAllGlobals());

describe('HttpTransport errors (Plan CN 3)', () => {
  it('carries the field the server named and keeps the message', async () => {
    answer({ success: false, error: 'Số tiền phải lớn hơn 0.', field: 'amount' });
    const err = await new HttpTransport().call('getMemberProfile', ['1']).catch((e: unknown) => e);
    expect((err as Error).message).toBe('Số tiền phải lớn hơn 0.');
    expect(fieldOf(err)).toBe('amount');
    expect(friendlyError(err)).toContain('Số tiền');
  });

  it('has no field when the server named none, and codes still resolve', async () => {
    answer({ success: false, error: 'AUTH_FORBIDDEN' });
    const err = await new HttpTransport().call('getMemberProfile', ['1']).catch((e: unknown) => e);
    expect(fieldOf(err)).toBeNull();
    expect(errorCodeOf(err)).toBe('AUTH_FORBIDDEN');
  });

  it.each(['45', new Date(Date.now() + 45_000).toUTCString()])('handles a Cloudflare HTML 429 with Retry-After %s', async (retryAfter) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>Cloudflare</html>', {
      status: 429, headers: { 'Content-Type': 'text/html', 'Retry-After': retryAfter },
    })));
    const err = await new HttpTransport().call('login', ['fake@example.test', 'password', '']).catch((e: unknown) => e);
    expect(err).toMatchObject({ status: 429 });
    expect(friendlyError(err)).toMatch(/^Có quá nhiều yêu cầu\. Vui lòng thử lại sau \d+ giây\.$/);
  });

  it('falls back to a Vietnamese message for an edge 429 without Retry-After', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>Cloudflare</html>', { status: 429 })));
    await expect(new HttpTransport().call('login', ['fake@example.test', 'password', '']))
      .rejects.toMatchObject({ status: 429, message: 'Có quá nhiều yêu cầu. Vui lòng đợi một lúc rồi thử lại.' });
  });

  it('preserves the contract error from a Worker JSON 429', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ success: false, error: 'LOGIN_LOCKED' }, { status: 429 })));
    const err = await new HttpTransport().call('login', ['fake@example.test', 'password', '']).catch((e: unknown) => e);
    expect(errorCodeOf(err)).toBe('LOGIN_LOCKED');
  });
});
