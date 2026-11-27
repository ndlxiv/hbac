/**
 * UUIDs identify records in links. Integer ids remain private database keys so
 * existing foreign keys and historical reports do not need to be rewritten.
 */
export type PublicIdTable = 'members' | 'posts' | 'mail_campaigns' | 'events' | 'projects' | 'tasks' | 'bills';
export type PublicLinkTable = 'projects' | 'tasks' | 'bills';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Accepts old numeric links so they can redirect to their canonical UUID URL. */
export async function resolveRecordId(db: D1Database, table: PublicIdTable, ref: string | number): Promise<number | null> {
  const value = String(ref);
  if (/^[1-9][0-9]*$/.test(value)) {
    const id = Number(value);
    return Number.isSafeInteger(id) ? id : null;
  }
  if (!UUID_V4.test(value)) return null;
  // `table` is a closed union owned by this module, never request text.
  const row = await db.prepare(`SELECT id FROM ${table} WHERE public_id = ?`).bind(value.toLowerCase()).first<{ id: number }>();
  return row?.id ?? null;
}

/** Resolve a link, including old numeric links, and return its canonical UUID. */
export async function resolvePublicLink(db: D1Database, table: PublicLinkTable, ref: string): Promise<{ id: number; publicId: string } | null> {
  const id = await resolveRecordId(db, table, ref);
  if (id === null) return null;
  const row = await db.prepare(`SELECT id, public_id AS publicId FROM ${table} WHERE id = ?`).bind(id).first<{ id: number; publicId: string }>();
  return row ?? null;
}
