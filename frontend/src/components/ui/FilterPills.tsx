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
}

export function FilterPills<K extends string>({ items, value, onChange, label, className = '' }: {
  items: Array<FilterPill<K>>;
  value: K;
  onChange: (key: K) => void;
  /** Names the group for a screen reader ("Lọc theo trạng thái"). */
  label: string;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={`no-scrollbar flex gap-2 overflow-x-auto ${className}`}>
      {items.map((it) => {
        const on = it.key === value;
        return (
          <button
            key={it.key}
            type="button"
            onClick={() => onChange(it.key)}
            aria-pressed={on}
            className={`flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
              on
                ? 'border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-500/40 dark:bg-brand-500/15 dark:text-brand-200'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-navy-600 dark:bg-navy-800 dark:text-slate-300 dark:hover:bg-navy-700'
            }`}
          >
            {it.label}
            {it.count !== undefined && (
              <span className={`tabular-nums ${on ? 'text-brand-700 dark:text-brand-200' : 'text-slate-500 dark:text-slate-400'}`}>{it.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
