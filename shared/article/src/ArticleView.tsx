import { POST_CATEGORY_LABELS, splitAligned, type PostCategory } from '@hbac/contract';
import { ArrowLeft, CalendarDays, User } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { ReactNode } from 'react';
import { ALIGN_CLASS, SIZE_CLASS } from './aligned';
import { ARTICLE_COVER_SIZES, ARTICLE_COVER_WIDTHS, dropVariants, srcSetFor } from './image-variants';

import { formatPostDate } from './date';

export interface ArticleData {
  category: PostCategory;
  title: string;
  /** Empty for a draft: the preview shows it as not yet published. */
  publishedAt: string;
  authorName: string;
  coverUrl: string | null;
  body: string;
}

/**
 * An article as readers see it: category, title, date and author, cover, body.
 *
 * The article page and the editor's preview both render this, so what an
 * author previews is what the site shows (Plan X5). The body is rendered by
 * react-markdown with raw HTML left disabled (its default): an author cannot
 * inject markup because markup never gets parsed as markup.
 */
/** One stretch of the body. Tables, strikethrough and checklists (GFM) since Plan Z. */
function Body({ text }: { text: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        // External links open in a new tab; noreferrer keeps the club's
        // URL out of the destination's analytics.
        a: ({ href, children }) => (
          <a href={href} target="_blank" rel="noreferrer noopener">
            {children}
          </a>
        ),
        // A picture's title is its caption, shown under it as text.
        img: ({ src, alt, title }) =>
          title ? (
            <span className="block">
              <img src={src} alt={alt ?? ''} title={title} />
              <span className="mt-2 block text-sm italic text-slate-500 dark:text-slate-400">{title}</span>
            </span>
          ) : (
            <img src={src} alt={alt ?? ''} />
          ),
        table: ({ children }) => (
          <div className="overflow-x-auto rounded-xl border border-slate-100 dark:border-navy-700">
            <table>{children}</table>
          </div>
        ),
      }}
    >
      {text}
    </ReactMarkdown>
  );
}

export function ArticleView({ post }: { post: ArticleData }) {
  return (
    <>
      <p className="mt-6 text-xs font-bold uppercase tracking-widest text-brand-700 dark:text-brand-400">
        {POST_CATEGORY_LABELS[post.category]}
      </p>
      <h1 className="mt-2 text-3xl font-bold leading-tight tracking-tight text-slate-900 md:text-4xl dark:text-white">
        {post.title}
      </h1>

      <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-1.5">
          <CalendarDays size={14} /> {post.publishedAt ? formatPostDate(post.publishedAt) : 'Chưa đăng'}
        </span>
        <span className="flex items-center gap-1.5">
          <User size={14} /> {post.authorName}
        </span>
      </div>

      {post.coverUrl && (
        <img
          src={post.coverUrl}
          // Plan AE 2.2: the article column is at most 768 px wide.
          srcSet={srcSetFor(post.coverUrl, ARTICLE_COVER_WIDTHS)}
          sizes={ARTICLE_COVER_SIZES}
          onError={(e) => dropVariants(e.currentTarget, post.coverUrl!)}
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
          [&_img]:inline-block [&_img]:rounded-xl
          [&_li]:ml-5 [&_ol]:list-decimal [&_ul]:list-disc
          [&_li.task-list-item]:ml-0 [&_li.task-list-item]:list-none [&_li.task-list-item_input]:mr-2 [&_li.task-list-item_input]:align-[-3px]
          [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-slate-900 [&_pre]:p-4 [&_pre]:text-sm [&_pre]:text-slate-100
          [&_table]:w-full [&_table]:text-sm [&_td]:border-t [&_td]:border-slate-100 [&_td]:px-3 [&_td]:py-2 dark:[&_td]:border-navy-700
          [&_th]:bg-slate-50 [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-semibold dark:[&_th]:bg-navy-900/60"
      >
        {/* Aligned blocks (:::center … :::, Plan Z) each get a class from a fixed table; the text inside is
            still plain Markdown. */}
        {splitAligned(post.body).map((seg, i) =>
          seg.align ? (
            <div key={i} className={`space-y-4 ${ALIGN_CLASS[seg.align]} ${seg.size ? SIZE_CLASS[seg.size] : ''}`}>
              <Body text={seg.text} />
            </div>
          ) : (
            <Body key={i} text={seg.text} />
          ),
        )}
      </div>
    </>
  );
}

/** The link back to the news list: one class string for the page's router Link and the Worker's plain anchor. */
export const ARTICLE_BACK_CLASS =
  '-my-2 inline-flex items-center gap-1.5 py-2 text-sm font-semibold text-brand-700 hover:underline dark:text-brand-400';

/** What is inside that link. */
export function ArticleBackLabel() {
  return (
    <>
      <ArrowLeft size={15} aria-hidden /> Tin tức
    </>
  );
}

/**
 * The article page's own box: the way back (the page passes a router Link, the Worker a plain anchor) and the
 * article. The Worker renders this very component into the page's HTML (Plan DL 1), so both sides cannot drift.
 */
export function ArticleFrame({ post, back }: { post: ArticleData; back: ReactNode }) {
  return (
    <article className="mx-auto w-full max-w-4xl px-4 py-12 md:px-6 md:py-16">
      {back}
      <ArticleView post={post} />
    </article>
  );
}
