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
});
