import { foldText, type DocCategory, type DocSummary } from '@hbac/contract';

/** The documents screens' small rules, pure so they are tested without rendering. */

/** "Bước 1: Gửi form" → "buoc-1-gui-form": the anchor a heading gets, and the table of contents links to. */
export function headingId(text: string): string {
  return foldText(text).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'muc';
}

export interface OutlineItem {
  level: 2 | 3;
  text: string;
  id: string;
}

/**
 * The table of contents: `##` and `###` headings, outside code blocks. Ids are
 * made unique in document order, the same order the renderer meets them in.
 */
export function outline(markdown: string): OutlineItem[] {
  const items: OutlineItem[] = [];
  const seen = new Map<string, number>();
  let fenced = false;
  for (const line of markdown.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    if (fenced) continue;
    const m = /^(#{2,3})\s+(.+?)\s*#*\s*$/.exec(line);
    if (!m) continue;
    const text = m[2]!.replace(/[*_`]/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').trim();
    items.push({ level: m[1]!.length as 2 | 3, text, id: uniqueId(headingId(text), seen) });
  }
  return items;
}

export function uniqueId(id: string, seen: Map<string, number>): string {
  const n = seen.get(id) ?? 0;
  seen.set(id, n + 1);
  return n === 0 ? id : `${id}-${n + 1}`;
}

/** The documents in one category tab; 'all' keeps every one. The server already puts pinned ones first. */
export function filterDocs(docs: readonly DocSummary[], category: DocCategory | 'all'): DocSummary[] {
  return docs.filter((d) => category === 'all' || d.category === category);
}

/** How many documents each category tab would show. */
export function countByCategory(docs: readonly DocSummary[]): Record<DocCategory | 'all', number> {
  const out: Record<DocCategory | 'all', number> = { all: docs.length, process: 0, form: 0, guide: 0, rule: 0, other: 0 };
  for (const d of docs) out[d.category] += 1;
  return out;
}
