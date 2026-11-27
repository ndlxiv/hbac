import { useCallback, useEffect, useId, useState } from 'react';
import { errorId, fieldId, placeProblem, problemOf } from '../lib/field-errors';

/**
 * Errors that point at the wrong input (Plan CN 3). `fail(e)` takes a caught error: one naming a
 * field outlines it, writes the sentence under it, scrolls there and focuses it; one naming none
 * shows at the top of the form. Both stay until `clear()` (call it at the next submit) or until the
 * field is edited (`touch(field)`).
 *
 *   const fe = useFieldErrors();
 *   <FormError id={fe.formErrorId} message={fe.formError} />
 *   <input {...fe.props('amount')} />  <FieldError {...fe.slot('amount')} />
 */
export function useFieldErrors() {
  const prefix = useId().replace(/:/g, '');
  const [state, setState] = useState<{ field: string | null; message: string; n: number } | null>(null);

  const fail = useCallback((e: unknown) => {
    const shown = (f: string) => document.getElementById(fieldId(prefix, f)) !== null;
    setState((old) => ({ ...placeProblem(problemOf(e), shown), n: (old?.n ?? 0) + 1 }));
  }, [prefix]);

  const clear = useCallback(() => setState(null), []);
  const touch = useCallback((field: string) => setState((s) => (s?.field === field ? null : s)), []);

  // Only a new problem moves the page, never a re-render.
  const n = state?.n;
  const field = state?.field ?? null;
  useEffect(() => {
    if (n === undefined) return;
    const target = document.getElementById(field !== null ? fieldId(prefix, field) : `${prefix}-form-error`);
    if (!target) return;
    target.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    target.focus({ preventScroll: true });
  }, [n, field, prefix]);

  return {
    fail,
    clear,
    touch,
    /** The sentence for an error naming no (shown) field. */
    formError: state && state.field === null ? state.message : null,
    formErrorId: `${prefix}-form-error`,
    /** Spread on the input, select or textarea. */
    props: (f: string) => {
      const wrong = state?.field === f;
      return {
        id: fieldId(prefix, f),
        'aria-invalid': wrong || undefined,
        'aria-describedby': wrong ? errorId(prefix, f) : undefined,
      };
    },
    /** Spread on `FieldError`, right under the input. */
    slot: (f: string) => ({ id: errorId(prefix, f), message: state?.field === f ? state.message : null }),
  };
}
