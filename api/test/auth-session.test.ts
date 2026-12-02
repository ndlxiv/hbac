import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { changePassword, login, requestPasswordCode, requireSession, setPasswordWithCode } from '../src/domain/auth';
import { updateMemberInfo } from '../src/domain/members';
import { hashPassword, signTasksTicket } from '../src/lib/crypto';
import type { Env } from '../src/env';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';

const { sendOtpEmail } = vi.hoisted(() => ({ sendOtpEmail: vi.fn(async (_env: unknown, _email: string, _code: string) => undefined) }));
vi.mock('../src/mail/send', () => ({ sendOtpEmail }));
vi.mock('cloudflare:workers', () => ({ DurableObject: class {} }));

const email = 'a@example.test';
const otherEmail = 'b@example.test';
const password = 'local-password';
let DB: ReturnType<typeof sqliteD1>;
let env: Env;

beforeEach(async () => {
  DB = sqliteD1();
  env = { DB, CACHE: memoryKv(), AUTH_SECRET: 'local-test-secret-local-test-secret', ENVIRONMENT: 'development' } as Env;
  const hash = await hashPassword(password);
  const insert = DB.prepare('INSERT INTO members (full_name, email, password_hash) VALUES (?, ?, ?)');
  await insert.bind('A', email, hash).run();
  await insert.bind('B', otherEmail, hash).run();
  sendOtpEmail.mockClear();
});

afterEach(() => {
  vi.restoreAllMocks();
  DB.raw.close();
});

async function issueCode() {
  await requestPasswordCode(env, email);
  return sendOtpEmail.mock.lastCall![2];
}

describe('OTP and session revocation', () => {
  it('keeps a login tied to the password version it verified when a password change wins the race', async () => {
    const previous = await login(env, email, password);
    const kick = vi.fn(async () => new Response());
    env.TASK_HUB = { idFromName: () => 'club', get: () => ({ fetch: kick }) } as unknown as Env['TASK_HUB'];
    const clear = env.CACHE.delete.bind(env.CACHE);
    let replacementToken: string | undefined;
    vi.spyOn(env.CACHE, 'delete').mockImplementationOnce(async (key) => {
      const changed = await changePassword(env, previous.profile, password, 'replacement-password');
      replacementToken = changed.token;
      await clear(key);
    });
    const stale = await login(env, email, password);
    await expect(requireSession(env, stale.token)).rejects.toThrow('AUTH_EXPIRED');
    await expect(requireSession(env, replacementToken!)).resolves.toMatchObject({ email });
    expect(kick).toHaveBeenCalledTimes(1);
    expect(kick).toHaveBeenCalledWith(`https://hub/kick?members=${previous.profile.memberId}`, { method: 'POST' });
  });

  it('stores a verifier, consumes the code once across concurrent requests and revokes only that member', async () => {
    const previous = await login(env, email, password);
    const other = await login(env, otherEmail, password);
    const kick = vi.fn(async () => new Response());
    env.TASK_HUB = { idFromName: () => 'club', get: () => ({ fetch: kick }) } as unknown as Env['TASK_HUB'];
    const code = await issueCode();
    const stored = JSON.parse((await env.CACHE.get(`otp:${email}`))!);
    expect(stored).not.toHaveProperty('code');
    expect(stored.verifier).toMatch(/^[a-f0-9]{64}$/);
    const results = await Promise.allSettled([
      setPasswordWithCode(env, email, code, 'first-password'),
      setPasswordWithCode(env, email, code, 'second-password'),
    ]);
    const winners = results.filter((r) => r.status === 'fulfilled');
    expect(winners).toHaveLength(1);
    expect(results.find((r) => r.status === 'rejected')).toMatchObject({ reason: { code: 'OTP_EXPIRED' } });
    await expect(requireSession(env, winners[0]!.value.token)).resolves.toMatchObject({ email });
    await expect(requireSession(env, previous.token)).rejects.toThrow('AUTH_EXPIRED');
    await expect(requireSession(env, other.token)).resolves.toMatchObject({ email: otherEmail });
    expect(kick).toHaveBeenCalledTimes(1);
    expect(kick).toHaveBeenCalledWith(`https://hub/kick?members=${previous.profile.memberId}`, { method: 'POST' });
  });

  it('allows reissue after an old plaintext record and rejects expired verifiers even if KV still returns them', async () => {
    await env.CACHE.put(`otp:${email}`, JSON.stringify({ code: '123456', attempts: 0 }));
    await expect(setPasswordWithCode(env, email, '123456', password)).rejects.toThrow('OTP_EXPIRED');
    const code = await issueCode();
    const expiresAt = JSON.parse((await env.CACHE.get(`otp:${email}`))!).expiresAt;
    vi.spyOn(Date, 'now').mockReturnValue(expiresAt);
    await expect(setPasswordWithCode(env, email, code, password)).rejects.toThrow('OTP_EXPIRED');
  });

  it('keeps a new code usable when a failed guess for the previous issuance finishes late', async () => {
    const first = await issueCode();
    const put = env.CACHE.put.bind(env.CACHE);
    const spy = vi.spyOn(env.CACHE, 'put').mockImplementation(async (key, value, options) => {
      if (key.startsWith('otp-attempts:')) {
        await env.CACHE.delete(`otpcd:${email}`);
        await issueCode();
      }
      await put(key, value, options);
    });
    const incorrect = first === '123456' ? '123457' : '123456';
    await expect(setPasswordWithCode(env, email, incorrect, password)).rejects.toThrow('OTP_INVALID');
    spy.mockRestore();
    await expect(setPasswordWithCode(env, email, sendOtpEmail.mock.lastCall![2], password)).resolves.toBeTruthy();
  });

  it('revokes the edited member on address change while preserving a case-only edit and other members', async () => {
    const a = await login(env, email, password);
    const b = await login(env, otherEmail, password);
    const code = await issueCode();
    const { memberId } = a.profile;
    await updateMemberInfo(env, a.profile, memberId, 'New name', email.toUpperCase());
    await expect(requireSession(env, a.token)).resolves.toMatchObject({ fullName: 'New name' });
    // Editing one's own address keeps one's own session; someone else editing it revokes it.
    await updateMemberInfo(env, a.profile, memberId, 'New name', 'self@example.test');
    await expect(requireSession(env, a.token)).resolves.toMatchObject({ email: 'self@example.test' });
    await updateMemberInfo(env, b.profile, memberId, 'New name', 'new@example.test');
    await expect(requireSession(env, a.token)).rejects.toThrow('AUTH_EXPIRED');
    await expect(requireSession(env, b.token)).resolves.toMatchObject({ email: otherEmail });
    await expect(setPasswordWithCode(env, email, code, password)).rejects.toThrow('OTP_EXPIRED');
  });
});

describe('API cache policy', () => {
  it('returns the WebSocket upgrade response intact', async () => {
    const { profile } = await login(env, email, password);
    const ticket = await signTasksTicket(env.AUTH_SECRET, Number(profile.memberId));
    // Node cannot construct a 101 response. Mimic the Workers status and socket on the hub response.
    const upgraded = new Response(null);
    Object.defineProperties(upgraded, { status: { value: 101 }, webSocket: { value: {} } });
    env.TASK_HUB = {
      idFromName: () => 'club',
      get: () => ({ fetch: async () => upgraded }),
    } as unknown as Env['TASK_HUB'];
    const response = await worker.fetch(new Request(`https://localhost/api/live?ticket=${ticket}`, {
      headers: { Upgrade: 'websocket' },
    }), env);
    expect(response).toBe(upgraded);
    expect(response.headers.get('Cache-Control')).toBeNull();
  });

  it('marks auth and member success, auth errors and live HTTP errors private and no-store', async () => {
    const request = (path: string, init?: RequestInit) => worker.fetch(new Request(`https://localhost${path}`, init), env);
    const loginResponse = await request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    expect(loginResponse.status).toBe(200);
    const { data: { token } } = await loginResponse.json();
    const me = await request('/api/me', { headers: { Authorization: `Bearer ${token}` } });
    expect(me.status).toBe(200);
    const unauthorized = await request('/api/me');
    expect(unauthorized.status).toBe(401);
    const live = await request('/api/live');
    expect(live.status).toBe(426);
    for (const response of [loginResponse, me, unauthorized, live]) {
      expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    }
    const publicPosts = await request('/api/public/posts');
    expect(publicPosts.status).toBe(200);
    expect(publicPosts.headers.get('Cache-Control')).not.toBe('private, no-store');
  });

  it('logs the route template without persisting unexpected error details or the request path', async () => {
    const marker = 'private-error-marker';
    const { token } = await login(env, email, password);
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(DB, 'prepare').mockImplementationOnce(() => { throw new Error(marker); });
    const res = await worker.fetch(new Request(`https://localhost/api/members/${marker}/profile`, {
      headers: { Authorization: `Bearer ${token}` },
    }), env);
    expect(res.status).toBe(500);
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
    expect(consoleError.mock.calls).toEqual([['UNHANDLED', 'GET /api/members/:memberId/profile: Error']]);
    expect(DB.raw.prepare("SELECT details FROM system_log WHERE action = 'UNHANDLED'").get())
      .toMatchObject({ details: 'GET /api/members/:memberId/profile: Error' });
  });
});
