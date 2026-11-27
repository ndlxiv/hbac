import { useCallback, useEffect, useId, useRef, useState } from 'react';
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
export function useFieldErrors(options: { prefix?: string; ids?: Record<string, string> } = {}) {
  const auto = useId().replace(/:/g, '');
  const prefix = options.prefix ?? auto;
  // Held in a ref: a map written inline in the component must not re-run the effect below.
  const ids = useRef(options.ids);
  ids.current = options.ids;
  const domId = useCallback((f: string) => ids.current?.[f] ?? fieldId(prefix, f), [prefix]);
  const [state, setState] = useState<{ field: string | null; message: string; n: number } | null>(null);

  // Whether the input is on screen is looked up after the render (see the effect): a form that
  // changes step first can name a field that appears only a moment later.
  const fail = useCallback((e: unknown) => {
    const { field, message } = placeProblem(problemOf(e), () => true);
    setState((old) => ({ field, message, n: (old?.n ?? 0) + 1 }));
  }, []);

  const clear = useCallback(() => setState(null), []);
  const touch = useCallback((field: string) => setState((s) => (s?.field === field ? null : s)), []);

  // Only a new problem moves the page, never a re-render.
  const n = state?.n;
  const field = state?.field ?? null;
  useEffect(() => {
    if (n === undefined) return;
    const input = field !== null ? document.getElementById(domId(field)) : null;
    if (field !== null && !input) {
      // Not on screen: the sentence goes to the top of the form instead of being lost.
      setState((s) => (s && s.field === field ? { ...s, field: null } : s));
      return;
    }
    const target = input ?? document.getElementById(`${prefix}-form-error`);
    if (!target) return;
    target.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    target.focus({ preventScroll: true });
  }, [n, field, prefix, domId]);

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
        id: domId(f),
        'aria-invalid': wrong || undefined,
        'aria-describedby': wrong ? errorId(prefix, f) : undefined,
      };
    },
    /** Spread on `FieldError`, right under the input. */
    slot: (f: string) => ({ id: errorId(prefix, f), message: state?.field === f ? state.message : null }),
  };
}
