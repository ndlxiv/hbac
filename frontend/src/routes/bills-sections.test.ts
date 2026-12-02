import { describe, expect, it } from 'vitest';
import { approvalsQueryFor, billsSection, legacyApprovalsParams } from './bills-sections';

describe('finance destinations', () => {
  it.each(['', 'todo', 'payments', 'bills', 'refunds', 'unknown'])('opens pending work for old tab %j', (tab) => {
    const next = legacyApprovalsParams(new URLSearchParams({ tab, bill: '15', q: 'sân' }));
    expect(Object.fromEntries(next)).toEqual({ section: 'work', bill: '15', q: 'sân' });
  });

  it.each([
    ['unsettled', { stage: 'unpaid' }],
    ['track', { stage: 'unpaid' }],
    ['others', { scope: 'club' }],
    ['mine', {}],
  ])('moves old bill filters to the bill list: %s', (tab, filter) => {
    const next = legacyApprovalsParams(new URLSearchParams({ tab, bill: '15' }));
    expect(Object.fromEntries(next)).toEqual({ ...filter, bill: '15' });
  });

  it('keeps history search and uses the same approval query as prefetch', () => {
    const next = legacyApprovalsParams(new URLSearchParams('tab=done&chip=approved&q=Khoa'));
    expect(billsSection(next)).toBe('work');
    expect(approvalsQueryFor(next)).toMatchObject({ view: 'done', chip: 'approved', search: 'Khoa' });
    expect(billsSection(new URLSearchParams('payment=1&view=history'))).toBe('payments');
  });
});
