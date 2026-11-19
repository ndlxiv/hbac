import type { DocCategory, DocLink } from '@hbac/contract';

/**
 * A document being written, kept on this device while it is written (Plan CE D), so a tab closed by mistake or a
 * crash loses nothing: offered back the next time the same member opens the same document (or a new one), and
 * forgotten once it is saved or deleted. Per member, so a shared computer never shows one member's draft to another.
 * Pure parts, with the storage passed in, so they are tested without a browser.
 */
export interface DocDraft {
  title: string;
  category: DocCategory;
  summary: string;
  body: string;
  links: DocLink[];
  /** When it was kept, epoch ms. */
  at: number;
}

export interface DraftStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** A week: an older draft is let go rather than offered. */
export const DOC_DRAFT_TTL_MS = 7 * 86_400_000;

export const docDraftKey = (memberId: string, docId: number | null) => `hbac-doc-draft:${memberId}:${docId ?? 'new'}`;

export function writeDocDraft(store: DraftStore, key: string, draft: DocDraft): void {
  try {
    store.setItem(key, JSON.stringify(draft));
  } catch {
    // Full or blocked storage: the draft just is not kept.
  }
}

export function readDocDraft(store: DraftStore, key: string, now = Date.now()): DocDraft | null {
  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<DocDraft>;
    if (typeof d.title !== 'string' || typeof d.body !== 'string' || typeof d.at !== 'number') return null;
    if (now - d.at > DOC_DRAFT_TTL_MS) {
      store.removeItem(key);
      return null;
    }
    return { title: d.title, body: d.body, category: (d.category ?? 'process') as DocCategory, summary: typeof d.summary === 'string' ? d.summary : '', links: Array.isArray(d.links) ? d.links : [], at: d.at };
  } catch {
    return null;
  }
}

export function clearDocDraft(store: DraftStore, key: string): void {
  try {
    store.removeItem(key);
  } catch {
    /* blocked storage: nothing kept */
  }
}

/** Whether a kept draft says anything the document (as it opened) does not: only then is it offered back. */
export function draftDiffers(d: DocDraft, now: Pick<DocDraft, 'title' | 'category' | 'summary' | 'body' | 'links'>): boolean {
  return d.title !== now.title || d.body !== now.body || d.summary !== now.summary || d.category !== now.category || JSON.stringify(d.links) !== JSON.stringify(now.links);
}
