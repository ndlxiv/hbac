import { POST_CATEGORY_LABELS, type PublicPost } from '@hbac/contract';
import { CalendarDays } from 'lucide-react';
import { Link } from 'react-router-dom';
import { dropVariants, srcSetFor } from '../../lib/image-variants';

const CATEGORY_CLS: Record<string, string> = {
  'tin-tuc': 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300',
  'thong-bao': 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  'su-kien': 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
};

/** dd/mm/yyyy from the stored `YYYY-MM-DD HH:MM:SS`, which is already Vietnam time: its date is the day to show. */
export function formatPostDate(value: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(value ?? '');
}

/** `priority`: the card is above the fold, so its cover is the page's largest
 *  paint and should not wait for the lazy-loading heuristic. `heading` is the
 *  title's level: h2 on the news page (under its h1), h3 under a section's h2. */
export function PostCard({ post, priority = false, heading: Heading = 'h3' }: { post: PublicPost; priority?: boolean; heading?: 'h2' | 'h3' }) {
  return (
    <Link
      to={`/news/${post.slug}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm transition-[box-shadow,transform] duration-200 hover:-translate-y-1 hover:shadow-md active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 dark:border-navy-700 dark:bg-navy-800"
    >
      <div className="aspect-[16/9] overflow-hidden bg-slate-100 dark:bg-navy-900">
        {post.coverUrl ? (
          <img
            src={post.coverUrl}
            // Plan AE 2.2: a copy the size of the card, the original only on wide screens.
            srcSet={srcSetFor(post.coverUrl, [480, 800])}
            sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw"
            onError={(e) => dropVariants(e.currentTarget, post.coverUrl!)}
            alt=""
            width={640}
            height={360}
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : 'auto'}
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          // No cover: a branded placeholder rather than a broken image icon.
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-navy-800 to-brand-700">
            <img src="/logo/ava-white.webp" alt="" width={48} height={48} loading="lazy" decoding="async" className="h-12 w-12 rounded-full opacity-70" />
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center gap-2">
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
              CATEGORY_CLS[post.category] ?? CATEGORY_CLS['tin-tuc']
            }`}
          >
            {POST_CATEGORY_LABELS[post.category]}
          </span>
          <span className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
            <CalendarDays size={12} /> {formatPostDate(post.publishedAt)}
          </span>
        </div>

        <Heading className="mt-3 line-clamp-2 text-base font-bold leading-snug text-slate-800 transition-colors group-hover:text-brand-700 dark:text-slate-100 dark:group-hover:text-brand-400">
          {post.title}
        </Heading>
        {post.excerpt && (
          <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            {post.excerpt}
          </p>
        )}
      </div>
    </Link>
  );
}
