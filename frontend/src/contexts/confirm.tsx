import { AlertTriangle } from 'lucide-react';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import * as ui from '../components/ui/styles';
import { useModal } from '../hooks/use-modal';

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
        <ConfirmDialog
          state={state}
          inputValue={inputValue}
          setInputValue={setInputValue}
          confirmDisabled={confirmDisabled}
          onCancel={() => close(cancelValue)}
          onConfirm={() => close(state.withInput ? inputValue.trim() : true)}
        />
      )}
    </ConfirmContext.Provider>
  );
}

/**
 * The dialog itself (APG alert dialog): focus starts on the field when there is one, on
 * Hủy when the action cannot be undone (one Enter must never delete), otherwise on the
 * confirm button; Esc or a click outside cancels; closing gives focus back.
 */
function ConfirmDialog({ state, inputValue, setInputValue, confirmDisabled, onCancel, onConfirm }: {
  state: DialogState;
  inputValue: string;
  setInputValue: (v: string) => void;
  confirmDisabled: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const ref = useModal<HTMLDivElement>(onCancel);
  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm" onClick={onCancel} />
      <div
        ref={ref}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-message"
        className="modal-in relative w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl focus:outline-none dark:bg-navy-800"
      >
        <div
          className={`mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full ${
            state.danger ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' : 'bg-brand-100 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300'
          }`}
          aria-hidden
        >
          <AlertTriangle size={24} />
        </div>
        <h2 id="confirm-title" className="text-center text-base font-bold text-slate-800 [overflow-wrap:anywhere] dark:text-slate-100">
          {state.title || 'Xác nhận'}
        </h2>
        <p id="confirm-message" className="mt-2 text-center text-sm text-slate-600 [overflow-wrap:anywhere] dark:text-slate-300">{state.message}</p>
        {state.withInput && (
          <div className="mt-4 text-left">
            {state.inputLabel && (
              <label htmlFor="confirm-input" className={ui.label}>
                {state.inputLabel}
              </label>
            )}
            <textarea
              id="confirm-input"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              rows={3}
              data-autofocus
              aria-label={state.inputLabel ? undefined : state.title || 'Nội dung'}
              placeholder={state.inputPlaceholder || ''}
              className={ui.field}
            />
          </div>
        )}
        <div className="mt-6 flex gap-3">
          <button type="button" onClick={onCancel} data-autofocus={state.danger && !state.withInput ? true : undefined} className={`${ui.button.secondary} flex-1`}>
            Hủy
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={confirmDisabled}
            data-autofocus={!state.danger && !state.withInput ? true : undefined}
            className={`${state.danger ? ui.button.danger : ui.button.primary} flex-1`}
          >
            {state.confirmText || 'Xác nhận'}
          </button>
        </div>
      </div>
    </div>
  );
}
