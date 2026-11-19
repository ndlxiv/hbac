import type { Align, ImageSize } from '@hbac/contract';

export type { Align, ImageSize };

/**
 * The editor toolbar's Markdown edits (Plan X5), as pure functions of the text
 * and the selection, so they are tested without a textarea.
 */

export interface Edit {
  text: string;
  /** The selection to restore after the edit. */
  start: number;
  end: number;
}

/**
 * Wraps the selection in `mark` (** for bold, _ for italic). With nothing
 * selected, inserts `placeholder` wrapped and selects it, ready to type over.
 * Wrapping text that is already wrapped unwraps it.
 */
export function wrap(text: string, start: number, end: number, mark: string, placeholder: string): Edit {
  const s = Math.max(0, Math.min(start, text.length));
  const e = Math.max(s, Math.min(end, text.length));
  const before = text.slice(s - mark.length, s);
  const after = text.slice(e, e + mark.length);
  if (e > s && before === mark && after === mark) {
    return { text: text.slice(0, s - mark.length) + text.slice(s, e) + text.slice(e + mark.length), start: s - mark.length, end: e - mark.length };
  }
  const inner = e > s ? text.slice(s, e) : placeholder;
  return { text: text.slice(0, s) + mark + inner + mark + text.slice(e), start: s + mark.length, end: s + mark.length + inner.length };
}

/** The start and end of the whole lines the selection touches. */
function lineSpan(text: string, start: number, end: number): [number, number] {
  const from = text.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
  const nl = text.indexOf('\n', end);
  return [from, nl === -1 ? text.length : nl];
}

/**
 * Starts every line of the selection with `prefix` ("## ", "- ", "> ").
 * `numbered` writes 1. 2. 3. instead. If every line already has it, removes it.
 * Any other heading or list marker on a line is replaced, not stacked.
 */
export function prefixLines(text: string, start: number, end: number, prefix: string, numbered = false): Edit {
  const [from, to] = lineSpan(text, start, end);
  const lines = text.slice(from, to).split('\n');
  const marker = /^(#{1,6} |[-*] |\d+\. |> )/;
  const has = (l: string, i: number) => l.startsWith(numbered ? `${i + 1}. ` : prefix);
  const all = lines.every((l, i) => has(l, i));
  const next = lines.map((l, i) => {
    const bare = l.replace(marker, '');
    return all ? bare : (numbered ? `${i + 1}. ` : prefix) + bare;
  });
  const block = next.join('\n');
  // A range stays selected, so pressing again takes the marker off; a bare caret goes to the line's end, so what
  // is typed next follows the marker instead of replacing it.
  const caret = start === end ? from + block.length : null;
  return { text: text.slice(0, from) + block + text.slice(to), start: caret ?? from, end: caret ?? from + block.length };
}

/** A link on the selection (or on `label`); the URL placeholder is selected to type over. */
export function link(text: string, start: number, end: number, label: string): Edit {
  const s = Math.max(0, Math.min(start, text.length));
  const e = Math.max(s, Math.min(end, text.length));
  const shown = e > s ? text.slice(s, e) : label;
  const url = 'https://';
  const inserted = `[${shown}](${url})`;
  const urlAt = s + shown.length + 3;
  return { text: text.slice(0, s) + inserted + text.slice(e), start: urlAt, end: urlAt + url.length };
}

/**
 * The smallest replacement turning `before` into `after`: what the editor
 * hands to the browser's own insert command, so Ctrl+Z undoes a toolbar edit
 * exactly like typing (Plan Z).
 */
export function diffRange(before: string, after: string): { start: number; end: number; text: string } {
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start++;
  let endB = before.length;
  let endA = after.length;
  while (endB > start && endA > start && before[endB - 1] === after[endA - 1]) {
    endB--;
    endA--;
  }
  return { start, end: endB, text: after.slice(start, endA) };
}


const OPEN = /^:::(left|center|right|justify)(?: (small|medium|full))?\s*$/;

/** The aligned block (its opening and closing line) the selection sits in, if any. */
function blockAround(lines: string[], first: number, last: number): { open: number; close: number } | null {
  for (let o = first; o >= 0; o--) {
    if (lines[o] === ':::' && o < first) return null;
    if (OPEN.test(lines[o]!)) {
      for (let c = Math.max(o + 1, last); c < lines.length; c++) if (lines[c] === ':::') return c >= last ? { open: o, close: c } : null;
      return null;
    }
  }
  return null;
}

/**
 * Aligns the paragraphs the selection touches: wraps them in `:::center` …
 * `:::` (or changes the keyword of the block they are in). Left is the default,
 * so aligning left, or pressing the same alignment again, unwraps. `size` sets
 * the pictures' width inside the block.
 */
export function alignLines(text: string, start: number, end: number, align: Align, size?: ImageSize): Edit {
  const lines = text.split('\n');
  const lineOf = (pos: number) => text.slice(0, pos).split('\n').length - 1;
  const first = lineOf(start);
  const last = lineOf(Math.max(start, end));
  const inside = blockAround(lines, first, last);
  const offsetOf = (line: number) => lines.slice(0, line).reduce((n, l) => n + l.length + 1, 0);

  if (inside) {
    const [, cur, curSize] = OPEN.exec(lines[inside.open]!)!;
    const unwrap = align === 'left' || (cur === align && (size ?? curSize) === curSize && !size);
    const next = unwrap ? [...lines.slice(0, inside.open), ...lines.slice(inside.open + 1, inside.close), ...lines.slice(inside.close + 1)]
      : [...lines.slice(0, inside.open), `:::${align}${size ?? curSize ? ` ${size ?? curSize}` : ''}`, ...lines.slice(inside.open + 1)];
    const out = next.join('\n');
    const from = offsetOf(inside.open);
    const innerEnd = unwrap ? offsetOf(inside.close - 1) : offsetOf(inside.close);
    return { text: out, start: from, end: Math.max(from, innerEnd - 1 + (unwrap ? 0 : 1)) };
  }
  if (align === 'left' && !size) return { text, start, end };
  const open = `:::${align}${size ? ` ${size}` : ''}`;
  const body = lines.slice(first, last + 1);
  const next = [...lines.slice(0, first), open, ...body, ':::', ...lines.slice(last + 1)];
  const from = offsetOf(first);
  const blockText = [open, ...body, ':::'].join('\n');
  return { text: next.join('\n'), start: from, end: from + blockText.length };
}

/** Sets (or clears) the caption of the picture on the caret's line: its Markdown title. */
export function setImageCaption(text: string, caret: number, caption: string): Edit | null {
  const from = text.lastIndexOf('\n', Math.max(0, caret - 1)) + 1;
  const nl = text.indexOf('\n', caret);
  const to = nl === -1 ? text.length : nl;
  const line = text.slice(from, to);
  const m = /!\[([^\]]*)\]\((\S+?)(?:\s+"[^"]*")?\)/.exec(line);
  if (!m) return null;
  const clean = caption.replace(/"/g, '”').replace(/\s+/g, ' ').trim();
  const image = `![${m[1]}](${m[2]}${clean ? ` "${clean}"` : ''})`;
  const next = line.slice(0, m.index) + image + line.slice(m.index + m[0].length);
  return { text: text.slice(0, from) + next + text.slice(to), start: from + m.index, end: from + m.index + image.length };
}

/** Puts a block (a table…) on its own lines at the caret, and selects its first cell to type over. */
export function insertBlock(text: string, start: number, end: number, block: string, select: string): Edit {
  const before = text.slice(0, start);
  const lead = before === '' || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
  const inserted = `${lead}${block}\n`;
  const at = start + lead.length + block.indexOf(select);
  return { text: before + inserted + text.slice(end), start: at, end: at + select.length };
}

/** A link from the dialog: the label shown and the address. */
export function insertLink(text: string, start: number, end: number, label: string, url: string): Edit {
  const shown = label.trim() || url;
  const inserted = `[${shown.replace(/[[\]]/g, '')}](${url.trim()})`;
  return { text: text.slice(0, start) + inserted + text.slice(end), start: start + inserted.length, end: start + inserted.length };
}

/** An address the link dialog accepts: web, mail or phone. */
export const isLinkTarget = (url: string): boolean => /^(https?:\/\/[^\s]+|mailto:[^\s@]+@[^\s@]+|tel:\+?[\d\s-]+)$/i.test(url.trim());

/** Words and minutes of reading (about 200 words a minute), Markdown marks not counted. */
export function readingStats(markdown: string): { words: number; minutes: number } {
  const plain = markdown
    .replace(/^:::.*$/gm, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_~`|-]/g, ' ');
  const words = plain.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  return { words, minutes: words === 0 ? 0 : Math.max(1, Math.round(words / 200)) };
}
