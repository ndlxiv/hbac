import { describe, expect, it } from 'vitest';
import { isApprovalTab, legacyTabTarget } from './approval-tabs';

describe('the old tab addresses (links in mail and notifications sent before Plan BV)', () => {
  it('sends the three kinds of work waiting on the viewer to Cần xử lý', () => {
    for (const old of ['payments', 'bills', 'refunds']) expect(legacyTabTarget(old)).toEqual({ tab: 'todo' });
  });

  it('sends what waits on others to Thu/Chi, with the filter it was about', () => {
    expect(legacyTabTarget('unsettled')).toEqual({ bills: true, query: { stage: 'unpaid' } });
    expect(legacyTabTarget('track')).toEqual({ bills: true, query: { stage: 'unpaid' } });
    expect(legacyTabTarget('others')).toEqual({ bills: true, query: { scope: 'club' } });
  });

  it('sends "my khoản" to the list on Thu/Chi', () => {
    expect(legacyTabTarget('mine')).toEqual({ bills: true });
  });

  it('leaves the current tabs, an empty value and unknown words alone', () => {
    for (const v of ['todo', 'done', '', null, 'x', 'constructor', '__proto__', 'toString']) expect(legacyTabTarget(v)).toBeNull();
  });

  it('knows exactly the two current tabs', () => {
    expect(isApprovalTab('todo')).toBe(true);
    expect(isApprovalTab('done')).toBe(true);
    for (const v of ['payments', 'track', 'mine', '', null]) expect(isApprovalTab(v)).toBe(false);
  });
});
