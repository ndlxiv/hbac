import { Loader2, X, type LucideIcon } from 'lucide-react';
import { MoreMenu, type MoreMenuItem } from './MoreMenu';
import { SelectBox } from './SelectBox';
import * as ui from './styles';

/**
 * The bar of choosing several rows (Plan BW), after the way Claude's own lists do it: it takes the place of
 * the list's head, in the same height, and sticks to the top of the scrolling list. Left, the tick of all
 * and how many are chosen; right, the one action the choice is for, the rest in a ⋯ menu, and Huỷ. Nothing
 * floats over the rows and nothing is drawn at the foot.
 */
export function SelectionHeader({
  count, noun, total, checked, some, onToggleAll, primary, more = [], moreLabel, onCancel, busy = false, hint, note, className = '',
}: {
  count: number;
  noun: string;
  /** Rows the tick of all would choose. */
  total: number;
  checked: boolean;
  some: boolean;
  onToggleAll: () => void;
  /** The one action, drawn filled; absent while nothing is chosen. */
  primary?: { label: string; /** What the button says on a phone, where the count must stay readable beside it. */ short?: string; icon?: LucideIcon; onClick: () => void };
  more?: MoreMenuItem[];
  /** With no single main action, the menu carries a word ("Thao tác") instead of the dots. */
  moreLabel?: string;
  onCancel: () => void;
  busy?: boolean;
  /** What to say while nothing is chosen. */
  hint?: string;
  /** A line under the bar, for what the choice leaves out. */
  note?: string;
  className?: string;
}) {
  return (
    // The solid backing keeps rows from showing through the bar's rounded corners as they scroll under it.
    <div className={`${className} sticky top-0 z-10 bg-white dark:bg-navy-800`}>
    <div
      role="toolbar"
      aria-label={`Chọn nhiều ${noun}`}
      data-testid="selection-header"
      className="flex min-h-12 items-center gap-1 rounded-xl bg-brand-50 pr-1.5 text-brand-800 dark:bg-navy-700 dark:text-brand-200"
    >
      <SelectBox checked={checked} some={some} onChange={onToggleAll} label={`Chọn tất cả ${total} ${noun}`} disabled={total === 0} why="Không có ai để chọn" compact />
      <span className="min-w-0 flex-1 truncate text-sm font-bold" aria-live="polite">
        {count > 0 ? `${count} đã chọn` : hint ?? `Chọn ${noun}`}
      </span>
      {primary && count > 0 && (
        <button type="button" onClick={primary.onClick} disabled={busy} aria-label={primary.label} className={`${ui.button.primarySm} whitespace-nowrap`}>
          {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : primary.icon ? <primary.icon size={16} className="max-sm:hidden" aria-hidden /> : null}
          {primary.short ? <><span aria-hidden className="sm:hidden">{primary.short}</span><span aria-hidden className="max-sm:hidden">{primary.label}</span></> : primary.label}
        </button>
      )}
      {count > 0 && more.length > 0 && <MoreMenu label={`Thao tác với ${count} ${noun}`} triggerLabel={moreLabel} items={more.map((m) => ({ ...m, disabled: busy || m.disabled }))} />}
      <button
        type="button"
        onClick={onCancel}
        aria-label="Huỷ chọn"
        className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-brand-800 hover:bg-brand-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 sm:w-auto sm:px-3 sm:text-sm sm:font-semibold dark:text-brand-200 dark:hover:bg-navy-600 dark:focus-visible:ring-brand-400"
      >
        <X size={18} className="sm:hidden" aria-hidden />
        <span className="hidden sm:inline">Huỷ</span>
      </button>
    </div>
    {note && <p className="px-2 pt-1.5 text-xs text-slate-500 dark:text-slate-400">{note}</p>}
    </div>
  );
}
