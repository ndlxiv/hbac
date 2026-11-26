import type { MailHtmlCheck } from '@hbac/contract';
import rehypeParse from 'rehype-parse';
import rehypeSanitize, { type Options as SanitizeSchema } from 'rehype-sanitize';
import rehypeStringify from 'rehype-stringify';
import { unified } from 'unified';
import type { MailStyle } from '@hbac/contract';
import { campaignLayout, compileMailBody, safeMailUrl, type CompiledBody } from './render-markdown';
import { escapeHtml } from './templates';

/**
 * A mail written in free HTML (Plan AY, 16/10/2026): the whole mail as the reader
 * sees it, pasted from a mail designer or written by hand, with no frame of ours
 * around it. It goes to people outside the club, so it is made safe on every way
 * out (preview, test, queue): what a mail needs is kept (tables, inline styles, a
 * <style> block, pictures, links, buttons drawn as links), anything that runs code,
 * loads a page or posts a form is taken out. The stored text stays as written, so
 * the editor never rewrites what someone is typing.
 */

interface Node {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: Node[];
}

const TAGS = [
  'html', 'head', 'body', 'title', 'meta', 'style',
  'div', 'span', 'p', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'a', 'img', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'caption', 'colgroup', 'col',
  'center', 'font', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'del', 'ins', 'small', 'big', 'sub', 'sup', 'mark',
  'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'blockquote', 'pre', 'code',
  'section', 'header', 'footer', 'article', 'main', 'aside', 'figure', 'figcaption',
];

/** Every element may carry these: what mail layouts are made of. */
const COMMON = [
  'style', 'className', 'id', 'align', 'vAlign', 'width', 'height', 'bgColor', 'border', 'dir', 'lang', 'title', 'role',
  'cellPadding', 'cellSpacing', 'colSpan', 'rowSpan', 'noWrap', 'ariaHidden', 'ariaLabel',
];

const SCHEMA: SanitizeSchema = {
  tagNames: TAGS,
  attributes: {
    '*': COMMON,
    a: ['href', 'target', 'rel', 'name'],
    img: ['src', 'alt'],
    font: ['color', 'face', 'size'],
    meta: ['charSet', 'name', 'content'],
    ol: ['start', 'type'],
    td: ['background'],
    th: ['background'],
    table: ['summary', 'background'],
  },
  protocols: { href: ['http', 'https', 'mailto', 'tel'], src: ['https', 'http'], background: ['https'] },
  // Ids and names are kept as written: a mail's own anchors and styles use them.
  clobberPrefix: '',
  clobber: [],
  allowComments: false,
  allowDoctypes: true,
  // Their content goes with them: a script's text or a frame's fallback is not to show as words.
  strip: ['script', 'iframe', 'object', 'embed', 'noscript', 'template', 'svg', 'math', 'form', 'select', 'textarea'],
};

/** What CSS may not do in a mail: run code (old IE), load another sheet, or point anywhere but https. */
function cleanCss(css: string): string {
  return css
    .replace(/@import[^;]*;?/gi, '')
    .replace(/expression\s*\(/gi, 'x(')
    .replace(/(?:-moz-binding|behavior)\s*:[^;"}]*/gi, '')
    .replace(/url\(\s*(['"]?)\s*(?!https:)[^)]*\)/gi, 'none')
    .replace(/javascript:/gi, '');
}

/** Bring CSS to heel, everywhere it can sit. */
function cleanStyles(node: Node): void {
  if (node.type === 'element') {
    const style = node.properties?.style;
    if (typeof style === 'string') node.properties!.style = cleanCss(style);
    if (node.tagName === 'style') {
      for (const c of node.children ?? []) if (c.type === 'text') c.value = cleanCss(String(c.value ?? ''));
    }
    if (node.tagName === 'meta' && node.properties && 'httpEquiv' in node.properties) delete node.properties.httpEquiv;
  }
  for (const c of node.children ?? []) cleanStyles(c);
}

/** Elements and attributes in a tree, counted: what goes in, against what comes out. */
function census(node: Node, out: Map<string, number> = new Map()): Map<string, number> {
  const add = (k: string) => out.set(k, (out.get(k) ?? 0) + 1);
  if (node.type === 'element' && node.tagName) {
    add(`thẻ ${node.tagName}`);
    for (const [k, v] of Object.entries(node.properties ?? {})) {
      if (v === undefined || v === null || v === false) continue;
      add(/^on/i.test(k) ? `thuộc tính ${k.toLowerCase()}` : `thuộc tính ${k}`);
    }
  } else if (node.type === 'comment') add('ghi chú HTML (<!-- -->)');
  for (const c of node.children ?? []) census(c, out);
  return out;
}

const parser = () => unified().use(rehypeParse, { fragment: false });

/**
 * The body made safe, its {{variables}} left as markers (as compileMailBody does), and
 * what was taken out. `base` makes the club's own picture paths (/api/public/media/…) whole.
 */
export function compileHtmlBody(html: string, base: string): CompiledBody & { removed: string[] } {
  const names: string[] = [];
  const marked = String(html ?? '').replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_all, name: string) => {
    names.push(name.normalize('NFC'));
    return `HBACVAR${names.length - 1}X`;
  });
  const before = census(parser().parse(marked) as unknown as Node);
  const root = base.replace(/\/+$/, '');
  const tree = parser()
    .use(() => (t: Node) => absolutise(t, root))
    .use(rehypeSanitize, SCHEMA)
    .use(() => (t: Node) => cleanStyles(t))
    .runSync(parser().parse(marked)) as unknown as Node;
  const after = census(tree);
  const removed = [...before]
    .filter(([k, n]) => n > (after.get(k) ?? 0) && !/^thẻ (html|head|body)$/.test(k))
    .map(([k, n]) => `${k} × ${n - (after.get(k) ?? 0)}`);
  const out = unified().use(rehypeStringify).stringify(tree as never) as string;
  return { html: out, names, removed };
}

/** The club's picture paths made whole, so they load in an inbox. */
function absolutise(node: Node, base: string): void {
  if (node.type === 'element' && node.tagName === 'img') {
    const src = node.properties?.src;
    if (typeof src === 'string' && src.startsWith('/') && base) node.properties!.src = `${base}${src}`;
  }
  for (const c of node.children ?? []) absolutise(c, base);
}

/**
 * One recipient's mail: values HTML-escaped wherever they land, every address checked
 * again once filled (a value may have become a link), and the line saying why the
 * reader gets it added at the end of the body (decided 16/10/2026: kept, as it helps
 * the mail past spam filters).
 */
export function fillHtmlMail(body: CompiledBody, fields: Record<string, string>, notice: string, base = '', signature = ''): string {
  const filled = body.html.replace(/HBACVAR(\d+)X/g, (_all, i: string) => {
    const name = body.names[Number(i)]!;
    return name in fields ? escapeHtml(fields[name]) : escapeHtml(`{{${name}}}`);
  });
  const root = base.replace(/\/+$/, '');
  const checked = filled.replace(/\s(href|src|background)="([^"]*)"/g, (all, attr: string, raw: string) => {
    const url = raw.replace(/&amp;/g, '&').trim();
    if (attr === 'href') return safeMailUrl(url) || url.startsWith('#') ? all : '';
    // Pictures: https, or the club's own address (http on a local run).
    return /^https:\/\//i.test(url) || (root && url.startsWith(root)) ? all : ` ${attr}=""`;
  });
  // Plan CG 5: the sender's signature (text, escaped, its lines kept), then the line saying why, unless turned off.
  const sign = signature
    ? `<div style="font-family:Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#334155;padding:16px 16px 0;">${escapeHtml(signature).replace(/\n/g, '<br>')}</div>`
    : '';
  const line = notice ? `<div style="font-family:Helvetica,Arial,sans-serif;font-size:12px;line-height:1.5;color:#94a3b8;text-align:center;padding:12px 16px;">${notice}</div>` : '';
  const tail = sign + line;
  if (!tail) return checked;
  return /<\/body>/i.test(checked) ? checked.replace(/<\/body>/i, `${tail}</body>`) : `${checked}${tail}`;
}

/** The line at the end of an HTML mail: why the reader gets it. */
export function noticeLine(club: string, contact: string): string {
  return `Bạn nhận mail này từ ${escapeHtml(club)}${contact ? `. Liên hệ: ${escapeHtml(contact)}` : ''}.`;
}

/** The line a sender ends with (Plan CG 5): theirs when written, the default otherwise, none when turned off. */
export function senderNotice(sender: { reasonEnabled: boolean; reasonLine: string } | undefined, club: string, contact: string): string {
  if (sender && !sender.reasonEnabled) return '';
  return sender?.reasonLine ? escapeHtml(sender.reasonLine) : noticeLine(club, contact);
}

/**
 * The plain-text part sent beside the HTML: its words, its links written out,
 * paragraphs and rows on lines of their own. A mail with only HTML scores worse
 * with spam filters.
 */
export function htmlToText(html: string): string {
  return String(html ?? '')
    .replace(/<(head|style|script|title)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<a\b[^>]*\bhref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_all, href: string, text: string) => {
      const words = text.replace(/<[^>]+>/g, '').trim();
      const url = href.replace(/&amp;/g, '&');
      return !words || words === url || /^mailto:|^tel:/i.test(url) ? words || url : `${words} (${url})`;
    })
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|h[1-6]|li|table|blockquote|section|header|footer)>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '- ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** What the editor shows (Plan AY): the HTML as it will be sent, what was taken out, how big it is. */
export function checkMailHtml(html: string, base: string, notice: string): MailHtmlCheck {
  const compiled = compileHtmlBody(html, base);
  // Variables shown as written, so the preview reads like the template.
  const out = fillHtmlMail(compiled, Object.fromEntries(compiled.names.map((n) => [n, `{{${n}}}`])), notice, base);
  return { html: out, removed: compiled.removed, bytes: new TextEncoder().encode(out).length };
}

/**
 * A Markdown mail written out in HTML (Plan AY's "Chuyển sang HTML", and since Plan AZ
 * every Markdown body that is saved): its frame and content as they were sent, its
 * {{variables}} kept as written, so it can be changed anywhere from there. The line
 * saying why the reader gets it is left out: it is added when sending.
 */
export function markdownMailAsHtml(body: string, style: MailStyle, club: string, contact: string, base: string): string {
  const compiled = compileMailBody(body, base);
  const inner = compiled.html.replace(/HBACVAR(\d+)X/g, (_all, i: string) => `{{${compiled.names[Number(i)]}}}`);
  const frame = campaignLayout(inner, club, contact, style, false);
  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
</head>
<body style="margin:0;padding:24px 12px;background-color:#f1f5f9;">
${frame}
</body>
</html>
`;
}

/**
 * A reply received (Plan CG 7), made safe the same way as what is sent: no script, frame, form or `on…`
 * attribute, no unsafe address or CSS. Shown in a frame that runs nothing, its pictures loaded only on request.
 */
export function sanitizeIncomingHtml(html: string): string {
  const tree = parser()
    .use(rehypeSanitize, SCHEMA)
    .use(() => (t: Node) => cleanStyles(t))
    .runSync(parser().parse(String(html ?? '').slice(0, 400_000))) as unknown as Node;
  return unified().use(rehypeStringify).stringify(tree as never) as string;
}
