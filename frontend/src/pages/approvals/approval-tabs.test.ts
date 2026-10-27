import { describe, expect, it } from 'vitest';
import { isApprovalTab, legacyTabTarget } from './approval-tabs';

describe('the old tab addresses (links in mail and notifications sent before Plan BT)', () => {
  it('sends the three kinds of work waiting on the viewer to Chờ tôi', () => {
    for (const old of ['payments', 'bills', 'refunds']) expect(legacyTabTarget(old)).toEqual({ tab: 'todo' });
  });

  it('sends what waits on others to Đang thu, with the chip they used to be', () => {
    expect(legacyTabTarget('unsettled')).toEqual({ tab: 'track', who: 'mine' });
    expect(legacyTabTarget('others')).toEqual({ tab: 'track', who: 'others' });
  });

  it('sends "my khoản" to the list on Thu/Chi', () => {
    expect(legacyTabTarget('mine')).toEqual({ bills: true });
  });

  it('leaves the current tabs, an empty value and unknown words alone', () => {
    for (const v of ['todo', 'track', '', null, 'x', 'constructor', '__proto__', 'toString']) expect(legacyTabTarget(v)).toBeNull();
  });

  it('knows exactly the two current tabs', () => {
    expect(isApprovalTab('todo')).toBe(true);
    expect(isApprovalTab('track')).toBe(true);
    for (const v of ['payments', 'mine', '', null]) expect(isApprovalTab(v)).toBe(false);
  });
});
