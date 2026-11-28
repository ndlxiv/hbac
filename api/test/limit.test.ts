import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { Env } from '../src/env';
import { LIMITS, limitPerMember } from '../src/lib/limit';

const kv = () => {
  const m = new Map<string, string>();
  return { CACHE: { get: async (k: string) => m.get(k) ?? null, put: async (k: string, v: string) => void m.set(k, v) } } as unknown as Env;
};

describe('the brake on costly actions (Plan CO 2.3)', () => {
  it('lets a member do it up to the limit, then says to wait; another member is counted apart', async () => {
    const env = kv();
    for (let i = 0; i < 3; i++) await limitPerMember(env, 'buildExportNow', { memberId: '1' }, 3);
    await expect(limitPerMember(env, 'buildExportNow', { memberId: '1' }, 3)).rejects.toMatchObject({ status: 429 });
    await expect(limitPerMember(env, 'buildExportNow', { memberId: '2' }, 3)).resolves.toBeUndefined();
  });

  it('is put on every action that mails, calls Google or rebuilds the analytics', () => {
    const src = readFileSync(fileURLToPath(new URL('../src/routes/handlers.ts', import.meta.url)), 'utf8');
    for (const name of Object.keys(LIMITS)) expect(src).toMatch(new RegExp(`${name}: async[^\\n]*limitPerMember\\(env, '${name}'`));
  });
});
