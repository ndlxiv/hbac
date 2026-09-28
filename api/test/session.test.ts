import { describe, expect, it } from 'vitest';
import { requireSession } from '../src/domain/auth';
import type { Env } from '../src/env';
import { signToken } from '../src/lib/crypto';

/** Plan AE 3.1: the caller and their access in one batch, and every refusal as before. */

const SECRET = 's'.repeat(40);
const member = { id: 7, full_name: 'An', email: 'an@x.vn', bank_code: 'VCB', bank_number: '0123456789', bank_owner: 'NGUYEN VAN AN', active: 1, status: 'active', gen_id: 1, gen_name: 'Gen 5', token_version: 3 };
const access = [
  { id: 2, name: 'Ban tài chính', is_system: 0, permission: 'bills.approve' },
  { id: 2, name: 'Ban tài chính', is_system: 0, permission: 'reports.view' },
];

function env(row: Record<string, unknown> | null) {
  const calls = { batch: 0, single: 0, sql: [] as string[] };
  const stmt = (sql: string) => ({
    bind: () => ({
      sql,
      first: async () => { calls.single++; return null; },
      all: async () => { calls.single++; return { results: [] }; },
    }),
  });
  const DB = {
    prepare: (sql: string) => stmt(sql),
    batch: async (stmts: Array<{ sql: string }>) => {
      calls.batch++;
      calls.sql.push(...stmts.map((s) => s.sql));
      return [{ results: row ? [row] : [] }, { results: row ? access : [] }];
    },
  };
  return { e: { DB, AUTH_SECRET: SECRET } as unknown as Env, calls };
}

const token = (v = 3, memberId = 7) => signToken(SECRET, { memberId, v } as never);

describe('requireSession', () => {
  it('resolves the member with roles and permissions in a single round trip', async () => {
    const { e, calls } = env(member);
    const me = await requireSession(e, await token());
    expect(me).toMatchObject({ memberId: '7', fullName: 'An', genName: 'Gen 5', bankReady: true, roles: [{ id: 2, name: 'Ban tài chính', isSystem: false }] });
    expect(me.permissions).toEqual(expect.arrayContaining(['bills.approve', 'reports.view']));
    expect(calls.batch).toBe(1);
    expect(calls.single).toBe(0);
    // Never the password hash on a request.
    expect(calls.sql[0]).not.toMatch(/m\.\*|password/);
  });
  it('refuses a revoked token, a locked account, a missing member and no token, as before', async () => {
    await expect(requireSession(env(member).e, await token(2))).rejects.toMatchObject({ code: 'AUTH_EXPIRED' });
    await expect(requireSession(env({ ...member, active: 0 }).e, await token())).rejects.toMatchObject({ code: 'ACCOUNT_INACTIVE' });
    await expect(requireSession(env(null).e, await token())).rejects.toMatchObject({ code: 'AUTH_INVALID' });
    await expect(requireSession(env(member).e, null)).rejects.toMatchObject({ code: 'AUTH_INVALID' });
    await expect(requireSession(env(member).e, 'forged.token')).rejects.toMatchObject({ code: 'AUTH_INVALID' });
  });
});
