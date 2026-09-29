import { readFileSync } from 'node:fs';
import { AVATAR_KEY_PATTERN, AVATAR_MAX_BYTES, MEDIA_KEY_PATTERN, type Me } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { removeMyAvatar, setMyAvatar } from '../src/domain/avatars';
import type { Env } from '../src/env';

const HEX = '0123456789abcdef0123456789abcdef';

describe('avatar keys', () => {
  it('serves only avatar/<hash>.<jpg|png|webp>', () => {
    expect(AVATAR_KEY_PATTERN.test(`avatar/${HEX}.webp`)).toBe(true);
    expect(AVATAR_KEY_PATTERN.test(`avatar/${HEX}.gif`)).toBe(false);
    expect(AVATAR_KEY_PATTERN.test(`avatar/${HEX}.svg`)).toBe(false);
    expect(AVATAR_KEY_PATTERN.test(`avatar/../receipt/${HEX}.jpg`)).toBe(false);
  });
  it('never reaches a receipt or an article image, and the article route never reaches an avatar', () => {
    expect(AVATAR_KEY_PATTERN.test(`receipt/${HEX}.jpg`)).toBe(false);
    expect(AVATAR_KEY_PATTERN.test(`img/${HEX}.webp`)).toBe(false);
    expect(MEDIA_KEY_PATTERN.test(`avatar/${HEX}.webp`)).toBe(false);
  });
});

describe('avatars are changed by their owner only', () => {
  it('the actions take no member id', () => {
    const src = readFileSync(new URL('../../shared/contract/src/actions.ts', import.meta.url), 'utf8');
    expect(src).toMatch(/setMyAvatar: +\{ method: 'POST', +path: '\/me\/avatar', +args: \['data'\]/);
    expect(src).toMatch(/removeMyAvatar: +\{ method: 'DELETE', path: '\/me\/avatar', +args: \[\]/);
  });
});

/** A members table of (id, avatar_key) and an R2 bucket, enough for the avatar statements. */
function fakeEnv(avatars: Record<number, string | null>) {
  const bucket = new Map<string, Uint8Array>();
  const stmt = (sql: string, args: unknown[] = []) => ({
    bind: (...a: unknown[]) => stmt(sql, a),
    first: async () => {
      if (sql.startsWith('SELECT avatar_key')) return { avatar_key: avatars[Number(args[0])] ?? null };
      if (sql.startsWith('SELECT 1 FROM members')) return Object.values(avatars).includes(String(args[0])) ? { 1: 1 } : null;
      // getMemberById
      const id = Number(args[0]);
      return { id, full_name: 'A', email: 'a@x', bank_code: '', bank_number: '', bank_owner: '', active: 1, status: 'active', gen_id: null, avatar_key: avatars[id] ?? null };
    },
    all: async () => ({ results: [] }),
    run: async () => {
      if (sql.startsWith('UPDATE members SET avatar_key = ?')) avatars[Number(args[1])] = String(args[0]);
      if (sql.startsWith('UPDATE members SET avatar_key = NULL')) avatars[Number(args[0])] = null;
      return { meta: {} };
    },
  });
  const env = {
    DB: { prepare: (sql: string) => stmt(sql), batch: async () => [] },
    MEDIA: {
      put: async (k: string, b: Uint8Array) => void bucket.set(k, b),
      delete: async (k: string) => void bucket.delete(k),
    },
  } as unknown as Env;
  return { env, bucket, avatars };
}

const me = (id: number) => ({ memberId: String(id), fullName: 'A', permissions: [] }) as unknown as Me;
const webp = (seed: number) => {
  const b = new Uint8Array(64);
  b.set([...'RIFF'].map((c) => c.charCodeAt(0)), 0);
  b.set([...'WEBP'].map((c) => c.charCodeAt(0)), 8);
  b[20] = seed;
  return btoa(String.fromCharCode(...b));
};

describe('setting and removing a picture', () => {
  it('stores the picture under avatar/ and returns it on the profile', async () => {
    const { env, bucket } = fakeEnv({ 1: null });
    const out = await setMyAvatar(env, me(1), { dataBase64: webp(1) });
    expect(out.avatarUrl).toMatch(/^\/api\/public\/avatars\/avatar\/[0-9a-f]{32}\.webp$/);
    expect([...bucket.keys()]).toEqual([out.avatarUrl!.replace('/api/public/avatars/', '')]);
  });

  it('deletes the replaced picture, unless another member uses the same one', async () => {
    const { env, bucket, avatars } = fakeEnv({ 1: null, 2: null });
    await setMyAvatar(env, me(1), { dataBase64: webp(1) });
    const first = avatars[1]!;
    await setMyAvatar(env, me(2), { dataBase64: webp(1) }); // the same bytes: the same key
    await setMyAvatar(env, me(1), { dataBase64: webp(2) });
    expect(bucket.has(first)).toBe(true); // member 2 still shows it
    await removeMyAvatar(env, me(2));
    expect(bucket.has(first)).toBe(false);
    expect(avatars[2]).toBeNull();
  });

  it('refuses GIF, SVG and anything over the limit', async () => {
    const { env } = fakeEnv({ 1: null });
    const gif = btoa('GIF89a' + '\0'.repeat(20));
    await expect(setMyAvatar(env, me(1), { dataBase64: gif })).rejects.toThrow(/JPEG, PNG hoặc WebP/);
    const svg = btoa('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    await expect(setMyAvatar(env, me(1), { dataBase64: svg })).rejects.toThrow(/JPEG, PNG hoặc WebP/);
    const big = btoa('\0'.repeat(AVATAR_MAX_BYTES + 10));
    await expect(setMyAvatar(env, me(1), { dataBase64: big })).rejects.toThrow(/quá lớn \(tối đa 1 MB\)/);
  });
});
