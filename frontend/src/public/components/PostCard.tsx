import { POST_CATEGORY_LABELS, type PublicPost } from '@hbac/contract';
import { CalendarDays } from 'lucide-react';
import { Link } from 'react-router-dom';

const CATEGORY_CLS: Record<string, string> = {
  'tin-tuc': 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300',
  'thong-bao': 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  'su-kien': 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
};

/** dd/mm/yyyy from the stored `YYYY-MM-DD HH:MM:SS`. */
export function formatPostDate(value: string): string {
  const d = new Date(value.replace(' ', 'T') + (value.includes('T') ? '' : 'Z'));
  if (Number.isNaN(d.getTime())) return value.slice(0, 10);
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function PostCard({ post }: { post: PublicPost }) {
  return (
    <Link
      to={`/tin-tuc/${post.slug}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 dark:border-navy-700 dark:bg-navy-800"
    >
      <div className="aspect-[16/9] overflow-hidden bg-slate-100 dark:bg-navy-900">
        {post.coverUrl ? (
          <img
            src={post.coverUrl}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          // No cover: a branded placeholder rather than a broken image icon.
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-navy-800 to-brand-700">
            <img src="/logo/ava-white.png" alt="" className="h-12 w-12 rounded-full opacity-70" />
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center gap-2">
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
              CATEGORY_CLS[post.category] ?? CATEGORY_CLS['tin-tuc']
            }`}
          >
            {POST_CATEGORY_LABELS[post.category]}
          </span>
          <span className="flex items-center gap-1 text-xs text-slate-400">
            <CalendarDays size={12} /> {formatPostDate(post.publishedAt)}
          </span>
        </div>

        <h3 className="mt-3 line-clamp-2 text-base font-bold leading-snug text-slate-800 transition-colors group-hover:text-brand-600 dark:text-slate-100 dark:group-hover:text-brand-400">
          {post.title}
        </h3>
        {post.excerpt && (
          <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            {post.excerpt}
          </p>
        )}
      </div>
    </Link>
  );
}
