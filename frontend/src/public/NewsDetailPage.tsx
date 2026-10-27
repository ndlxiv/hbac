import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { publicPaths } from '../routes/paths';
import { usePublicPost } from '../services/public-queries';
import { ArticleView } from './components/ArticleView';
import { BackHome } from './components/BackHome';
import { useDocumentTitle } from '../hooks/use-document-title';

/**
 * Article page. The article itself is ArticleView, shared with the editor's
 * preview (Plan X5); it holds the XSS note on how the body is rendered.
 */
export function NewsDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { data: post, isPending, isError } = usePublicPost(slug);
  useDocumentTitle(post ? `${post.title} | HBAC` : null);

  if (isPending) {
    return (
      <div className="mx-auto w-full max-w-4xl animate-pulse px-4 py-12 md:px-6">
        <div className="h-4 w-24 rounded bg-slate-200 dark:bg-navy-800" />
        <div className="mt-4 h-10 w-3/4 rounded bg-slate-200 dark:bg-navy-800" />
        <div className="mt-8 aspect-[16/9] rounded-2xl bg-slate-200 dark:bg-navy-800" />
      </div>
    );
  }

  if (isError || !post) {
    return (
      <div className="mx-auto flex w-full max-w-4xl flex-col items-center gap-4 px-4 py-24 text-center md:px-6">
        <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">Không tìm thấy bài viết</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Bài viết có thể đã bị gỡ, hoặc đường dẫn không đúng.
        </p>
        <Link
          to={publicPaths.news}
          className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-800"
        >
          <ArrowLeft size={15} /> Về trang tin tức
        </Link>
        <BackHome />
      </div>
    );
  }

  return (
    <article className="mx-auto w-full max-w-4xl px-4 py-12 md:px-6 md:py-16">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
        <BackHome />
        <Link
          to={publicPaths.news}
          className="-my-2 inline-flex items-center gap-1.5 py-2 text-sm font-semibold text-brand-700 hover:underline dark:text-brand-400"
        >
          <ArrowLeft size={15} /> Tin tức
        </Link>
      </div>

      <ArticleView post={post} />
    </article>
  );
}
