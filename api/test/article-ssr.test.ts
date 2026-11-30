import { ArticleFrame } from '@hbac/article';
import type { PublicPostDetail } from '@hbac/contract';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { renderArticleHtml, SSR_MARK } from '../src/article-ssr';

const post = (body: string, over: Partial<PublicPostDetail> = {}): PublicPostDetail => ({
  slug: 'bai-mau',
  title: 'Bài mẫu <b>không đậm</b>',
  excerpt: 'Tóm tắt',
  coverUrl: '/api/public/media/img/' + 'a'.repeat(64) + '.webp',
  category: 'news',
  publishedAt: '2026-11-30 09:00:00',
  authorName: 'Nguyễn Văn A',
  body,
  ...over,
});

const SAMPLE = [
  '## Tiêu đề phụ',
  '',
  'Đoạn **đậm**, *nghiêng*, ~~gạch~~ và [liên kết](https://example.com/a?b=1&c=2).',
  '',
  '| Cột 1 | Cột 2 |',
  '| --- | --- |',
  '| a | b |',
  '',
  '- [x] xong',
  '- [ ] chưa',
  '',
  ':::center',
  '![Ảnh giữa](/api/public/media/img/' + 'b'.repeat(64) + '.webp "Chú thích ảnh")',
  ':::',
  '',
  '> trích dẫn',
].join('\n');

/** What the browser's article page renders for the same post: the same component, the same props. */
const clientArticle = (p: PublicPostDetail) =>
  renderToString(
    createElement(ArticleFrame, {
      post: { category: p.category, title: p.title, publishedAt: p.publishedAt, authorName: p.authorName, coverUrl: p.coverUrl, body: p.body },
      back: null,
    }),
  );

describe('the article rendered into the page (Plan DL 1)', () => {
  it('holds the very article markup the browser renders', () => {
    const html = renderArticleHtml(post(SAMPLE));
    const client = clientArticle(post(SAMPLE));
    // Past the opening <article> tag and the way back, it is ArticleView on both sides.
    const inner = (s: string) => s.slice(s.indexOf('>', s.indexOf('<article')) + 1).replace(/^<a [^]*?<\/a>/, '');
    expect(inner(html)).toContain(inner(client).replace(/<\/article>$/, ''));
  });

  it('has the headings, table, checklist, aligned block, caption, link and cover', () => {
    const html = renderArticleHtml(post(SAMPLE));
    expect(html).toContain('<h2>Tiêu đề phụ</h2>');
    expect(html).toContain('<table>');
    expect(html).toContain('type="checkbox"');
    expect(html).toContain('text-center');
    expect(html).toContain('Chú thích ảnh');
    expect(html).toContain('href="https://example.com/a?b=1&amp;c=2"');
    expect(html).toContain('rel="noreferrer noopener"');
    expect(html).toContain('srcSet="/cdn-cgi/image/width=800');
    expect(html).toContain(SSR_MARK);
  });

  it('lets no script, event attribute or javascript: address through', () => {
    const evil = [
      '<script>alert(1)</script>',
      '<img src=x onerror="alert(1)">',
      '[click](javascript:alert(1))',
      '![x](javascript:alert(2))',
      '<a href="javascript:alert(3)" onclick="x()">raw</a>',
      '<iframe src="https://evil.example"></iframe>',
    ].join('\n\n');
    const html = renderArticleHtml(post(evil, { title: '<script>alert(9)</script>' }));
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/<iframe/i);
    expect(html).not.toMatch(/<[a-z][^>]*\son[a-z]+=/i);
    expect(html).not.toMatch(/(?:href|src)="\s*javascript:/i);
  });

  it('stands where the page stands: the same wrapper classes and header height as the real page', () => {
    const layout = readFileSync(new URL('../../frontend/src/public/PublicLayout.tsx', import.meta.url), 'utf8');
    const header = readFileSync(new URL('../../frontend/src/public/components/PublicHeader.tsx', import.meta.url), 'utf8');
    const html = renderArticleHtml(post('x'));
    expect(layout).toContain("'club-site bg-white font-body dark:bg-navy-900'");
    expect(layout).toContain('min-h-app flex flex-col');
    expect(html).toContain('min-h-app flex flex-col club-site bg-white font-body dark:bg-navy-900');
    expect(layout).toContain('<main ref={mainRef} className="min-h-[100svh] flex-1">');
    expect(header).toContain('h-16');
    expect(header).toContain('md:h-[76px]');
    expect(header).toContain('border-b');
    expect(html).toContain('h-[65px] md:h-[77px]');
  });

  it('is only called with a published article (seo.ts passes what getPublishedPost answered)', () => {
    const seo = readFileSync(new URL('../src/seo.ts', import.meta.url), 'utf8');
    expect(seo).toContain('renderArticleHtml(boot.post.data)');
    expect(seo).toContain('getPublishedPost(env, slug)');
  });
});
