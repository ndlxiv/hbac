import { describe, expect, it } from 'vitest';
import { addressOfStep, nextStep, OPENING_STEP, prevStep, reachableStep, stepInAddress, stepsFor, type BillStep } from './bill-steps';
import type { CreateBillForm } from './schema';

const empty = { kind: 'split', totalAmount: '', description: '', date: '', paidByMemberId: '' } as unknown as CreateBillForm;

describe('where Tạo khoản opens (Plan BZ)', () => {
  it('opens on what was spent, the kind being already chosen', () => {
    expect(OPENING_STEP).toBe(2);
    expect(reachableStep(stepInAddress(null), empty)).toBe(2);
  });

  it('keeps every step reachable from the address', () => {
    for (const kind of ['split', 'reimburse'] as const) {
      for (const s of stepsFor(kind)) expect(stepInAddress(addressOfStep(s))).toBe(s);
    }
  });

  it('can go back to the kind, or a fund reimbursement could not be chosen', () => {
    expect(addressOfStep(1)).toBe('1');
    expect(reachableStep(stepInAddress('1'), empty)).toBe(1);
    expect(prevStep(OPENING_STEP, 'split')).toBe(1);
    expect(nextStep(1 as BillStep, 'reimburse')).toBe(2);
  });

  it('leaves the opening step out of the address and treats nonsense as it', () => {
    expect(addressOfStep(OPENING_STEP)).toBeNull();
    expect(stepInAddress('nonsense')).toBe(OPENING_STEP);
    expect(stepInAddress('0')).toBe(OPENING_STEP);
  });
});
