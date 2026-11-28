import type { AdminPost } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { PENDING_CARDS, categoryParam, filterPosts, postCounts, postState, readPostFilters, shortDate, splitPending } from './posts-list';

const post = (id: number, over: Partial<AdminPost>): AdminPost => ({
  id, publicId: String(id), slug: `bai-${id}`, title: `Bài ${id}`, excerpt: '', body: '', coverUrl: null,
  category: 'tin-tuc', publishedAt: '', authorName: 'Nguyễn Văn An', status: 'DRAFT', ...over,
});

const LIST = [
  post(1, { title: 'Chào tân thành viên', status: 'PUBLISHED', publishedAt: '2026-09-27T10:00:00+07:00' }),
  post(2, { category: 'thong-bao', status: 'PUBLISHED', publishedAt: '2026-09-28T08:00:00+07:00' }),
  post(3, { category: 'thong-bao', scheduledAt: '2026-10-03T09:00:00+07:00' }),
  post(4, { category: 'su-kien' }),
  post(5, { category: 'su-kien', status: 'PUBLISHED', title: 'Hội thảo Mượn phòng' }),
];

describe('posts list', () => {
  it('tells published, scheduled and plain drafts apart', () => {
    expect(LIST.map(postState)).toEqual(['published', 'published', 'scheduled', 'draft', 'published']);
  });

  it('filters by category, state and words without accents', () => {
    expect(filterPosts(LIST, 'thong-bao', 'all', '').map((p) => p.id)).toEqual([2, 3]);
    expect(filterPosts(LIST, 'all', 'published', '').map((p) => p.id)).toEqual([1, 2, 5]);
    expect(filterPosts(LIST, 'su-kien', 'published', '').map((p) => p.id)).toEqual([5]);
    expect(filterPosts(LIST, 'all', 'all', 'muon phong').map((p) => p.id)).toEqual([5]);
    expect(filterPosts(LIST, 'all', 'all', 'bai-4').map((p) => p.id)).toEqual([4]);
  });

  it('counts each tab under the other filter', () => {
    const all = postCounts(LIST, 'all', 'all');
    expect(all.byCategory).toEqual({ all: 5, 'tin-tuc': 1, 'thong-bao': 2, 'su-kien': 2 });
    expect(all.byState).toEqual({ all: 5, published: 3, scheduled: 1, draft: 1 });
    const published = postCounts(LIST, 'thong-bao', 'published');
    expect(published.byCategory).toEqual({ all: 3, 'tin-tuc': 1, 'thong-bao': 1, 'su-kien': 1 });
    expect(published.byState).toEqual({ all: 2, published: 1, scheduled: 1, draft: 0 });
  });

  it('reads the filters from the address, unknown values as all', () => {
    expect(readPostFilters(new URLSearchParams('category=events&status=draft&q=hop'))).toEqual({ category: 'su-kien', state: 'draft', q: 'hop' });
    expect(readPostFilters(new URLSearchParams('category=thong-bao'))).toMatchObject({ category: 'thong-bao' });
    expect(categoryParam('thong-bao')).toBe('announcements');
    expect(categoryParam('all')).toBe('');
    expect(readPostFilters(new URLSearchParams('category=xyz&status=PUBLISHED'))).toEqual({ category: 'all', state: 'all', q: '' });
  });

  it('writes a short date', () => {
    expect(shortDate('2026-09-27T10:00:00+07:00')).toBe('27/09/2026');
    expect(shortDate('')).toBe('');
    expect(shortDate(undefined)).toBe('');
  });

  it('puts what is not public yet first, scheduled by its hour, then drafts; each article once', () => {
    const list = [...LIST, post(6, { scheduledAt: '2026-10-01T09:00:00+07:00' })];
    const { pending, rest } = splitPending(list);
    expect(pending.map((p) => p.id)).toEqual([6, 3, 4]);
    expect(rest.map((p) => p.id)).toEqual([1, 2, 5]);
  });

  it('keeps the cards few; the other drafts stay in the list', () => {
    const many = Array.from({ length: PENDING_CARDS + 3 }, (_, i) => post(i + 1, {}));
    const { pending, rest } = splitPending(many);
    expect(pending).toHaveLength(PENDING_CARDS);
    expect(rest.map((p) => p.id)).toEqual([7, 8, 9]);
  });
});
