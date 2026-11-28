import { CATEGORY_SLUGS, categoryFromSlug, foldText, type AdminPost, type PostCategory } from '@hbac/contract';

/** Where an article stands: public, a plain draft, or a draft due to go public on the hour. */
export type PostState = 'published' | 'scheduled' | 'draft';
export type PostCategoryFilter = PostCategory | 'all';
export type PostStateFilter = PostState | 'all';

export const POST_CATEGORIES: readonly PostCategory[] = ['tin-tuc', 'thong-bao', 'su-kien'];
export const POST_STATES: readonly PostState[] = ['published', 'scheduled', 'draft'];

export function postState(p: Pick<AdminPost, 'status' | 'scheduledAt'>): PostState {
  return p.status === 'PUBLISHED' ? 'published' : p.scheduledAt ? 'scheduled' : 'draft';
}

/**
 * The list's filters as the address carries them, the category in the news page's
 * English words (?category=announcements); anything unknown reads as "all".
 */
export function readPostFilters(params: URLSearchParams): { category: PostCategoryFilter; state: PostStateFilter; q: string } {
  const s = params.get('status');
  return {
    category: categoryFromSlug(params.get('category')) ?? 'all',
    state: (POST_STATES as readonly string[]).includes(s ?? '') ? (s as PostState) : 'all',
    q: params.get('q') ?? '',
  };
}

/** The address's word for a category filter ('' for all). */
export function categoryParam(category: PostCategoryFilter): string {
  return category === 'all' ? '' : CATEGORY_SLUGS[category];
}

export function filterPosts(list: readonly AdminPost[], category: PostCategoryFilter, state: PostStateFilter, q: string): AdminPost[] {
  const needle = foldText(q.trim());
  return list.filter(
    (p) =>
      (category === 'all' || p.category === category) &&
      (state === 'all' || postState(p) === state) &&
      (!needle || foldText(`${p.title} ${p.slug} ${p.authorName}`).includes(needle)),
  );
}

/**
 * How many articles each tab and chip would show. A category's count follows the
 * chosen state and a state's count the chosen category, so a number always says
 * what pressing it gives.
 */
export function postCounts(list: readonly AdminPost[], category: PostCategoryFilter, state: PostStateFilter) {
  const byCategory: Record<PostCategoryFilter, number> = { all: 0, 'tin-tuc': 0, 'thong-bao': 0, 'su-kien': 0 };
  const byState: Record<PostStateFilter, number> = { all: 0, published: 0, scheduled: 0, draft: 0 };
  for (const p of list) {
    const s = postState(p);
    if (state === 'all' || s === state) {
      byCategory.all += 1;
      byCategory[p.category] += 1;
    }
    if (category === 'all' || p.category === category) {
      byState.all += 1;
      byState[s] += 1;
    }
  }
  return { byCategory, byState };
}

/** "27/09/2026" from a stored or ISO time; '' when there is none. */
export function shortDate(at: string | undefined | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(at ?? '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/** How many articles "Đang chờ đăng" shows as cards before the rest join the list (Plan CQ 2). */
export const PENDING_CARDS = 6;

/**
 * The hub's first part when nothing is filtered (Plan CQ 2, as Tài liệu shows what is pinned): what is not public
 * yet, the scheduled ones by the hour they go out, then the drafts in the list's order; at most PENDING_CARDS.
 * `rest` is everything else, in the list's order, so no article is shown twice or left out.
 */
export function splitPending(list: readonly AdminPost[]): { pending: AdminPost[]; rest: AdminPost[] } {
  const scheduled = list.filter((p) => postState(p) === 'scheduled').sort((a, b) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? ''));
  const drafts = list.filter((p) => postState(p) === 'draft');
  const pending = [...scheduled, ...drafts].slice(0, PENDING_CARDS);
  const taken = new Set(pending.map((p) => p.id));
  return { pending, rest: list.filter((p) => !taken.has(p.id)) };
}
