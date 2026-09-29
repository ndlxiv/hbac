import { isLinkTarget } from './markdown-edit';

/**
 * Formatted text pasted into the article editor (Google Docs, Word, a web page)
 * turned into Markdown (Plan Z): bold, italic, strikethrough, headings, lists,
 * links and tables survive; pictures are dropped (Docs gives temporary
 * addresses, so they have to be uploaded), and only web, mail and phone links
 * are kept. The converter is loaded on the first such paste only.
 */

/** Whether a paste carries formatting worth converting, rather than plain text. */
export function hasFormatting(html: string): boolean {
  return /<(b|strong|i|em|h[1-6]|ul|ol|li|table|a\s|span[^>]+style=)/i.test(html);
}

/** Wraps `inner` in `mark`, keeping surrounding spaces outside so the Markdown still parses. */
function around(inner: string, mark: string): string {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(inner)!;
  return m[2] ? `${m[1]}${mark}${m[2]}${mark}${m[3]}` : inner;
}

/**
 * Docs and Word tables have no header row, and a Markdown table needs one:
 * the first row becomes it (td → th), so the table keeps its shape.
 */
export function headerRows(html: string): string {
  return html.replace(/<table[\s\S]*?<\/table>/gi, (table) => {
    if (/<th[\s>]/i.test(table)) return table;
    return table.replace(/<tr[\s\S]*?<\/tr>/i, (row) => row.replace(/<td(\s|>)/gi, '<th$1').replace(/<\/td>/gi, '</th>'));
  });
}

export async function htmlToMarkdown(html: string): Promise<string> {
  const [{ default: TurndownService }, gfm] = await Promise.all([import('turndown'), import('@joplin/turndown-plugin-gfm')]);
  const td = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-', emDelimiter: '_', strongDelimiter: '**', codeBlockStyle: 'fenced' });
  td.use([gfm.tables, gfm.strikethrough, gfm.taskListItems]);
  td.remove(['style', 'script', 'meta', 'title', 'picture', 'video', 'iframe']);
  td.remove((n) => n.nodeName.toLowerCase() === 'svg');
  const style = (n: HTMLElement) => (n.getAttribute?.('style') ?? '').toLowerCase();

  // Google Docs wraps the whole paste in <b style="font-weight:normal">: not bold at all.
  td.addRule('docs-wrapper', {
    filter: (n) => n.nodeName === 'B' && /font-weight:\s*normal/.test(style(n as HTMLElement)),
    replacement: (content) => content,
  });
  // Docs and Word mark bold, italic and strikethrough with styles on spans.
  td.addRule('styled-span', {
    filter: (n) => n.nodeName === 'SPAN',
    replacement: (content, n) => {
      const st = style(n as HTMLElement);
      let out = content;
      if (/line-through/.test(st)) out = around(out, '~~');
      if (/font-style:\s*italic/.test(st)) out = around(out, '_');
      if (/font-weight:\s*(bold|[6-9]00)/.test(st)) out = around(out, '**');
      return out;
    },
  });
  // The article's title is its only h1: a pasted h1 or h2 becomes a section, h3 and below a subsection.
  td.addRule('headings', {
    filter: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'],
    replacement: (content, n) => `\n\n${n.nodeName === 'H1' || n.nodeName === 'H2' ? '##' : '###'} ${content.replace(/\s+/g, ' ').trim()}\n\n`,
  });
  // Before the built-in image rule: a pasted picture has no lasting address.
  td.addRule('no-images', { filter: ['img'], replacement: () => '' });
  td.addRule('safe-links', {
    filter: (n) => n.nodeName === 'A',
    replacement: (content, n) => {
      let href = (n as HTMLElement).getAttribute('href') ?? '';
      // Docs routes links through google.com/url?q=…
      try {
        const u = new URL(href);
        if (/(^|\.)google\.com$/.test(u.hostname) && u.pathname === '/url' && u.searchParams.get('q')) href = u.searchParams.get('q')!;
      } catch {
        // not a URL: kept as text below
      }
      return content.trim() && isLinkTarget(href) ? `[${content.trim()}](${href})` : content;
    },
  });
  return td
    .turndown(headerRows(html))
    .replace(/\u00a0/g, ' ')
    // Turndown pads list markers ("-   item"); one space reads as people type it.
    .replace(/^(\s*)([-*]|\d+\.)[ \t]{2,}/gm, '$1$2 ')
    .replace(/\n[ \t]+\n/g, '\n\n')
    // Docs puts each item in a <p>: without this, items come out a blank line apart.
    .replace(/^(\s*(?:[-*]|\d+\.) .*)\n\n(?=\s*(?:[-*]|\d+\.) )/gm, '$1\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
