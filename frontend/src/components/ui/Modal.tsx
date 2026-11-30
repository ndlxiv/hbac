import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';

/**
 * A modal dialog on the browser's own `<dialog>` (Plan CC, modern-web-guidance "dialog"): `showModal()`
 * makes the page behind inert, keeps focus inside, closes on Esc and the back gesture, and gives focus
 * back to what opened it. So there is no focus trap, no `role="dialog"`, no Esc handler here. Every dialog is one
 * (Plan CY 2, 29/11/2026, held by `one-dialog.test.ts`); `useModal` stays only for popovers anchored to a button.
 *
 * Rendered while `open`; `onClose` hears every request to close (Esc, the backdrop), and the owner closes it by
 * rendering it closed or not at all.
 * `[data-autofocus]` inside takes the focus when it opens: the safe action of a
 * destructive question, the first field of a form.
 */
/**
 * A dialog's size follows what it shows (Plan CW, 28/11/2026), and dialogs that show the same kind of thing share one:
 * `confirm` a question and its buttons; `short` a form of one to four fields; `list` a list to read or pick from;
 * `form` a long form one types in; `work` two columns and tabs; `screen` a device preview; `sheet` a phone's short
 * choice rising from the foot (BottomSheet). Only `form`, `work` and
 * `screen` take a phone's whole screen; the others are as tall as their content.
 */
export type ModalSize = 'confirm' | 'short' | 'list' | 'form' | 'work' | 'screen' | 'sheet';

const BASE =
  'modal-in m-auto border-0 bg-white p-0 text-slate-700 shadow-2xl backdrop:bg-slate-900/50 dark:bg-navy-800 dark:text-slate-200';

/**
 * Classes per size. `form` and `work` are flex columns (`open:flex`, so a closed dialog stays hidden): the
 * caller's children are a title bar (`shrink-0`), a body (`min-h-0 flex-1 overflow-y-auto`) and an actions bar
 * (`shrink-0 pb-safe`), so the bars stay put while the body scrolls. On a phone both fill the screen.
 */
export const MODAL_SIZE_CLASS: Record<ModalSize, string> = {
  confirm: 'w-[calc(100%-2rem)] max-h-[calc(100dvh-2rem)] rounded-3xl max-w-md',
  // A form of two or three fields: a sheet from the foot on a phone, as tall as it needs; 28rem from sm.
  short: 'modal-sheet max-h-[90dvh] w-full max-w-none overflow-hidden rounded-t-3xl rounded-b-none open:flex open:flex-col sm:w-[calc(100%-2rem)] sm:max-w-md sm:rounded-3xl',
  // A list to read or pick from (Plan CW): 32rem, its list scrolling inside; a sheet on a phone, never the whole screen.
  list: 'modal-sheet max-h-[90dvh] w-full max-w-none overflow-hidden rounded-t-3xl rounded-b-none open:flex open:flex-col sm:w-[calc(100%-2rem)] sm:max-h-[80dvh] sm:max-w-lg sm:rounded-3xl',
  form: 'h-app max-h-none w-full max-w-none overflow-hidden rounded-none open:flex open:flex-col sm:h-auto sm:max-h-[calc(100dvh-4rem)] sm:w-[calc(100%-2rem)] sm:max-w-[40rem] sm:rounded-3xl',
  // The whole window (Plan CT): a preview in a device's real shape, as large as the screen allows.
  screen: 'h-dvh max-h-none w-screen max-w-none overflow-hidden rounded-none',
  // A phone's short choice rising from the foot (BottomSheet, Plan BY; a native dialog since Plan CY 2).
  sheet: 'dialog-foot sheet-in max-h-[80dvh] w-full max-w-none overflow-hidden rounded-t-3xl rounded-b-none pb-safe backdrop:bg-slate-900/45 open:flex open:flex-col dark:backdrop:bg-navy-950/70',
  work: 'h-app max-h-none w-full max-w-none overflow-hidden rounded-none open:flex open:flex-col sm:h-auto sm:max-h-[calc(100dvh-2rem)] sm:w-[calc(100%-2rem)] sm:rounded-3xl lg:h-[min(46rem,calc(100dvh-4rem))] lg:max-w-[80rem]',
};

export function modalClass(size: ModalSize | undefined, className: string | undefined): string {
  // A sheet rises rather than grows, and its scrim is lighter (Plan BY).
  if (size === 'sheet') return `${BASE.replace('modal-in ', '').replace('backdrop:bg-slate-900/50 ', '')} ${MODAL_SIZE_CLASS.sheet} ${className ?? ''}`;
  if (!size) return `${BASE} w-[calc(100%-2rem)] max-h-[calc(100dvh-2rem)] rounded-3xl ${className ?? 'max-w-md'}`;
  return `${BASE} ${MODAL_SIZE_CLASS[size]} ${className ?? ''}`;
}

/**
 * How the person last acted: with a pointer (mouse, finger, pen) or the keyboard. Read when a dialog opens, so that
 * closing it can give the focus back without the focus ring to someone who opened it with a pointer (Plan DK 8: Safari
 * drew the ring on the row clicked, as if it were stuck). Someone on the keyboard keeps the ring, to see where they are.
 */
let pointerLast = false;
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', () => (pointerLast = true), { capture: true, passive: true });
  document.addEventListener('keydown', () => (pointerLast = false), { capture: true, passive: true });
}

/** After a dialog closed: the browser gave the focus back to `opener`; for a pointer, the same focus without the ring. */
function quietReturn(opener: HTMLElement | null, byPointer: boolean): void {
  if (!opener || !byPointer) return;
  window.setTimeout(() => {
    if (document.activeElement !== opener || !opener.isConnected) return;
    // Focusing the element already focused changes nothing in some browsers: let go of it, then take it back quietly.
    opener.blur();
    opener.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
  }, 0);
}

/** The browser closes a dialog clicked outside by itself (`closedby`). */
const LIGHT_DISMISS = typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype;

export function Modal({
  open,
  onClose,
  children,
  labelledBy,
  describedBy,
  label,
  role,
  closedBy = 'any',
  size,
  className,
  testId,
  dialogRef,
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
  /** `confirm` (small, centred), `short` (two or three fields: a sheet on a phone, 28rem from sm), `form` (a phone's whole screen; 40rem from sm), `work` (a phone's whole screen; fixed height, up to 80rem from lg). Without it: the old look. */
  size?: ModalSize;
  /** Its width (and anything else), as a class. */
  className?: string;
  testId?: string;
  /** The `<dialog>` itself, for what needs to know it (a list choosing rows inside it, `useSelection`). */
  dialogRef?: RefObject<HTMLDialogElement>;
}) {
  const own = useRef<HTMLDialogElement>(null);
  const ref = dialogRef ?? own;
  const close = useRef(onClose);
  close.current = onClose;
  const openNow = useRef(open);
  openNow.current = open;
  const leaving = useRef(false);
  // What had the focus when it opened, and whether a pointer opened it (quietReturn).
  const opener = useRef<{ el: HTMLElement | null; byPointer: boolean }>({ el: null, byPointer: false });

  // Taken out of the page while open (its owner stopped rendering it): closed before it leaves the page, so the
  // browser gives the focus back to what opened it (a dialog removed while open gives it to nobody).
  useLayoutEffect(() => {
    const d = ref.current;
    return () => {
      leaving.current = true;
      if (d?.open) {
        d.close();
        quietReturn(opener.current.el, opener.current.byPointer);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the dialog element is the same for the component's life
  }, []);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      opener.current = { el: document.activeElement instanceof HTMLElement ? document.activeElement : null, byPointer: pointerLast };
      d.showModal();
      d.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    } else if (!open && d.open) {
      d.close();
    }
    // Esc and a click outside only ask (Plan CY 2): the owner closes it by no longer rendering it open, so one
    // that asks first (unsaved changes, Cài đặt) and is told to stay keeps its dialog. A browser may refuse to
    // cancel a close it did not see a person start; then the dialog shows again for as long as it is open.
    let asked = false;
    const onCancel = (e: Event) => {
      e.preventDefault();
      if (closedBy === 'none') return;
      asked = true;
      window.setTimeout(() => (asked = false), 0);
      close.current();
    };
    const onClosed = () => {
      if (leaving.current) return;
      if (!openNow.current) quietReturn(opener.current.el, opener.current.byPointer);
      if (!openNow.current) return close.current();
      if (!asked) close.current();
      window.setTimeout(() => {
        if (openNow.current && d.isConnected && !d.open) d.showModal();
      }, 0);
    };
    d.addEventListener('close', onClosed);
    d.addEventListener('cancel', onCancel);
    return () => {
      d.removeEventListener('close', onClosed);
      d.removeEventListener('cancel', onCancel);
    };
  }, [open, closedBy, ref]);

  return (
    <dialog
      ref={ref}
      {...({ closedby: closedBy } as object)}
      role={role}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-label={label}
      data-testid={testId}
      // Where closedby is not supported yet, a click on the backdrop lands on the dialog itself. Where it is, the
      // browser asks through the cancel event above, and this must not ask a second time.
      onClick={(e) => {
        if (closedBy === 'any' && e.target === e.currentTarget && !LIGHT_DISMISS) close.current();
      }}
      className={modalClass(size, className)}
    >
      {children}
    </dialog>
  );
}
