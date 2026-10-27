import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { draftHasContent, sanitizeBillDraft } from '../src/domain/bill-drafts';

describe('sanitizeBillDraft', () => {
  it('keeps a draft with only the people picked, in the order they were ticked', () => {
    const d = sanitizeBillDraft({ selected: ['9', '3', '9', '5'], step: 4 });
    expect(d.selected).toEqual(['9', '3', '5']);
    expect(d.step).toBe(4);
    expect(d.amount).toBe(0);
    expect(draftHasContent(d)).toBe(true);
  });
  it('keeps custom amounts even without a total, and the mode and tag', () => {
    const d = sanitizeBillDraft({ mode: 2, custom: { '4': 50000, '7': 20000 }, tag: 'event:12' });
    expect(d.mode).toBe(2);
    expect(d.custom).toEqual({ '4': 50000, '7': 20000 });
    expect(d.tag).toBe('event:12');
  });
  it('turns wrong shapes into empty values and never throws', () => {
    const d = sanitizeBillDraft({
      kind: 'x', desc: 5, amount: -3, date: 'hôm qua', payer: 'abc', selected: ['1', 'x;DROP', 7], mode: 9,
      custom: { '1': 1.5, bad: 3 }, tag: 'event:1;2', sendEmail: 'no', step: 99, extra: 'bỏ',
    });
    expect(d).toEqual({
      kind: 'split', desc: '5', amount: 0, date: '', payer: '', selected: ['1'], mode: 1,
      custom: { '1': 0 }, tag: '', sendEmail: true, step: 1,
    });
    expect(sanitizeBillDraft(null).kind).toBe('split');
    expect(sanitizeBillDraft('chuỗi').selected).toEqual([]);
  });
  it('caps the description and the number of people', () => {
    const d = sanitizeBillDraft({ desc: 'x'.repeat(900), selected: Array.from({ length: 400 }, (_, i) => String(i + 1)) });
    expect(d.desc.length).toBe(500);
    expect(d.selected.length).toBe(300);
  });
  it('an emptied draft has no content: no amount, no description, nobody', () => {
    expect(draftHasContent(sanitizeBillDraft({ desc: '  ', step: 3, tag: 'project:2' }))).toBe(false);
    expect(draftHasContent(sanitizeBillDraft({ amount: 1000 }))).toBe(true);
  });
});

describe('bill drafts stay private', () => {
  it('every statement on bill_drafts is scoped to the member', () => {
    const src = readFileSync(new URL('../src/domain/bill-drafts.ts', import.meta.url), 'utf8');
    const sql = [...src.matchAll(/prepare\(\s*[`'"]([\s\S]*?)[`'"]\s*,?\s*\)/g)].map((m) => m[1]!).filter((q) => /bill_drafts/.test(q));
    expect(sql.length).toBeGreaterThanOrEqual(3);
    for (const q of sql) expect(q, q).toMatch(/member_id/);
  });
  it('no public file reads them', () => {
    for (const f of ['../src/domain/posts.ts', '../src/domain/site-content.ts', '../src/seo.ts', '../src/sitemap.ts', '../src/media-serve.ts']) {
      expect(readFileSync(new URL(f, import.meta.url), 'utf8')).not.toMatch(/bill_drafts/);
    }
  });
});
