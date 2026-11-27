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

import { errorCodeOf } from '@hbac/contract';
import { sessionLostCode } from './session-lost';

const NUMERIC = /^[1-9][0-9]*$/;

/**
 * Whether a failed link lookup is tried again: never for LINK_NOT_FOUND (an answer, the same every time) or a lost
 * session, once for anything else (a network blip, a 5xx), as every other query in the app is.
 */
export function linkRetry(failures: number, e: unknown): boolean {
  if (errorCodeOf(e) === 'LINK_NOT_FOUND' || sessionLostCode(e)) return false;
  return failures < 1;
}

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

/** A link that could not be followed for a reason other than "no such record": what went wrong, and a way to try again. */
export interface LinkFailure {
  message: string;
  retry: () => void;
}
