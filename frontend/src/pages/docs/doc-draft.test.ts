import { describe, expect, it } from 'vitest';
import { DOC_DRAFT_TTL_MS, clearDocDraft, docDraftKey, draftDiffers, readDocDraft, writeDocDraft, type DocDraft, type DraftStore } from './doc-draft';

const memory = (): DraftStore & { map: Map<string, string> } => {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
};
const draft: DocDraft = { title: 'Quy trình', category: 'process', summary: '', body: '## Một', links: [], at: 1_000 };

describe('a document kept on this device while written (Plan CE D)', () => {
  it('is kept per member and per document, a new one apart', () => {
    expect(docDraftKey('7', 12)).toBe('hbac-doc-draft:7:12');
    expect(docDraftKey('7', null)).toBe('hbac-doc-draft:7:new');
    expect(docDraftKey('8', 12)).not.toBe(docDraftKey('7', 12));
  });

  it('comes back as written, and goes once cleared', () => {
    const s = memory();
    writeDocDraft(s, 'k', draft);
    expect(readDocDraft(s, 'k', 2_000)).toEqual(draft);
    clearDocDraft(s, 'k');
    expect(readDocDraft(s, 'k', 2_000)).toBeNull();
  });

  it('lets go of one older than a week, and of anything it cannot read', () => {
    const s = memory();
    writeDocDraft(s, 'k', draft);
    expect(readDocDraft(s, 'k', draft.at + DOC_DRAFT_TTL_MS + 1)).toBeNull();
    expect(s.map.has('k')).toBe(false);
    s.setItem('bad', '{not json');
    expect(readDocDraft(s, 'bad')).toBeNull();
    s.setItem('half', JSON.stringify({ title: 'x' }));
    expect(readDocDraft(s, 'half')).toBeNull();
  });

  it('never throws when storage is blocked', () => {
    const blocked: DraftStore = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); }, removeItem: () => { throw new Error('x'); } };
    expect(() => writeDocDraft(blocked, 'k', draft)).not.toThrow();
    expect(readDocDraft(blocked, 'k')).toBeNull();
    expect(() => clearDocDraft(blocked, 'k')).not.toThrow();
  });

  it('is offered back only when it says something the document does not', () => {
    const now = { title: 'Quy trình', category: 'process' as const, summary: '', body: '## Một', links: [] };
    expect(draftDiffers(draft, now)).toBe(false);
    expect(draftDiffers({ ...draft, body: '## Hai' }, now)).toBe(true);
    expect(draftDiffers({ ...draft, links: [{ url: 'https://x', title: '' }] }, now)).toBe(true);
  });
});
