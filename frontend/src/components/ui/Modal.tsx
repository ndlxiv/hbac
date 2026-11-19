import { useEffect, useRef, type ReactNode } from 'react';

/**
 * A modal dialog on the browser's own `<dialog>` (Plan CC, modern-web-guidance "dialog"): `showModal()`
 * makes the page behind inert, keeps focus inside, closes on Esc and the back gesture, and gives focus
 * back to what opened it. So there is no focus trap, no `role="dialog"`, no Esc handler here; `useModal`
 * rebuilt all of that by hand and stays only until its last dialog moves over.
 *
 * Rendered while `open`; `onClose` hears every way it closes (Esc, the backdrop, a button calling it).
 * `[data-autofocus]` inside takes the focus when it opens, as with `useModal`: the safe action of a
 * destructive question, the first field of a form.
 */
export function Modal({
  open,
  onClose,
  children,
  labelledBy,
  describedBy,
  label,
  role,
  closedBy = 'any',
  className = 'max-w-md',
  testId,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  labelledBy?: string;
  describedBy?: string;
  label?: string;
  /** A question that interrupts (APG alert dialog): the native dialog keeps the role it is given. */
  role?: 'alertdialog';
  /** `any`: Esc and a click outside; `closerequest`: Esc only; `none`: only the page closes it (a form with unsaved work). */
  closedBy?: 'any' | 'closerequest' | 'none';
  /** Its width (and anything else), as a class. */
  className?: string;
  testId?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      d.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    } else if (!open && d.open) {
      d.close();
    }
    const onClosed = () => close.current();
    // closedby="none" is not known everywhere yet: Esc must not close a dialog that asked not to be.
    const onCancel = (e: Event) => {
      if (closedBy === 'none') e.preventDefault();
    };
    d.addEventListener('close', onClosed);
    d.addEventListener('cancel', onCancel);
    return () => {
      d.removeEventListener('close', onClosed);
      d.removeEventListener('cancel', onCancel);
      // Taken out of the page while open (its owner stopped rendering it): closing first returns the focus.
      if (d.open) d.close();
    };
  }, [open, closedBy]);

  return (
    <dialog
      ref={ref}
      {...({ closedby: closedBy } as object)}
      role={role}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-label={label}
      data-testid={testId}
      // Where closedby is not supported yet, a click on the backdrop lands on the dialog itself.
      onClick={(e) => {
        if (closedBy === 'any' && e.target === e.currentTarget) e.currentTarget.close();
      }}
      className={`modal-in m-auto w-[calc(100%-2rem)] max-h-[calc(100dvh-2rem)] rounded-3xl border-0 bg-white p-0 text-slate-700 shadow-2xl backdrop:bg-slate-900/50 dark:bg-navy-800 dark:text-slate-200 ${className}`}
    >
      {children}
    </dialog>
  );
}
