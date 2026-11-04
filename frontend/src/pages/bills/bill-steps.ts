import { billFormProblem, type CreateBillForm } from './schema';

/**
 * Tạo bill a step at a time, on every screen (Plan BD, 17/10/2026; before, Plan AX did it on a
 * phone only, in three steps): the kind, what was spent, who fronted it, who shares it, the
 * receipts, then the read-back that creates it. A reimbursement is paid back by the club fund,
 * so it skips "who shares it". A step done folds into one line with Sửa.
 */
export type BillStep = 1 | 2 | 3 | 4 | 5 | 6;

export const STEP_TITLE: Record<BillStep, string> = {
  1: 'Loại khoản',
  2: 'Khoản chi',
  3: 'Người ứng tiền',
  4: 'Chia cho ai',
  5: 'Hoá đơn',
  6: 'Xem lại và tạo',
};

/**
 * Where a visit opens (Plan BZ): the kind is already chosen, so it folds into one line with Sửa and the
 * first thing asked is what was spent. It is the one step with no `?step=` in the address.
 */
export const OPENING_STEP: BillStep = 2;

/** The step an address asks for. */
export const stepInAddress = (raw: string | null): number => Number(raw) || OPENING_STEP;

/** The `?step=` of a step; null for the one a visit opens on. Step 1 has to say so, or it could not be reached. */
export const addressOfStep = (step: BillStep): string | null => (step === OPENING_STEP ? null : String(step));

export function stepsFor(kind: CreateBillForm['kind']): BillStep[] {
  return kind === 'reimburse' ? [1, 2, 3, 5, 6] : [1, 2, 3, 4, 5, 6];
}

/** What stops leaving this step, checking only what it holds; null when the next one may open. */
export function stepProblem(step: BillStep, v: CreateBillForm): string | null {
  switch (step) {
    case 2:
      if (!(Number(v.totalAmount) > 0)) return 'Nhập số tiền';
      if (!v.description.trim()) return 'Nhập nội dung chi';
      if (!v.date) return 'Chọn ngày';
      return null;
    case 3:
      return v.paidByMemberId ? null : 'Chọn người ứng tiền';
    // Who shares it, and the read-back: everything the bill needs (the steps before are already ready).
    case 4:
    case 6:
      return billFormProblem(v);
    default:
      return null;
  }
}

/** The step the address asks for, brought back to the first one that is not yet ready. */
export function reachableStep(asked: number, v: CreateBillForm): BillStep {
  const steps = stepsFor(v.kind);
  let at: BillStep = 1;
  for (const s of steps) {
    if (s > asked) break;
    at = s;
    if (stepProblem(s, v)) break;
  }
  return at;
}

export function nextStep(step: BillStep, kind: CreateBillForm['kind']): BillStep | null {
  const steps = stepsFor(kind);
  return steps[steps.indexOf(step) + 1] ?? null;
}

export function prevStep(step: BillStep, kind: CreateBillForm['kind']): BillStep | null {
  const steps = stepsFor(kind);
  return steps[steps.indexOf(step) - 1] ?? null;
}
