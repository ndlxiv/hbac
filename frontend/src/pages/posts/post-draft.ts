import type { PostCategory } from '@hbac/contract';

/** What the editor holds for one article (Plan X5). */
export interface PostDraft {
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  coverUrl: string;
  category: PostCategory;
}

export interface SavedDraft extends PostDraft {
  /** When it was kept on this device, ms since the epoch. */
  savedAt: number;
}

export const draftKey = (postId: number | null) => `hbac:post-draft:${postId ?? 'new'}`;

const FIELDS: Array<keyof PostDraft> = ['title', 'slug', 'excerpt', 'body', 'coverUrl', 'category'];

export function sameDraft(a: PostDraft, b: PostDraft): boolean {
  return FIELDS.every((f) => (a[f] ?? '') === (b[f] ?? ''));
}

/**
 * The copy kept on this device while writing, so a closed tab or a lost
 * connection costs nothing. Storage can be missing or refuse (private window,
 * full): every access is guarded and failure only means no local copy.
 */
export function loadDraft(storage: Storage | undefined, postId: number | null): SavedDraft | null {
  try {
    const raw = storage?.getItem(draftKey(postId));
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<SavedDraft>;
    if (typeof d.body !== 'string' || typeof d.title !== 'string' || typeof d.savedAt !== 'number') return null;
    return {
      title: d.title, slug: String(d.slug ?? ''), excerpt: String(d.excerpt ?? ''), body: d.body,
      coverUrl: String(d.coverUrl ?? ''), category: (d.category ?? 'tin-tuc') as PostCategory, savedAt: d.savedAt,
    };
  } catch {
    return null;
  }
}

export function saveDraft(storage: Storage | undefined, postId: number | null, draft: PostDraft, now = Date.now()): void {
  try {
    storage?.setItem(draftKey(postId), JSON.stringify({ ...draft, savedAt: now }));
  } catch {
    // No local copy, nothing else lost.
  }
}

export function clearDraft(storage: Storage | undefined, postId: number | null): void {
  try {
    storage?.removeItem(draftKey(postId));
  } catch {
    // Nothing to clear.
  }
}
