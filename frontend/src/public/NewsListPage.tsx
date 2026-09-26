import { CATEGORY_SLUGS, POST_CATEGORY_LABELS, categoryFromSlug, type PostCategory } from '@hbac/contract';
import { Inbox } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { usePublicPosts } from '../services/public-queries';
import { PostCard } from './components/PostCard';

const PAGE_SIZE = 9;
const FILTERS: Array<{ key: PostCategory | 'all'; label: string }> = [
  { key: 'all', label: 'Tất cả' },
  { key: 'tin-tuc', label: POST_CATEGORY_LABELS['tin-tuc'] },
  { key: 'thong-bao', label: POST_CATEGORY_LABELS['thong-bao'] },
  { key: 'su-kien', label: POST_CATEGORY_LABELS['su-kien'] },
];

export function NewsListPage() {
  // The filter lives in the URL (?category=events) so a filtered list can be
  // shared. English slugs; the stored category values are unchanged.
  const [params, setParams] = useSearchParams();
  const raw = params.get('category');
  const category: PostCategory | 'all' = categoryFromSlug(raw) ?? 'all';
  const [page, setPage] = useState(0);

  // An old link carrying the stored value (?category=tin-tuc) is rewritten to its slug.
  useEffect(() => {
    if (category !== 'all' && raw !== CATEGORY_SLUGS[category]) {
      setParams({ category: CATEGORY_SLUGS[category] }, { replace: true });
    }
  }, [category, raw, setParams]);

  const { data, isPending, isFetching } = usePublicPosts({
    ...(category === 'all' ? {} : { category }),
    limit: PAGE_SIZE,
    offset: page * PAGE_SIZE,
  });

  const posts = data?.posts ?? [];
  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const pick = (key: PostCategory | 'all') => {
    setParams(key === 'all' ? {} : { category: CATEGORY_SLUGS[key] });
    setPage(0); // a filter change invalidates the current page number
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-12 md:px-6 md:py-16">
      <h1 className="text-3xl font-bold tracking-tight text-slate-900 md:text-4xl dark:text-white">Tin tức</h1>
      <p className="mt-2 text-base text-slate-500 dark:text-slate-400">
        Hoạt động, thông báo và sự kiện của câu lạc bộ.
      </p>

      <div className="mt-6 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => pick(f.key)}
            aria-pressed={category === f.key}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
              category === f.key
                ? 'bg-brand-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-navy-800 dark:text-slate-300 dark:hover:bg-navy-700'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className={`mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 ${isFetching && !isPending ? 'opacity-60' : ''}`}>
        {isPending
          ? [...Array(6)].map((_, i) => (
              <div key={i} className="h-80 animate-pulse rounded-2xl bg-slate-100 dark:bg-navy-800" />
            ))
          : posts.map((p, i) => <PostCard key={p.slug} post={p} priority={i === 0} />)}
      </div>

      {!isPending && posts.length === 0 && (
        <div className="flex flex-col items-center gap-3 py-20 text-slate-400">
          <Inbox size={36} strokeWidth={1.5} />
          <p className="text-sm">Chưa có bài viết nào trong mục này.</p>
        </div>
      )}

      {pages > 1 && (
        <div className="mt-10 flex items-center justify-center gap-2">
          <button
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            disabled={page === 0}
            className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-600 disabled:opacity-40 dark:bg-navy-800 dark:text-slate-300"
          >
            Trước
          </button>
          <span className="px-3 text-sm tabular-nums text-slate-500 dark:text-slate-400">
            {page + 1} / {pages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(pages - 1, p + 1))}
            disabled={page >= pages - 1}
            className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-600 disabled:opacity-40 dark:bg-navy-800 dark:text-slate-300"
          >
            Sau
          </button>
        </div>
      )}
    </div>
  );
}
