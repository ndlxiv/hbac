import { Check, SlidersHorizontal, X } from 'lucide-react';
import { useState } from 'react';
import { afterSheetClosed, BottomSheet, sheetRow } from './BottomSheet';
import type { FilterPill } from './FilterPills';
import * as ui from './styles';

interface FilterProps<K extends string> {
  items: Array<FilterPill<K>>;
  value: K;
  onChange: (key: K) => void;
  /** Names the choice: the sheet's title and what a screen reader hears. */
  label: string;
  /** The choice that filters nothing. */
  allKey: K;
}

/**
 * A list's filter on a phone (Plan BY): the row of `FilterPills` scrolled sideways and hid its own
 * choices, so a phone has this button beside the search, the choices in a sheet with their counts,
 * and `AppliedFilter` under it saying what is on. Hidden from `sm`, where the pills fit.
 */
export function FilterButton<K extends string>({ items, value, onChange, label, allKey }: FilterProps<K>) {
  const [open, setOpen] = useState(false);
  const on = value !== allKey;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className={`${ui.button.secondarySm} shrink-0 sm:hidden ${on ? '!border-brand-200 !bg-brand-50 !text-brand-700 dark:!border-brand-500/40 dark:!bg-brand-500/15 dark:!text-brand-200' : ''}`}
      >
        <SlidersHorizontal size={16} aria-hidden /> <span>Lọc{on && <span className="tabular-nums"> (1)</span>}<span className="sr-only">: {label}</span></span>
      </button>
      {open && (
        <BottomSheet title={label} onClose={() => setOpen(false)}>
          {items.map((it) => (
            <button
              key={it.key}
              type="button"
              aria-pressed={it.key === value}
              onClick={() => {
                // The filter lives in the address: it is written once the sheet's own history entry has gone.
                afterSheetClosed(() => onChange(it.key));
                setOpen(false);
              }}
              className={sheetRow()}
            >
              <span className="min-w-0 flex-1">{it.label}</span>
              {it.count !== undefined && <span className="text-sm font-medium tabular-nums text-slate-500 dark:text-slate-400">{it.count}</span>}
              <Check size={18} aria-hidden className={`shrink-0 text-brand-700 dark:text-brand-300 ${it.key === value ? '' : 'invisible'}`} />
            </button>
          ))}
        </BottomSheet>
      )}
    </>
  );
}

/** What is filtering the list right now, taken off with one press (Baymard: never a trip back into the filter to see or undo it). */
export function AppliedFilter<K extends string>({ items, value, onChange, allKey }: Omit<FilterProps<K>, 'label'>) {
  const chosen = items.find((it) => it.key === value);
  if (value === allKey || !chosen) return null;
  return (
    <button
      type="button"
      onClick={() => onChange(allKey)}
      aria-label={`Bỏ lọc ${chosen.label}`}
      className="inline-flex h-8 max-w-full items-center gap-1.5 self-start rounded-full border border-brand-200 bg-brand-50 pl-3 pr-2 text-[13px] font-semibold text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 sm:hidden dark:border-brand-500/40 dark:bg-brand-500/15 dark:text-brand-200 dark:focus-visible:ring-brand-400"
    >
      <span className="truncate">{chosen.label}</span>
      <X size={14} aria-hidden className="shrink-0" />
    </button>
  );
}
