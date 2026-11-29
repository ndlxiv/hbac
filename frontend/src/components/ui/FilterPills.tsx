import { useRef } from 'react';
import { useScrollFade } from '../../hooks/use-scroll-fade';

/**
 * A row of filters drawn as pills, each with its count (Plan BD, as on the canvas): the chosen one
 * light brand with a brand outline, the others white with a grey outline. One look for every list
 * that filters by state or kind (mail campaigns, articles, documents, attendance); before this each
 * screen drew its own, three of them in solid brand.
 *
 * Buttons with aria-pressed inside a labelled group; the row scrolls sideways on a phone.
 */
export interface FilterPill<K extends string> {
  key: K;
  label: string;
  /** Left out while the list is loading, so a "0" never shows before the real number. */
  count?: number;
  /** A shorter name for a phone, so the whole row fits without scrolling ("Hoạt động" for "Đang hoạt động"). */
  short?: string;
  /** The longer words, shown on hover where the pill reads a short name on every screen (Plan DE C). */
  title?: string;
}

/** The pills shown: with `hideEmpty`, none that counts 0 but the first (Tất cả) and the one chosen (Plan DE C). */
export function shownPills<K extends string>(items: Array<FilterPill<K>>, value: K, hideEmpty: boolean): Array<FilterPill<K>> {
  return items.filter((it, i) => !hideEmpty || i === 0 || it.key === value || it.count !== 0);
}

export function FilterPills<K extends string>({ items, value, onChange, label, className = '', hideEmpty = false }: {
  items: Array<FilterPill<K>>;
  value: K;
  onChange: (key: K) => void;
  /** Names the group for a screen reader ("Lọc theo trạng thái"). */
  label: string;
  className?: string;
  /** Leaves out a pill that would show nothing (count 0), never the first (Tất cả) nor the one chosen (Plan DE C). */
  hideEmpty?: boolean;
}) {
  const row = useRef<HTMLDivElement>(null);
  const fade = useScrollFade(row, [items.length]);
  return (
    <div ref={row} role="group" aria-label={label} className={`${fade} no-scrollbar flex gap-2 overflow-x-auto sm:flex-wrap sm:overflow-visible ${className}`}>
      {/* From sm the pills wrap rather than scroll out of sight behind what stands beside them (Plan DE C). */}
      {shownPills(items, value, hideEmpty).map((it) => {
        const on = it.key === value;
        return (
          <button
            key={it.key}
            type="button"
            onClick={() => onChange(it.key)}
            aria-pressed={on}
            title={it.title}
            className={`flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
              on
                ? 'border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-500/40 dark:bg-brand-500/15 dark:text-brand-200'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-navy-600 dark:bg-navy-800 dark:text-slate-300 dark:hover:bg-navy-700'
            }`}
          >
            {it.short ? (
              <>
                <span className="sm:hidden">{it.short}</span>
                <span className="hidden sm:inline">{it.label}</span>
              </>
            ) : (
              it.label
            )}
            {it.count !== undefined && (
              <span className={`tabular-nums ${on ? 'text-brand-700 dark:text-brand-200' : 'text-slate-500 dark:text-slate-400'}`}>{it.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
