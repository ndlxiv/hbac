import type { LucideIcon } from 'lucide-react';
import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useModal } from '../../hooks/use-modal';
import { MoreMenu } from './MoreMenu';
import { SelectBox } from './SelectBox';
import * as ui from './styles';

export interface BarAction {
  key: string;
  label: string;
  icon?: LucideIcon;
  onClick: () => void;
  /** Takes something away: kept in the ⋯ menu at the end, never beside the routine ones. */
  danger?: boolean;
  /** The one action the choice is mostly for, drawn filled. */
  primary?: boolean;
  disabled?: boolean;
}

/** What the page puts on the bar: below it the bar sticks to the foot of the scrolling area (above a phone's menu). */
export const BAR_ON_PAGE = 'sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] md:bottom-0';

const BUTTON =
  'inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-brand-200 bg-white px-3 text-[13px] font-semibold text-brand-800 transition-colors hover:bg-brand-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 disabled:cursor-not-allowed disabled:opacity-60 lg:min-h-9 dark:border-brand-500/30 dark:bg-navy-800 dark:text-brand-200 dark:hover:bg-navy-700 dark:focus-visible:ring-brand-400';

/**
 * The bar of actions on the rows chosen (Plan BN), the one every list uses: "Đã chọn N", Chọn tất cả
 * (the rows shown), the actions for the group, Bỏ chọn. From lg the routine actions are buttons and the
 * ones that take something away sit in a ⋯ menu; on a phone they are one "Thao tác" sheet, except when
 * there are two or fewer, which stay as buttons. `className` places it (`BAR_ON_PAGE`, or the foot of a
 * dialog's body).
 */
export function SelectionBar({
  count, noun, actions, onClear, all, busy = false, note, className = '',
}: {
  count: number;
  noun: string;
  actions: BarAction[];
  onClear: () => void;
  /** "Choose all" for the rows shown: how many, whether all are chosen, whether some are. */
  all?: { total: number; checked: boolean; some: boolean; onToggle: () => void };
  busy?: boolean;
  /** A line under the bar, for what the choice leaves out. */
  note?: string;
  className?: string;
}) {
  const [sheet, setSheet] = useState(false);
  const sheetRef = useModal<HTMLDivElement>(() => setSheet(false), sheet);
  const routine = actions.filter((a) => !a.danger);
  const danger = actions.filter((a) => a.danger);
  const folds = actions.length > 2;
  const draw = (a: BarAction) =>
    a.primary ? (
      <button key={a.key} type="button" onClick={a.onClick} disabled={busy || a.disabled} className={`${ui.button.primarySm} whitespace-nowrap`}>
        {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : a.icon ? <a.icon size={16} aria-hidden /> : null} {a.label}
      </button>
    ) : (
      <button key={a.key} type="button" onClick={a.onClick} disabled={busy || a.disabled} className={BUTTON}>
        {a.icon && <a.icon size={15} aria-hidden />} {a.label}
      </button>
    );

  return (
    <div className={`${className} z-10 border-brand-200 bg-brand-50 text-brand-800 shadow-[0_-6px_16px_-8px_rgba(15,23,42,0.18)] dark:border-brand-500/30 dark:bg-navy-800 dark:text-brand-200`} data-testid="selection-bar">
      <div role="toolbar" aria-label={`Thao tác với ${count} ${noun}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-brand-200 px-3 py-2.5 sm:px-4 dark:border-brand-500/30">
        {all && (
          <span className="-ml-1 flex items-center">
            <SelectBox checked={all.checked} some={all.some} onChange={all.onToggle} label={`Chọn tất cả ${all.total} ${noun} đang hiện`} />
          </span>
        )}
        <span className="whitespace-nowrap text-sm font-bold" aria-live="polite">Đã chọn {count} {noun}</span>
        {all && !all.checked && (
          <button type="button" onClick={all.onToggle} className="-my-2 hidden whitespace-nowrap py-2 text-[13px] font-semibold text-brand-700 hover:underline sm:inline dark:text-brand-300">
            Chọn tất cả {all.total}
          </button>
        )}
        <span className="flex flex-wrap items-center gap-2 sm:ml-auto">
          {folds ? (
            <>
              <span className="hidden flex-wrap items-center gap-2 lg:flex">{routine.map(draw)}</span>
              <button type="button" onClick={() => setSheet(true)} disabled={busy} className={`${BUTTON} lg:hidden`}>
                Thao tác
              </button>
            </>
          ) : (
            actions.map(draw)
          )}
          <button type="button" onClick={onClear} className="-my-1 min-h-11 rounded-lg px-2 text-[13px] font-semibold text-brand-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 lg:min-h-9 dark:text-brand-200 dark:focus-visible:ring-brand-400">
            Bỏ chọn
          </button>
          {folds && danger.length > 0 && (
            <span className="hidden lg:block">
              <MoreMenu label={`Thao tác khác với ${count} ${noun}`} items={danger.map((a) => ({ label: a.label, icon: a.icon, onClick: a.onClick, danger: true, disabled: busy || a.disabled }))} />
            </span>
          )}
        </span>
      </div>
      {note && <p className="border-t border-brand-100 px-4 py-1.5 text-xs text-brand-800 dark:border-brand-500/20 dark:text-brand-200">{note}</p>}

      {sheet && (
        <div className="fixed inset-0 z-[110] flex items-end justify-center p-0 sm:items-center sm:p-4">
          <div className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm" onClick={() => setSheet(false)} />
          <div ref={sheetRef} role="dialog" aria-modal="true" aria-label={`Thao tác với ${count} ${noun}`} className="modal-in relative w-full max-w-sm rounded-t-3xl bg-white p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-slate-800 shadow-2xl sm:rounded-3xl dark:bg-navy-800 dark:text-slate-100">
            <p className="border-b border-slate-100 px-3 py-3 font-bold dark:border-navy-700">Thao tác với {count} {noun} đã chọn</p>
            <div className="space-y-0.5 p-1">
              {actions.map((a) => (
                <button
                  key={a.key}
                  type="button"
                  disabled={a.disabled}
                  onClick={() => {
                    setSheet(false);
                    a.onClick();
                  }}
                  className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors disabled:opacity-40 ${a.danger ? 'text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-navy-700'}`}
                >
                  {a.icon && <a.icon size={16} aria-hidden />} {a.label}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setSheet(false)} className={`${ui.button.secondary} mt-1 w-full`}>
              Đóng
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
