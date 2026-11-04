import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useModal } from '../../hooks/use-modal';
import * as ui from './styles';

/**
 * A short choice on a phone, rising from the foot of the screen over what it concerns (Plan BY, after
 * NN/g's bottom sheet guidelines): its title says what is being chosen, a visible Đóng, the scrim and
 * Esc close it, and so does the phone's Back, for which it stands on a history entry of its own. For a
 * few actions or options only: anything long is a screen. Sheets never stack, and what a choice does
 * runs after the sheet has gone (`afterSheetClosed`), so a confirmation never lies on top of one.
 */
export function BottomSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useModal<HTMLDivElement>(onClose);
  const onBack = useRef(onClose);
  onBack.current = onClose;

  useEffect(() => {
    // The same state again: the router sees the same place, and Back only takes this entry away.
    window.history.pushState(window.history.state, '');
    let standing = true;
    const pop = () => {
      standing = false;
      onBack.current();
    };
    window.addEventListener('popstate', pop);
    return () => {
      window.removeEventListener('popstate', pop);
      if (standing) window.history.back();
    };
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-[125] flex items-end">
      <div className="overlay-in absolute inset-0 bg-slate-900/45 dark:bg-navy-950/70" onClick={onClose} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-testid="bottom-sheet"
        className="sheet-in relative flex max-h-[80dvh] w-full flex-col rounded-t-3xl bg-white pb-safe shadow-2xl dark:bg-navy-800"
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 py-2 pl-5 pr-2 dark:border-navy-700">
          <h2 className="min-w-0 truncate text-[15px] font-bold text-slate-900 dark:text-white">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Đóng" className={`${ui.iconButton} shrink-0`}>
            <X size={20} aria-hidden />
          </button>
        </div>
        <div className="overflow-y-auto p-2">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Runs `fn` once the sheet just closed has left the history: a navigation or an address change made
 * sooner would land on the sheet's own entry and be undone by the step back.
 */
export function afterSheetClosed(fn: () => void) {
  let done = false;
  const run = () => {
    if (done) return;
    done = true;
    window.removeEventListener('popstate', run);
    fn();
  };
  window.addEventListener('popstate', run);
  window.setTimeout(run, 400);
}

/** One row of a sheet: tall enough for a thumb, red when it destroys something. */
export const sheetRow = (danger = false) =>
  `flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 disabled:opacity-50 dark:focus-visible:ring-brand-400 ${
    danger
      ? 'text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10'
      : 'text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-navy-700'
  }`;
