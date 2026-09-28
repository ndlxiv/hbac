import { describe, expect, it } from 'vitest';
import { clearDraft, draftKey, loadDraft, sameDraft, saveDraft, type PostDraft } from './post-draft';

class Mem implements Storage {
  private m = new Map<string, string>();
  get length() { return this.m.size; }
  clear() { this.m.clear(); }
  getItem(k: string) { return this.m.get(k) ?? null; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  removeItem(k: string) { this.m.delete(k); }
  setItem(k: string, v: string) { this.m.set(k, v); }
}

const d: PostDraft = { title: 'Tiêu đề', slug: 'tieu-de', excerpt: '', body: 'Nội dung', coverUrl: '', category: 'tin-tuc' };

describe('post drafts on the device', () => {
  it('keeps one draft per article and a separate one for a new article', () => {
    expect(draftKey(null)).toBe('hbac:post-draft:new');
    expect(draftKey(12)).toBe('hbac:post-draft:12');
  });
  it('saves, loads and clears', () => {
    const s = new Mem();
    saveDraft(s, 12, d, 1000);
    expect(loadDraft(s, 12)).toEqual({ ...d, savedAt: 1000 });
    expect(loadDraft(s, null)).toBeNull();
    clearDraft(s, 12);
    expect(loadDraft(s, 12)).toBeNull();
  });
  it('survives storage that is missing, broken or throws', () => {
    expect(loadDraft(undefined, 1)).toBeNull();
    const s = new Mem();
    s.setItem(draftKey(1), '{not json');
    expect(loadDraft(s, 1)).toBeNull();
    const throwing = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('full'); }, removeItem: () => { throw new Error('x'); } } as unknown as Storage;
    expect(loadDraft(throwing, 1)).toBeNull();
    expect(() => saveDraft(throwing, 1, d)).not.toThrow();
    expect(() => clearDraft(throwing, 1)).not.toThrow();
  });
  it('compares only what the author wrote', () => {
    expect(sameDraft(d, { ...d })).toBe(true);
    expect(sameDraft(d, { ...d, body: 'khác' })).toBe(false);
  });
});
