/**
 * Aligned blocks in article and mail Markdown (Plan Z): `:::center` … `:::`.
 * Shared by the site (react-markdown) and the mail renderer on the server.
 */
export type Align = 'left' | 'center' | 'right' | 'justify';
export type ImageSize = 'small' | 'medium' | 'full';

export interface Segment {
  align: Align | null;
  size: ImageSize | null;
  text: string;
}

const OPEN = /^:::(left|center|right|justify)(?: (small|medium|full))?\s*$/;
const FENCE = /^(```|~~~)/;

/**
 * Splits an article into plain Markdown and aligned blocks (`:::center` …
 * `:::`, Plan Z). Only these four alignments and three picture sizes are
 * known; anything else, an unclosed block, or one inside a code fence stays
 * ordinary text. Nothing here becomes HTML: each part is still rendered by
 * react-markdown with raw HTML off, inside a div whose class is chosen from a
 * fixed table.
 */
export function splitAligned(body: string): Segment[] {
  const lines = body.split('\n');
  const out: Segment[] = [];
  let plain: string[] = [];
  let fenced = false;
  const flush = () => {
    if (plain.length) out.push({ align: null, size: null, text: plain.join('\n') });
    plain = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (FENCE.test(line)) fenced = !fenced;
    const m = !fenced && OPEN.exec(line);
    const close = m ? lines.indexOf(':::', i + 1) : -1;
    if (m && close > i) {
      flush();
      out.push({ align: m[1] as Align, size: (m[2] as ImageSize) ?? null, text: lines.slice(i + 1, close).join('\n') });
      i = close;
      continue;
    }
    plain.push(line);
  }
  flush();
  return out;
}

