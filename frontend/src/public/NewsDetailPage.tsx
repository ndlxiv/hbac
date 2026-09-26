import { POST_CATEGORY_LABELS } from '@hbac/contract';
import { ArrowLeft, CalendarDays, User } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { Link, useParams } from 'react-router-dom';
import { publicPaths } from '../routes/paths';
import { usePublicPost } from '../services/public-queries';
import { formatPostDate } from './components/PostCard';
import { useDocumentTitle } from '../hooks/use-document-title';

/**
 * Article page.
 *
 * The body is rendered by react-markdown with raw HTML left disabled (its
 * default). That is the whole XSS story for this page: an author cannot inject
 * markup because markup never gets parsed as markup.
 */
export function NewsDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { data: post, isPending, isError } = usePublicPost(slug);
  useDocumentTitle(post ? `${post.title} | HBAC` : null);

  if (isPending) {
    return (
      <div className="mx-auto w-full max-w-3xl animate-pulse px-4 py-12 md:px-6">
        <div className="h-4 w-24 rounded bg-slate-200 dark:bg-navy-800" />
        <div className="mt-4 h-10 w-3/4 rounded bg-slate-200 dark:bg-navy-800" />
        <div className="mt-8 aspect-[16/9] rounded-2xl bg-slate-200 dark:bg-navy-800" />
      </div>
    );
  }

  if (isError || !post) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-4 px-4 py-24 text-center md:px-6">
        <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">Không tìm thấy bài viết</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Bài viết có thể đã bị gỡ, hoặc đường dẫn không đúng.
        </p>
        <Link
          to={publicPaths.news}
          className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-700"
        >
          <ArrowLeft size={15} /> Về trang tin tức
        </Link>
      </div>
    );
  }

  return (
    <article className="mx-auto w-full max-w-3xl px-4 py-12 md:px-6 md:py-16">
      <Link
        to={publicPaths.news}
        className="-my-2 inline-flex items-center gap-1.5 py-2 text-sm font-semibold text-brand-600 hover:underline dark:text-brand-400"
      >
        <ArrowLeft size={15} /> Tin tức
      </Link>

      <p className="mt-6 text-xs font-bold uppercase tracking-widest text-brand-600 dark:text-brand-400">
        {POST_CATEGORY_LABELS[post.category]}
      </p>
      <h1 className="mt-2 text-3xl font-bold leading-tight tracking-tight text-slate-900 md:text-4xl dark:text-white">
        {post.title}
      </h1>

      <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-slate-400">
        <span className="flex items-center gap-1.5">
          <CalendarDays size={14} /> {formatPostDate(post.publishedAt)}
        </span>
        <span className="flex items-center gap-1.5">
          <User size={14} /> {post.authorName}
        </span>
      </div>

      {post.coverUrl && (
        <img
          src={post.coverUrl}
          alt=""
          className="mt-8 aspect-[16/9] w-full rounded-2xl object-cover shadow-sm"
        />
      )}

      {/* Typography is set here rather than with a plugin so the palette stays
          the app's own in both themes. */}
      <div
        className="mt-8 space-y-4 text-base leading-relaxed text-slate-700 dark:text-slate-300
          [&_a]:font-medium [&_a]:text-brand-600 [&_a]:underline dark:[&_a]:text-brand-400
          [&_blockquote]:border-l-4 [&_blockquote]:border-brand-200 [&_blockquote]:pl-4 [&_blockquote]:italic
          [&_code]:rounded [&_code]:bg-slate-100 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-sm dark:[&_code]:bg-navy-800
          [&_h2]:mt-8 [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-slate-900 dark:[&_h2]:text-white
          [&_h3]:mt-6 [&_h3]:text-xl [&_h3]:font-bold [&_h3]:text-slate-900 dark:[&_h3]:text-white
          [&_img]:rounded-xl
          [&_li]:ml-5 [&_ol]:list-decimal [&_ul]:list-disc
          [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-slate-900 [&_pre]:p-4 [&_pre]:text-sm [&_pre]:text-slate-100"
      >
        <ReactMarkdown
          components={{
            // External links open in a new tab; noreferrer keeps the club's
            // URL out of the destination's analytics.
            a: ({ href, children }) => (
              <a href={href} target="_blank" rel="noreferrer noopener">
                {children}
              </a>
            ),
          }}
        >
          {post.body}
        </ReactMarkdown>
      </div>
    </article>
  );
}
