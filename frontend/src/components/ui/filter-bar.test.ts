import { describe, expect, it } from 'vitest';
import { chipRemoveLabel, shownViewTabs, type ViewTab } from './FilterBar';

describe('shownViewTabs', () => {
  const items: Array<ViewTab<'all' | 'active' | 'done' | 'closed'>> = [
    { key: 'all', label: 'Tất cả', count: 10 },
    { key: 'active', label: 'Đang xử lý', count: 4 },
    { key: 'done', label: 'Đã xong', count: 6 },
    { key: 'closed', label: 'Đã đóng', count: 0 },
  ];

  it('keeps every tab when hideEmpty is off', () => {
    expect(shownViewTabs(items, 'all', false).map((i) => i.key)).toEqual(['all', 'active', 'done', 'closed']);
  });

  it('drops zero-count tabs when hideEmpty is on, except the first and the active one', () => {
    expect(shownViewTabs(items, 'all', true).map((i) => i.key)).toEqual(['all', 'active', 'done']);
    expect(shownViewTabs(items, 'closed', true).map((i) => i.key)).toEqual(['all', 'active', 'done', 'closed']);
  });

  it('keeps the first tab even when its count is 0', () => {
    const empty = items.map((it) => ({ ...it, count: 0 }));
    expect(shownViewTabs(empty, 'all', true).map((i) => i.key)).toEqual(['all']);
  });
});

describe('chipRemoveLabel', () => {
  it('formats labelled and standalone chips cleanly', () => {
    expect(chipRemoveLabel({ label: 'Ban', value: 'Truyền thông' })).toBe('Bỏ lọc Ban: Truyền thông');
    expect(chipRemoveLabel({ value: 'Ưu tiên cao' })).toBe('Bỏ lọc Ưu tiên cao');
  });
});
