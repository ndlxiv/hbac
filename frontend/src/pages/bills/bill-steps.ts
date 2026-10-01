import { billFormProblem, type CreateBillForm } from './schema';

/**
 * The bill form a step at a time on a phone (Plan AX): what was spent, who
 * shares it, then a read-back. A reimbursement has no one to share it, so it
 * skips the middle step.
 */
export type BillStep = 1 | 2 | 3;

export function stepsFor(kind: CreateBillForm['kind']): BillStep[] {
  return kind === 'reimburse' ? [1, 3] : [1, 2, 3];
}

/** What stops leaving this step, in the order of the page; null when the next one may open. */
export function stepProblem(step: BillStep, v: CreateBillForm): string | null {
  // Step 1 holds what every bill needs: the rules a reimbursement stops at.
  if (step === 1) return billFormProblem({ ...v, kind: 'reimburse' });
  return billFormProblem(v);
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
