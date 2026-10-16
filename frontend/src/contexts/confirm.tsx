import { AlertTriangle } from 'lucide-react';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

export interface ConfirmOptions {
  title?: string;
  danger?: boolean;
  confirmText?: string;
  /** Turns the dialog into a prompt; resolves with the trimmed text. */
  withInput?: boolean;
  inputLabel?: string;
  inputPlaceholder?: string;
  inputRequired?: boolean;
}

/**
 * Resolves to `true`/`false` for a plain confirm, or to the entered string /
 * `null` when `withInput` is set. The null-vs-false split lets a caller tell
 * "cancelled" apart from "submitted empty".
 */
export type ConfirmFn = (message: string, opts?: ConfirmOptions) => Promise<boolean | string | null>;

interface DialogState extends ConfirmOptions {
  message: string;
  resolve: (value: boolean | string | null) => void;
}

const ConfirmContext = createContext<ConfirmFn>(() => Promise.resolve(false));

/** Promise-based replacement for window.confirm — see .claude/rules/ui-conventions.md. */
export const useConfirm = (): ConfirmFn => useContext(ConfirmContext);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DialogState | null>(null);
  const [inputValue, setInputValue] = useState('');

  const confirm = useCallback<ConfirmFn>(
    (message, opts = {}) =>
      new Promise((resolve) => {
        setInputValue('');
        setState({ ...opts, message, resolve });
      }),
    [],
  );

  const cancelValue = state?.withInput ? null : false;
  const close = (value: boolean | string | null) => {
    state?.resolve(value);
    setState(null);
  };
  const confirmDisabled = Boolean(state?.withInput && state?.inputRequired && !inputValue.trim());

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {/* Above every modal (z-110) and the media library (z-120): a confirm is
          usually asked FROM a modal, and must not open underneath it. */}
      {state && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4">
          <div
            className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm"
            onClick={() => close(cancelValue)}
          />
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            aria-describedby="confirm-message"
            className="modal-in relative w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl dark:bg-navy-800"
          >
            <div
              className={`mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full ${
                state.danger
                  ? 'bg-rose-100 text-rose-600 dark:text-rose-400 dark:bg-rose-500/15'
                  : 'bg-brand-100 text-brand-700 dark:bg-brand-500/15'
              }`}
            >
              <AlertTriangle size={24} />
            </div>
            <h3 id="confirm-title" className="text-center [overflow-wrap:anywhere] text-base font-bold text-slate-800 dark:text-slate-100">
              {state.title || 'Xác nhận'}
            </h3>
            <p id="confirm-message" className="mt-2 text-center [overflow-wrap:anywhere] text-sm text-slate-500 dark:text-slate-400">{state.message}</p>
            {state.withInput && (
              <div className="mt-4 text-left">
                {state.inputLabel && (
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {state.inputLabel}
                  </label>
                )}
                <textarea
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  rows={3}
                  autoFocus
                  placeholder={state.inputPlaceholder || ''}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 transition-colors focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600 dark:focus:border-brand-400 dark:focus:ring-brand-400 dark:border-navy-600 dark:bg-navy-900 dark:text-slate-100"
                />
              </div>
            )}
            <div className="mt-6 flex gap-3">
              <button
                onClick={() => close(cancelValue)}
                className="flex-1 rounded-xl bg-slate-100 py-3 text-sm font-bold text-slate-600 transition-colors hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-200 dark:hover:bg-navy-600"
              >
                Hủy
              </button>
              <button
                onClick={() => close(state.withInput ? inputValue.trim() : true)}
                disabled={confirmDisabled}
                autoFocus={!state.withInput}
                className={`flex-1 rounded-xl py-3 text-sm font-bold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  state.danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-brand-700 hover:bg-brand-800'
                }`}
              >
                {state.confirmText || 'Xác nhận'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}
