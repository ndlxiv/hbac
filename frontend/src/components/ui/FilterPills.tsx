import { segmentChoice, segmentItem, segmentRow, useSegmentRow } from './segmented-control';

/** Single-choice list filters with counts, sharing the visual treatment of Tabs. */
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
  const visible = shownPills(items, value, hideEmpty);
  const { row, fade } = useSegmentRow(value, visible.length);
  return (
    <div ref={row} role="group" aria-label={label} className={`${fade} inline-flex w-fit ${segmentRow} ${className}`}>
      {visible.map((it) => {
        const on = it.key === value;
        return (
          <button
            key={it.key}
            type="button"
            onClick={() => onChange(it.key)}
            aria-pressed={on}
            title={it.title}
            className={`flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap px-2.5 text-[13px] font-bold sm:px-4 sm:text-sm ${segmentItem} ${segmentChoice(on)}`}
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
