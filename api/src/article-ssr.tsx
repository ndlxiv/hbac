import { ARTICLE_BACK_CLASS, ArticleBackLabel, ArticleFrame, type ArticleData } from '@hbac/article';
import type { PublicPostDetail } from '@hbac/contract';
import { renderToString } from 'react-dom/server';

/**
 * An article's page as HTML, for the shell's `#root` (Plan DL 1).
 *
 * Until now the text of an article painted only after the main script, the page's chunk and the Markdown chunk had
 * come and run (3.7 s on a phone with a slow connection). This renders the very components the browser renders
 * (`ArticleFrame` of @hbac/article: react-markdown with GFM, raw HTML off, the aligned blocks, the captions, the
 * resized covers), so the two cannot drift, and the text paints with the HTML.
 *
 * Only a published article gets here (`getPublishedPost`; a draft is a 404 before this is called).
 *
 * The browser does not hydrate this markup: the page around it (header, router, theme) is not rendered here. It builds
 * the real page beside it, out of sight, and swaps when it is ready (`frontend/src/lib/ssr-handoff.ts`), so the markup
 * only has to look the same, not to be the same. The wrapper below stands where the page's header and `main` stand.
 */
const PAGE_CLASS = 'min-h-app flex flex-col club-site bg-white font-body dark:bg-navy-900';
/** The public header's height: its 64 px (76 from md) and the border under it. */
const HEADER_SPACE = 'h-[65px] md:h-[77px]';

export const SSR_MARK = 'data-ssr-article';

/**
 * A very long article is left to the browser: the Worker's CPU time per request is small (a typical article takes about
 * 2 ms, 70 paragraphs about 12 ms), and the page is cached for a minute, so a rare giant must not cost more than it gains.
 */
export const MAX_SSR_BODY = 40_000;

/** The article's HTML for `#root`, or '' when it is too long to be worth the Worker's time. */
export function renderArticleHtml(post: PublicPostDetail): string {
  if (post.body.length > MAX_SSR_BODY) return '';
  const data: ArticleData = {
    category: post.category,
    title: post.title,
    publishedAt: post.publishedAt,
    authorName: post.authorName,
    coverUrl: post.coverUrl,
    body: post.body,
  };
  return renderToString(
    <div className={PAGE_CLASS} {...{ [SSR_MARK]: '' }}>
      <div className={HEADER_SPACE} aria-hidden />
      <main className="min-h-[100svh] flex-1">
        <ArticleFrame
          post={data}
          back={
            <a href="/news" className={ARTICLE_BACK_CLASS}>
              <ArticleBackLabel />
            </a>
          }
        />
      </main>
    </div>,
  );
}
