import { ApiError, type Me } from '@hbac/contract';
import { isCancelledError } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpTransport } from '../api/http-transport';
import { qk } from '../services/keys';
import { AUTH_STORAGE_KEY, AuthSession } from './auth-session';
import { onSessionLost } from './session-lost';

const owner: Me = {
  memberId: '1', publicId: 'fake-admin', fullName: 'Quản trị thử', active: true, status: 'active',
  email: 'admin@example.test', bankNumber: '123456789', bankOwner: 'TEST ACCOUNT', bankCode: 'VCB',
  bankReady: true, roles: [{ id: 1, name: 'Quản trị viên', isSystem: true }],
  permissions: ['members.manage'], avatarUrl: null, teamId: null, genName: null, genIds: [],
};
const member: Me = { ...owner, memberId: '2', fullName: 'Thành viên thử', email: 'member@example.test', permissions: [], roles: [] };
const appData = { members: [owner, member], banks: [], teams: [], settings: { configs: [], triggers: { autoReminder: false, adminReport: false } } };
const login = (s: AuthSession, token = 'fake-admin-token', profile = owner) => s.login(s.getSnapshot().client, token, profile, appData);

function fakeStorage() {
  const entries = new Map<string, string>();
  return {
    get length() { return entries.size; },
    key: (index: number) => [...entries.keys()][index] ?? null,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value); },
    removeItem: (key: string) => { entries.delete(key); },
  };
}

beforeEach(() => {
  vi.stubGlobal('localStorage', fakeStorage());
  vi.stubGlobal('sessionStorage', fakeStorage());
});
afterEach(() => vi.unstubAllGlobals());

describe('member cache lifetime', () => {
  it('migrates legacy storage, waits for the server profile, and keeps login data only in memory', () => {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ token: 'legacy', member: owner }));
    sessionStorage.setItem('hbac-appdata', JSON.stringify({ data: appData }));
    const auth = new AuthSession();
    expect(auth.getSnapshot()).toMatchObject({ token: 'legacy', member: null });
    expect(auth.getSnapshot().client.getQueryData(qk.appData)).toBeUndefined();
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBe('{"token":"legacy"}');
    expect(sessionStorage.getItem('hbac-appdata')).toBeNull();
    login(auth);
    expect(auth.getSnapshot().client.getQueryData(qk.appData)).toBe(appData);
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBe('{"token":"fake-admin-token"}');
    expect(sessionStorage.length).toBe(0);
  });

  it('clears member queries and mutations on account replacement and signs out both simulated tabs', async () => {
    const first = new AuthSession();
    login(first);
    const second = new AuthSession();
    const old = second.getSnapshot().client;
    second.setMember(old, owner);
    old.setQueryData(qk.appData, appData);
    old.setQueryData(['public', 'news'], ['published']);
    await old.getMutationCache().build(old, { mutationFn: async () => owner.email }).execute(undefined);

    login(first, 'fake-member-token', member);
    second.synchronize();
    const next = second.getSnapshot();
    expect(next).toMatchObject({ token: 'fake-member-token', member: null });
    expect(next.client).not.toBe(old);
    expect(old.getQueryCache().getAll()).toEqual([]);
    expect(old.getMutationCache().getAll()).toEqual([]);
    expect(next.client.getQueryData(qk.appData)).toBeUndefined();
    expect(next.client.getQueryData(['public', 'news'])).toEqual(['published']);
    second.setMember(old, owner);
    expect(second.getSnapshot().member).toBeNull();

    first.logout(first.getSnapshot().client);
    second.synchronize();
    expect(second.getSnapshot()).toMatchObject({ token: null, member: null });
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
  });

  it('discards successes and revocation errors from another account before the storage event arrives', async () => {
    const first = new AuthSession();
    login(first);
    const second = new AuthSession();
    const requests: Array<(res: Response) => void> = [];
    const fetch = vi.fn(() => new Promise<Response>((resolve) => { requests.push(resolve); }));
    vi.stubGlobal('fetch', fetch);
    const api = second.protect(new HttpTransport('/api', second.getToken));
    const success = api.call('getData', []).catch((e: unknown) => e);
    const failure = api.call('getMyProfile', []).catch((e: unknown) => e);
    const lost = vi.fn();
    const unsubscribe = onSessionLost(lost);
    try {
      login(first, 'fake-member-token', member);
      const blocked = await api.call('getData', []).catch((e: unknown) => e);
      expect(isCancelledError(blocked)).toBe(true);
      expect(fetch).toHaveBeenCalledTimes(2);
      requests[0]?.(Response.json({ success: true, data: appData }));
      requests[1]?.(Response.json({ success: false, error: 'AUTH_INVALID' }, { status: 401 }));
      expect(isCancelledError(await success)).toBe(true);
      expect(isCancelledError(await failure)).toBe(true);
      expect(lost).not.toHaveBeenCalled();
      second.synchronize();
      expect(second.getSnapshot().token).toBe('fake-member-token');
    } finally {
      unsubscribe();
    }
  });

  it('clears restricted data when the server profile loses access on the same token', () => {
    const auth = new AuthSession();
    login(auth);
    const old = auth.getSnapshot().client;
    old.setQueryData(['members', 'private'], [owner.email, owner.bankNumber]);
    const reduced = { ...owner, permissions: [], roles: [] };
    auth.setMember(old, reduced);
    expect(auth.getSnapshot()).toMatchObject({ token: 'fake-admin-token', member: reduced });
    expect(auth.getSnapshot().client.getQueryData(qk.me)).toBe(reduced);
    expect(auth.getSnapshot().client.getQueryData(qk.appData)).toBeUndefined();
    expect(old.getQueryCache().getAll()).toEqual([]);
  });

  it('clears the current session on a revoked token response and propagates the logout', async () => {
    const auth = new AuthSession();
    login(auth);
    const other = new AuthSession();
    const unsubscribe = onSessionLost((code) => auth.logout(auth.getSnapshot().client, code));
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ success: false, error: 'ACCOUNT_INACTIVE' }, { status: 401 })));
    try {
      const api = auth.protect(new HttpTransport('/api', auth.getToken));
      const before = auth.getSnapshot().client;
      await expect(api.call('getData', [])).rejects.toBeInstanceOf(ApiError);
      expect(auth.getSnapshot()).toMatchObject({ token: null, member: null, notice: 'ACCOUNT_INACTIVE' });
      expect(before.getQueryCache().getAll()).toEqual([]);
      other.synchronize();
      expect(other.getSnapshot().token).toBeNull();
    } finally {
      unsubscribe();
    }
  });
});
