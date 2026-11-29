import { describe, expect, it } from 'vitest';
import { shownPills } from './FilterPills';

describe('shownPills (Plan DE C)', () => {
  const items = [
    { key: 'all', label: 'Tất cả', count: 1 },
    { key: 'pending', label: 'Chờ duyệt', count: 0 },
    { key: 'open', label: 'Đang xử lý', count: 1 },
    { key: 'done', label: 'Đã xong', count: 0 },
    // Still loading: no count yet, so it stays.
    { key: 'cancelled', label: 'Đã huỷ' },
  ];
  const keys = (value: string, hide: boolean) => shownPills(items, value, hide).map((p) => p.key);
  it('leaves every pill without hideEmpty', () => expect(keys('all', false)).toEqual(['all', 'pending', 'open', 'done', 'cancelled']));
  it('leaves out the empty ones, never the first nor the chosen', () => {
    expect(keys('all', true)).toEqual(['all', 'open', 'cancelled']);
    expect(keys('done', true)).toEqual(['all', 'open', 'done', 'cancelled']);
  });
});
