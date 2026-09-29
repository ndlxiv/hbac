import { AVATAR_MAX_BYTES, type Me } from '@hbac/contract';
import { logEvent } from '../db/log';
import { getMemberById } from '../db/members';
import type { Env } from '../env';
import { badRequest, notFound } from '../lib/errors';
import { decodeUpload, mediaKeyFor, sniffImage } from '../lib/image';

/**
 * A member's own picture (Plan AA). Only ever the caller's: the actions take
 * no member id. The browser crops and shrinks it; the server trusts none of
 * that and checks the bytes itself.
 */

async function currentKey(env: Env, id: number): Promise<string | null> {
  const row = await env.DB.prepare('SELECT avatar_key FROM members WHERE id = ?').bind(id).first<{ avatar_key: string | null }>();
  return row?.avatar_key ?? null;
}

/** Keys are content hashes, so two members can share one object: it goes only when nobody points at it. */
async function dropIfUnused(env: Env, key: string | null): Promise<void> {
  if (!key) return;
  const used = await env.DB.prepare('SELECT 1 FROM members WHERE avatar_key = ? LIMIT 1').bind(key).first();
  if (!used) await env.MEDIA.delete(key);
}

async function profileOf(env: Env, me: Me): Promise<Me> {
  const updated = await getMemberById(env.DB, Number(me.memberId));
  if (!updated) throw notFound('Không tìm thấy thành viên.');
  return { ...updated, permissions: me.permissions };
}

export async function setMyAvatar(env: Env, me: Me, data: unknown): Promise<Me> {
  const input = (data ?? {}) as { dataBase64?: unknown };
  const bytes = decodeUpload(input.dataBase64, 'Ảnh', AVATAR_MAX_BYTES);
  const type = sniffImage(bytes);
  if (!type || type.ext === 'gif') throw badRequest('Ảnh đại diện chỉ nhận JPEG, PNG hoặc WebP.');

  const id = Number(me.memberId);
  const key = await mediaKeyFor(bytes, type.ext, 'avatar');
  const old = await currentKey(env, id);
  if (old === key) return profileOf(env, me);

  // R2 first, row second: a failure between them leaves a stray object, never a member pointing at nothing.
  await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: type.mime } });
  await env.DB.prepare('UPDATE members SET avatar_key = ? WHERE id = ?').bind(key, id).run();
  await dropIfUnused(env, old);
  await logEvent(env.DB, 'INFO', 'UPDATE_AVATAR', `${me.memberId} ${bytes.length}B`, me.fullName);
  return profileOf(env, me);
}

export async function removeMyAvatar(env: Env, me: Me): Promise<Me> {
  const id = Number(me.memberId);
  const old = await currentKey(env, id);
  if (old) {
    await env.DB.prepare('UPDATE members SET avatar_key = NULL WHERE id = ?').bind(id).run();
    await dropIfUnused(env, old);
    await logEvent(env.DB, 'INFO', 'REMOVE_AVATAR', me.memberId, me.fullName);
  }
  return profileOf(env, me);
}
