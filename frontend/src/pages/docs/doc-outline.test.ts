import type { DocSummary } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { countByCategory, filterDocs, headingId, outline } from './doc-outline';

describe('table of contents', () => {
  it('lists ## and ### headings with ASCII anchors, skipping code blocks', () => {
    const md = ['# Tiêu đề', '## Bước 1: Gửi **form**', 'text', '```', '## không phải tiêu đề', '```', '### Lưu ý', '#### quá sâu'].join('\n');
    expect(outline(md)).toEqual([
      { level: 2, text: 'Bước 1: Gửi form', id: 'buoc-1-gui-form' },
      { level: 3, text: 'Lưu ý', id: 'luu-y' },
    ]);
  });

  it('numbers repeated headings the way the renderer meets them', () => {
    expect(outline('## Ghi chú\n## Ghi chú\n## Ghi chú').map((i) => i.id)).toEqual(['ghi-chu', 'ghi-chu-2', 'ghi-chu-3']);
    expect(headingId('!!!')).toBe('muc');
  });
});

describe('category tabs', () => {
  const doc = (id: number, category: DocSummary['category']): DocSummary => ({
    id, slug: `d${id}`, title: `D${id}`, category, summary: '', pinned: false, restricted: false, updatedAt: '', updatedByName: '',
  });
  const docs = [doc(1, 'process'), doc(2, 'form'), doc(3, 'process')];

  it('filters and counts', () => {
    expect(filterDocs(docs, 'process').map((d) => d.id)).toEqual([1, 3]);
    expect(filterDocs(docs, 'all')).toHaveLength(3);
    expect(countByCategory(docs)).toEqual({ all: 3, process: 2, form: 1, guide: 0, rule: 0, other: 0 });
  });
});
