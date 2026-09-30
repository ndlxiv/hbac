import { LATEST_NEWS_LIMIT } from '@hbac/contract';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { publicPaths } from '../../routes/paths';
import { usePublicPosts } from '../../services/public-queries';
import { PostCard } from '../components/PostCard';

export function LatestNews() {
  const { data, isPending } = usePublicPosts({ limit: LATEST_NEWS_LIMIT });
  const posts = data?.posts ?? [];

  // An empty news section on a brand-new site looks broken. Hide it entirely
  // until there is something to show.
  if (!isPending && posts.length === 0) return null;

  return (
    <section id="news" className="mx-auto w-full max-w-[1328px] scroll-mt-20 px-4 py-16 md:px-6 md:py-24">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[13px] font-bold uppercase tracking-[0.2em] text-brand-700 dark:text-brand-400">Tin tức</p>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 md:text-4xl lg:text-[42px] lg:leading-[1.15] dark:text-white">
            Mới nhất từ HBAC
          </h2>
        </div>
        <Link
          to={publicPaths.news}
          className="-my-2 inline-flex items-center gap-1.5 py-2 text-sm font-bold text-brand-700 hover:underline dark:text-brand-400"
        >
          Tất cả bài viết <ArrowRight size={15} />
        </Link>
      </div>

      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {isPending
          ? [...Array(3)].map((_, i) => (
              <div key={i} className="h-80 animate-pulse rounded-2xl bg-slate-100 dark:bg-navy-800" />
            ))
          : posts.map((p) => <PostCard key={p.slug} post={p} />)}
      </div>
    </section>
  );
}
