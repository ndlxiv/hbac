/**
 * Finding what a link names among what the screen already holds (Plan CK).
 *
 * Links carry a record's UUID (`?task=…`, `?project=…`), or its number in links sent before UUIDs. A screen
 * that already has the record (the board's cards, the projects, a task just clicked) opens it at once from
 * here and never asks the server; only a link to something it does not hold goes to `resolvePublicLink`.
 */
export interface Linkable {
  id: number;
  /** Absent on what was kept before UUIDs: such a record cannot give the address its canonical form. */
  publicId?: string | null;
}

const NUMERIC = /^[1-9][0-9]*$/;

/** The record a link names, matching its UUID in any case, or its number in an old link; null when not held. */
export function findByRef<T extends Linkable>(ref: string | null | undefined, items: Iterable<T>): (T & { publicId: string }) | null {
  const want = ref?.trim().toLowerCase();
  if (!want) return null;
  const id = NUMERIC.test(want) ? Number(want) : null;
  for (const item of items) {
    if (!item.publicId) continue;
    if (id !== null ? item.id === id : item.publicId.toLowerCase() === want) return item as T & { publicId: string };
  }
  return null;
}
