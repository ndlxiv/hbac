import { splitAligned, type Align, type ImageSize, DEFAULT_MAIL_ACCENT, sanitizeMailStyle, type MailStyle } from '@hbac/contract';
import rehypeStringify from 'rehype-stringify';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { escapeHtml } from './templates';

/**
 * A mail body written in Markdown (Plan AB), as HTML mail clients show well.
 *
 * - Raw HTML in the Markdown is dropped (remark-rehype's default), as on the site.
 * - Styles are written on each element: Gmail and Outlook ignore most <style>.
 * - Aligned blocks (:::center …) are the site's (splitAligned), as inline styles.
 * - {{Variables}} are filled after rendering with HTML-escaped values, so a
 *   value can never become markup; a link or picture address must end up
 *   http(s), mailto or tel, whatever a value put in it.
 * - A picture uploaded to the site (a path) gets the site's address in front.
 */

type Node = { type: string; tagName?: string; properties?: Record<string, unknown>; children?: Node[] };

const STYLE: Record<string, string> = {
  p: 'margin:0 0 12px',
  h1: 'font-size:22px;line-height:1.3;margin:20px 0 10px;color:#0f172a',
  h2: 'font-size:20px;line-height:1.3;margin:20px 0 10px;color:#0f172a',
  h3: 'font-size:17px;line-height:1.3;margin:16px 0 8px;color:#0f172a',
  a: 'color:#0284c7;text-decoration:underline',
  ul: 'margin:0 0 12px;padding-left:22px',
  ol: 'margin:0 0 12px;padding-left:22px',
  li: 'margin:2px 0',
  blockquote: 'margin:0 0 12px;padding-left:12px;border-left:4px solid #bae6fd;color:#475569',
  table: 'border-collapse:collapse;width:100%;margin:0 0 12px;font-size:14px',
  th: 'border:1px solid #e2e8f0;padding:6px 10px;background:#f8fafc;text-align:left',
  td: 'border:1px solid #e2e8f0;padding:6px 10px',
  img: 'max-width:100%;height:auto;border-radius:8px',
  code: 'background:#f1f5f9;padding:1px 4px;border-radius:4px;font-size:13px',
  pre: 'background:#0f172a;color:#f1f5f9;padding:12px;border-radius:8px;overflow-x:auto',
  hr: 'border:none;border-top:1px solid #e2e8f0;margin:16px 0',
};

/**
 * A link written [Đăng ký ngay](https://… "nút") is drawn as a button (Plan AM),
 * in the mail's accent colour: HBACACCENT is put in by campaignLayout.
 */
export const BUTTON_TITLE = 'nút';
const BUTTON_STYLE =
  'display:inline-block;background-color:HBACACCENT;color:#ffffff;text-decoration:none;font-weight:bold;padding:10px 22px;border-radius:8px';
const ALIGN_STYLE: Record<Align, string> = { left: 'text-align:left', center: 'text-align:center', right: 'text-align:right', justify: 'text-align:justify' };
const SIZE_WIDTH: Record<ImageSize, string> = { small: '40%', medium: '60%', full: '100%' };

/** An address a mail may link to or load a picture from. */
export const safeMailUrl = (u: string): boolean => /^(https?:\/\/|mailto:|tel:)/i.test(u.trim());

function styleTree(node: Node, base: string, size: ImageSize | null): void {
  if (node.type === 'element' && node.tagName) {
    const props = (node.properties ??= {});
    const own = STYLE[node.tagName];
    if (node.tagName === 'img') {
      const src = String(props.src ?? '');
      const abs = src.startsWith('/') && base ? `${base}${src}` : src;
      if (safeMailUrl(abs)) props.src = abs;
      else delete props.src;
      props.style = size ? `${own};width:${SIZE_WIDTH[size]}` : own;
    } else if (node.tagName === 'a') {
      const href = String(props.href ?? '');
      if (!safeMailUrl(href) && !/^HBACVAR\d+X/.test(href)) delete props.href;
      props.target = '_blank';
      const button = String(props.title ?? '').trim().toLowerCase() === BUTTON_TITLE;
      if (button) delete props.title;
      props.style = button ? BUTTON_STYLE : own;
    } else if (own) props.style = own;
  }
  for (const child of node.children ?? []) styleTree(child, base, size);
}

function renderPart(markdown: string, base: string, size: ImageSize | null): string {
  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype)
    .use(() => (tree: Node) => styleTree(tree, base, size))
    .use(rehypeStringify);
  return String(processor.processSync(markdown));
}

const decodeAttr = (s: string) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x3A;/gi, ':');

/** A mail body rendered once, its {{variables}} left as markers to fill for each recipient (Plan AD). */
export interface CompiledBody {
  html: string;
  names: string[];
}

/**
 * Renders the Markdown once. Variables become plain markers first, so Markdown
 * never sees (or mangles) them; `fillMailBody` puts each recipient's values in.
 * A campaign to 300 people parses its Markdown once instead of 300 times.
 */
export function compileMailBody(markdown: string, base: string): CompiledBody {
  const names: string[] = [];
  const marked = String(markdown ?? '').replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_all, name: string) => {
    names.push(name.normalize('NFC'));
    return `HBACVAR${names.length - 1}X`;
  });
  const html = splitAligned(marked)
    .map((seg) => {
      const inner = renderPart(seg.text, base.replace(/\/+$/, ''), seg.size);
      return seg.align ? `<div style="${ALIGN_STYLE[seg.align]}">${inner}</div>` : inner;
    })
    .join('\n');
  return { html, names };
}

/** One recipient's HTML: values HTML-escaped, every address checked again once filled. */
export function fillMailBody(body: CompiledBody, fields: Record<string, string>): string {
  const filled = body.html.replace(/HBACVAR(\d+)X/g, (_all, i: string) => {
    const name = body.names[Number(i)]!;
    return name in fields ? escapeHtml(fields[name]) : escapeHtml(`{{${name}}}`);
  });
  // A value may have been put into an address: check every address again once filled.
  return filled.replace(/\s(href|src)="([^"]*)"/g, (all, attr: string, url: string) => (safeMailUrl(decodeAttr(url)) ? all : attr === 'href' ? '' : ' src=""'));
}

/**
 * The HTML of a mail body for one recipient. `fields` fill the {{variables}};
 * `base` is the site's address for uploaded pictures.
 */
export function renderMailBody(markdown: string, fields: Record<string, string>, base: string): string {
  return fillMailBody(compileMailBody(markdown, base), fields);
}

/**
 * The plain-text part sent next to the HTML (Plan AD): the Markdown itself with
 * the values filled, which reads fine as text. A mail with only HTML scores
 * worse with spam filters.
 */
export function mailText(markdown: string, fields: Record<string, string>, club: string, contact: string): string {
  const body = String(markdown ?? '')
    .replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (all, raw: string) => {
      const name = raw.normalize('NFC');
      return name in fields ? String(fields[name]) : all;
    })
    .replace(/^:::.*$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return `${body}\n\n--\nBạn nhận mail này từ ${club}${contact ? `. Liên hệ: ${contact}` : ''}.`;
}

/**
 * The mail around it: a bar on top (the club's name, or the campaign's own line,
 * in its accent colour), the body, an optional line of the sender's (a
 * signature, an address; Plan AM), and always why the reader gets it. Every
 * piece of the frame is text, escaped; the colour is checked by sanitizeMailStyle.
 */
export function campaignLayout(bodyHtml: string, club: string, contact: string, style: MailStyle = sanitizeMailStyle({}), notice = true): string {
  const accent = style.accent || DEFAULT_MAIL_ACCENT;
  const top = style.header || club;
  const own = style.footer ? `<div style="margin-bottom:8px;color:#64748b;">${escapeHtml(style.footer).replace(/\n/g, '<br>')}</div>` : '';
  return `
<div style="font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;max-width:600px;margin:0 auto;color:#334155;line-height:1.6;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
  <div style="background-color:${accent};padding:14px 24px;color:#ffffff;font-weight:bold;font-size:15px;">${escapeHtml(top)}</div>
  <div style="padding:24px 28px;font-size:15px;">${bodyHtml.replace(/HBACACCENT/g, accent)}</div>
  <div style="background-color:#f8fafc;padding:14px 24px;font-size:12px;color:#94a3b8;">
    ${own}${notice ? `Bạn nhận mail này từ ${escapeHtml(club)}${contact ? `. Liên hệ: ${escapeHtml(contact)}` : ''}.` : ''}
  </div>
</div>`.trim();
}
