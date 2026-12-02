import type { Me } from '@hbac/contract';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../src/env';

/** Members as the reset code reads them. */
const rows = new Map<number, { id: number; full_name: string; email: string; active: number; token_version: number; password_hash: string | null }>();
const sent: Array<{ to: string; html: string }> = [];
let mailOutcome: { ok: true } | { ok: false; error: string; quotaExceeded: boolean } = { ok: true };

vi.mock('../src/db/config', () => ({ getConfigValue: async () => 'https://hbac.io.vn/' }));
vi.mock('../src/db/log', () => ({ logEvent: async () => undefined }));
vi.mock('../src/db/members', () => ({ getAuthRowById: async (_db: unknown, id: number) => (rows.has(id) ? { ...rows.get(id)! } : null) }));
vi.mock('../src/domain/roles', () => ({
  assertMayManageMember: async (_env: unknown, _actor: unknown, id: number) => {
    if (id === 9) throw new Error('Không thể thao tác trên người có quyền cao hơn bạn.');
    return { full_name: '' };
  },
}));
vi.mock('../src/domain/auth', () => ({
  issueSession: async (_env: unknown, id: number, version: number) => `session-${id}-${version}`,
  loadMe: async (_db: unknown, row: { id: number }) => ({ memberId: String(row.id) }),
  kLoginAttempts: (email: string) => `login:${email}`,
}));
vi.mock('../src/mail/send', () => ({
  clubName: async () => 'HBAC',
  openMailSession: async () => ({
    parallel: async () => 1,
    send: async (m: { to: string; html: string }) => {
      if (mailOutcome.ok) sent.push(m);
      return mailOutcome.ok ? { ok: true, provider: 'test' } : { ...mailOutcome, provider: 'test' };
    },
    close: async () => undefined,
  }),
}));

const { resetPasswordWithLink, sendPasswordResetLinks, hashToken } = await import('../src/domain/password-reset');

function fakeEnv() {
  const kv = new Map<string, string>();
  const env = {
    CACHE: {
      get: async (k: string) => kv.get(k) ?? null,
      put: async (k: string, v: string) => void kv.set(k, v),
      delete: async (k: string) => void kv.delete(k),
    },
    DB: {
      prepare: (sql: string) => ({
        bind: (...args: unknown[]) => ({
          run: async () => {
            const [hash, id, v] = args as [string, number, number];
            const row = rows.get(id);
            if (!sql.startsWith('UPDATE members SET password_hash') || !row || row.token_version !== v || row.active !== 1) return { meta: { changes: 0 } };
            row.password_hash = hash;
            row.token_version += 1;
            return { meta: { changes: 1 } };
          },
        }),
      }),
    },
  } as unknown as Env;
  return { env, kv };
}

const admin = { memberId: '1', fullName: 'Admin', permissions: [] } as unknown as Me;
const linkOf = (html: string) => /\/login\?reset=([A-Za-z0-9_-]{43})/.exec(html)?.[1] ?? '';

beforeEach(() => {
  vi.restoreAllMocks();
  rows.clear();
  sent.length = 0;
  mailOutcome = { ok: true };
  rows.set(2, { id: 2, full_name: 'Bình', email: 'binh@x.vn', active: 1, token_version: 0, password_hash: null });
  rows.set(3, { id: 3, full_name: 'Cường', email: 'cuong@x.vn', active: 0, token_version: 0, password_hash: null });
  rows.set(9, { id: 9, full_name: 'Quản trị', email: 'qt@x.vn', active: 1, token_version: 0, password_hash: null });
});

describe('sending links', () => {
  it('mails a link to the sign-in page and stores only its hash', async () => {
    const { env, kv } = fakeEnv();
    const r = await sendPasswordResetLinks(env, admin, ['2']);
    expect(r).toEqual({ results: [{ memberId: '2', ok: true }], quotaHit: false });
    const token = linkOf(sent[0]!.html);
    expect(sent[0]!.html).toContain('https://hbac.io.vn/login?reset=');
    expect([...kv.keys()].some((k) => k.includes(token))).toBe(false);
    expect(kv.has(`pwreset:${await hashToken(token)}`)).toBe(true);
    expect(sent[0]!.html).toContain('15 phút');
  });

  it('refuses each member on their own: locked, higher permissions, sent a minute ago', async () => {
    const { env } = fakeEnv();
    await sendPasswordResetLinks(env, admin, ['2']);
    const r = await sendPasswordResetLinks(env, admin, ['2', '3', '9']);
    expect(r.results.map((x) => [x.memberId, x.ok, x.error])).toEqual([
      ['2', false, 'Vừa gửi, đợi 1 phút rồi gửi lại.'],
      ['3', false, 'Tài khoản đang bị khoá.'],
      ['9', false, 'Không thể thao tác trên người có quyền cao hơn bạn.'],
    ]);
  });

  it('takes at most 15 members a call', async () => {
    const { env } = fakeEnv();
    await expect(sendPasswordResetLinks(env, admin, Array.from({ length: 16 }, (_, i) => String(i)))).rejects.toThrow('Tối đa 15');
  });

  it('stops the round at the mail quota and leaves no usable link behind', async () => {
    const { env, kv } = fakeEnv();
    rows.set(4, { id: 4, full_name: 'Dung', email: 'dung@x.vn', active: 1, token_version: 0, password_hash: null });
    mailOutcome = { ok: false, error: 'quota', quotaExceeded: true };
    const r = await sendPasswordResetLinks(env, admin, ['2', '4']);
    expect(r.quotaHit).toBe(true);
    expect(r.results.every((x) => !x.ok)).toBe(true);
    expect(r.results[1]!.error).toContain('hết hạn mức');
    expect([...kv.keys()].filter((k) => k.startsWith('pwreset'))).toEqual([]);
  });
});

describe('using a link', () => {
  const send = async (env: Env) => {
    await sendPasswordResetLinks(env, admin, ['2']);
    return linkOf(sent[sent.length - 1]!.html);
  };

  it('sets the password, signs in, and works once', async () => {
    const { env } = fakeEnv();
    const token = await send(env);
    const session = await resetPasswordWithLink(env, token, 'matkhaumoi1');
    expect(session.token).toBe('session-2-1');
    expect(rows.get(2)!.password_hash).toMatch(/^pbkdf2\$/);
    expect(rows.get(2)!.token_version).toBe(1);
    await expect(resetPasswordWithLink(env, token, 'matkhaumoi2')).rejects.toThrow('RESET_LINK_INVALID');
  });

  it('issues one session for simultaneous redemptions, and kicks only that member', async () => {
    const { env } = fakeEnv();
    const kick = vi.fn(async () => new Response());
    env.TASK_HUB = { idFromName: () => 'club', get: () => ({ fetch: kick }) } as unknown as Env['TASK_HUB'];
    const token = await send(env);
    const results = await Promise.allSettled([
      resetPasswordWithLink(env, token, 'matkhaumoi1'),
      resetPasswordWithLink(env, token, 'matkhaumoi2'),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((r) => r.status === 'rejected')).toMatchObject({ reason: { code: 'RESET_LINK_INVALID' } });
    expect(kick).toHaveBeenCalledTimes(1);
    expect(kick).toHaveBeenCalledWith('https://hub/kick?members=2', { method: 'POST' });
  });

  it('is void once a newer link is sent', async () => {
    const { env, kv } = fakeEnv();
    const first = await send(env);
    [...kv.keys()].filter((k) => k.startsWith('pwresetcd:')).forEach((k) => kv.delete(k));
    const second = await send(env);
    await expect(resetPasswordWithLink(env, first, 'matkhaumoi1')).rejects.toThrow('RESET_LINK_INVALID');
    await expect(resetPasswordWithLink(env, second, 'matkhaumoi1')).resolves.toBeTruthy();
  });

  it('is void once the password changed some other way', async () => {
    const { env } = fakeEnv();
    const token = await send(env);
    rows.get(2)!.token_version = 5;
    await expect(resetPasswordWithLink(env, token, 'matkhaumoi1')).rejects.toThrow('RESET_LINK_INVALID');
  });

  it('rejects an expired timestamp even when the KV record is still readable', async () => {
    const { env, kv } = fakeEnv();
    const token = await send(env);
    const expiresAt = JSON.parse(kv.get(`pwreset:${await hashToken(token)}`)!).expiresAt;
    const now = vi.spyOn(Date, 'now').mockReturnValue(expiresAt);
    try {
      await expect(resetPasswordWithLink(env, token, 'matkhaumoi1')).rejects.toThrow('RESET_LINK_INVALID');
    } finally {
      now.mockRestore();
    }
  });

  it('refuses a short password, a made-up link, and a locked account', async () => {
    const { env } = fakeEnv();
    const token = await send(env);
    await expect(resetPasswordWithLink(env, token, 'ngan')).rejects.toThrow('WEAK_PASSWORD');
    await expect(resetPasswordWithLink(env, 'x'.repeat(43), 'matkhaumoi1')).rejects.toThrow('RESET_LINK_INVALID');
    await expect(resetPasswordWithLink(env, '../etc', 'matkhaumoi1')).rejects.toThrow('RESET_LINK_INVALID');
    rows.get(2)!.active = 0;
    await expect(resetPasswordWithLink(env, token, 'matkhaumoi1')).rejects.toThrow('ACCOUNT_INACTIVE');
  });
});
