/**
 * The quick editor's pure parts (Plan AZ 3): what it adds to the mail while editing, and
 * taking all of it out again, so the HTML that is saved is the mail and nothing of the
 * editor's. Kept as string work so it is tested without a browser.
 */

/** The attribute that marks what the editor made editable. */
export const EDIT_MARK = 'data-hbac-edit';

/** Outlines that show what can be edited, drawn only inside the editor's frame. */
export const EDIT_STYLE = `
[${EDIT_MARK}] { outline: 1px dashed transparent; outline-offset: 2px; border-radius: 2px; cursor: text; }
[${EDIT_MARK}]:hover { outline-color: rgba(3, 105, 161, 0.45); }
[${EDIT_MARK}]:focus { outline: 2px solid #0369a1; }
a, img { cursor: pointer; }
[data-hbac-picked] { outline: 2px solid #be185d !important; outline-offset: 2px; }
`;

/** Everything the editor added, taken out: the marks, editability, the picked outline and its style block. */
export function cleanEditorMarks(html: string): string {
  return html
    .replace(/<style data-hbac-edit(?:="")?>[\s\S]*?<\/style>/g, '')
    .replace(/\s(?:data-hbac-edit|data-hbac-picked)(?:="[^"]*")?/g, '')
    .replace(/\scontenteditable="(?:true|false|plaintext-only)"/g, '')
    .replace(/\sspellcheck="false"/g, '');
}

/** A whole document out of the frame's: its doctype back on, the editor's traces off. */
export function serializeMail(doctype: string | null, outerHtml: string): string {
  return `${doctype ? '<!doctype html>\n' : ''}${cleanEditorMarks(outerHtml)}`;
}

/** Elements whose own words are edited where they are. */
export const TEXT_TAGS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'TD', 'TH', 'LI', 'BLOCKQUOTE', 'DIV', 'SPAN', 'A', 'FONT', 'CENTER', 'FIGCAPTION', 'DT', 'DD', 'STRONG', 'B', 'EM', 'I', 'U', 'SMALL', 'PRE']);

/** An address a link may take: web, mail, phone, a place in the mail, or a {{variable}} filled per recipient. */
export function isLinkAddress(url: string): boolean {
  const u = url.trim();
  return /^(https?:\/\/|mailto:|tel:|#)/i.test(u) || /^\{\{[^{}]+\}\}/.test(u);
}

/** A picture's address: https (an inbox will not load http), or a {{variable}}. */
export function isImageAddress(url: string): boolean {
  const u = url.trim();
  return /^https:\/\//i.test(u) || /^\{\{[^{}]+\}\}/.test(u);
}

/**
 * A Markdown mail (written before Plan AZ) as a template card shows it (Plan CE C): its words, the headings bold,
 * without the marks a reader never sees ("##", "**", link addresses) and with a variable as the column it fills,
 * "[Họ tên]", instead of "{{Họ tên}}". The cards used to show the raw text.
 */
export function markdownThumb(md: string): Array<{ text: string; heading: boolean }> {
  return md
    .split(/\r?\n/)
    .map((l) => l.trim())
    // A table's line of dashes goes; its rows read as "Mục: Thông tin".
    .filter((l) => l !== '' && !/^:::/.test(l) && !/^\|?[\s:|-]*-{3}[\s:|-]*\|?$/.test(l))
    .slice(0, 14)
    .map((l) => ({
      heading: /^#{1,6}\s/.test(l),
      text: l
        .replace(/^#{1,6}\s+/, '')
        .replace(/^\|(.*)\|$/, (_m, cells: string) => cells.split('|').map((x) => x.trim()).join(': '))
        .replace(/^[-*+]\s+/, '• ')
        .replace(/^>\s?/, '')
        .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/(\*\*|__)(.+?)\1/g, '$2')
        .replace(/(\*|_)(.+?)\1/g, '$2')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\{\{\s*([^}]+?)\s*\}\}/g, '[$1]')
        .trim(),
    }))
    .filter((x) => x.text !== '');
}

/** Where a line's alignment is set: the nearest of these around the words, the picture or the button (Plan CG 6). */
export const BLOCK_TAGS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'DIV', 'TD', 'TH', 'LI', 'BLOCKQUOTE', 'CENTER', 'FIGURE', 'FIGCAPTION', 'DD', 'DT']);

export type Align = 'left' | 'center' | 'right' | 'justify';
export const ALIGNS: Array<{ key: Align; label: string }> = [
  { key: 'left', label: 'Căn trái' },
  { key: 'center', label: 'Căn giữa' },
  { key: 'right', label: 'Căn phải' },
  { key: 'justify', label: 'Căn đều' },
];

/** A picture's width as a share of the line: what mail clients honour (Gmail and Outlook read inline styles). */
export const IMAGE_WIDTHS = [
  { key: 'small', label: 'Nhỏ', percent: 33 },
  { key: 'medium', label: 'Vừa', percent: 66 },
  { key: 'full', label: 'Đầy', percent: 100 },
] as const;

/**
 * One property of an inline style set (or taken out with null), the others kept in their order: alignment and
 * width are written where every mail client reads them, never as a class, which most of them drop.
 */
export function withStyle(style: string | null, prop: string, value: string | null): string {
  const parts = (style ?? '')
    .split(';')
    .map((p) => p.trim())
    .filter((p) => p && p.slice(0, p.indexOf(':')).trim().toLowerCase() !== prop);
  if (value !== null) parts.push(`${prop}: ${value}`);
  return parts.join('; ');
}

/** The alignment a style says, if any. */
export function alignOf(style: string | null, alignAttr: string | null = null): Align | null {
  const m = /(?:^|;)\s*text-align\s*:\s*(left|center|right|justify)/i.exec(style ?? '');
  const v = (m?.[1] ?? alignAttr ?? '').toLowerCase();
  return v === 'left' || v === 'center' || v === 'right' || v === 'justify' ? v : null;
}

/** The picture's width step its style says (by its percent), if it is one of ours. */
export function imageWidthOf(style: string | null): (typeof IMAGE_WIDTHS)[number]['key'] | null {
  const m = /(?:^|;)\s*width\s*:\s*(\d+)%/i.exec(style ?? '');
  return IMAGE_WIDTHS.find((w) => String(w.percent) === m?.[1])?.key ?? null;
}
