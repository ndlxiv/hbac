import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sanitizeDraft, sanitizePostKey } from '../src/domain/post-drafts';
import { parseScheduleAt } from '../src/domain/posts';

const NOW = '2026-09-28 21:10:00';

describe('parseScheduleAt', () => {
  it('takes an hour in the future, Vietnam wall clock', () => {
    expect(parseScheduleAt('2026-09-29T08:00', NOW)).toEqual({ at: '2026-09-29 08:00:00' });
    expect(parseScheduleAt('2026-09-28 22:00:00', NOW)).toEqual({ at: '2026-09-28 22:00:00' });
  });
  it('refuses the past, minutes off the hour, nonsense and more than a year ahead', () => {
    expect(parseScheduleAt('2026-09-28T21:00', NOW)).toHaveProperty('problem');
    expect(parseScheduleAt('2026-09-29T08:30', NOW)).toHaveProperty('problem');
    expect(parseScheduleAt('2026-09-29T25:00', NOW)).toHaveProperty('problem');
    expect(parseScheduleAt('ngày mai', NOW)).toHaveProperty('problem');
    expect(parseScheduleAt('2027-10-01T08:00', NOW)).toHaveProperty('problem');
  });
});

describe('server drafts', () => {
  it('keys are a post id or new', () => {
    expect(sanitizePostKey('new')).toBe('new');
    expect(sanitizePostKey('12')).toBe('12');
    for (const bad of ['0', '-1', 'abc', '12;DROP', '', null]) expect(() => sanitizePostKey(bad)).toThrow();
  });
  it('keeps an unfinished draft, caps it and fixes an unknown category', () => {
    const d = sanitizeDraft({ title: 'x'.repeat(500), body: 'nội dung', category: 'la', extra: 'bỏ' });
    expect(d.title.length).toBe(300);
    expect(d.category).toBe('tin-tuc');
    expect(d).not.toHaveProperty('extra');
    expect(sanitizeDraft(null).body).toBe('');
  });
  it('every statement on post_drafts is scoped to the author', () => {
    const src = readFileSync(new URL('../src/domain/post-drafts.ts', import.meta.url), 'utf8');
    const sql = [...src.matchAll(/prepare\(\s*[`'"]([\s\S]*?)[`'"]\s*,?\s*\)/g)].map((m) => m[1]!).filter((q) => /post_drafts/.test(q));
    expect(sql.length).toBeGreaterThanOrEqual(3);
    for (const q of sql) expect(q, q).toMatch(/member_id/);
  });
  it('no public file reads drafts or the schedule', () => {
    for (const f of ['../src/seo.ts', '../src/sitemap.ts', '../src/media-serve.ts']) {
      expect(readFileSync(new URL(f, import.meta.url), 'utf8')).not.toMatch(/post_drafts|scheduled_at/);
    }
    const posts = readFileSync(new URL('../src/domain/posts.ts', import.meta.url), 'utf8');
    const publicPart = posts.slice(0, posts.indexOf('// --- Admin'));
    expect(publicPart).not.toMatch(/post_drafts|scheduled_at/);
  });
});
