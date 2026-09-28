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
  return { text: text.slice(0, from) + block + text.slice(to), start: from, end: from + block.length };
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
