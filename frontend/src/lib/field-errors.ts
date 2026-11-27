import { fieldOf, friendlyError } from '@hbac/contract';

/** What a form shows for a caught error: the input it names (or none) and the sentence (Plan CN 3). */
export interface FormProblem {
  field: string | null;
  message: string;
}

export function problemOf(e: unknown): FormProblem {
  return { field: fieldOf(e), message: friendlyError(e) };
}

/** A DOM id for an input of a form: `<prefix>-<field>`. */
export const fieldId = (prefix: string, field: string) => `${prefix}-${field}`;
export const errorId = (prefix: string, field: string) => `${prefix}-${field}-error`;

/**
 * Where a problem is written: under its field when that input is on screen, else at the top of
 * the form (an input on another step, or a field the form does not know, must never be lost).
 */
export function placeProblem(problem: FormProblem, fieldIsShown: (field: string) => boolean) {
  const field = problem.field !== null && fieldIsShown(problem.field) ? problem.field : null;
  return { field, message: problem.message };
}
