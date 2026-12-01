import { SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useMediaQuery } from '../../hooks/use-media-query';
import { useScrollFade } from '../../hooks/use-scroll-fade';
import { BottomSheet } from './BottomSheet';
import * as ui from './styles';

export interface ViewTab<K extends string> {
  key: K;
  label: string;
  /** Optional shorter label on phones. */
  short?: string;
  /** Longer description on hover when the tab uses a compact label. */
  title?: string;
  /** Optional status colour dot (Tailwind bg-* class), replacing numeric count badges (Plan DM). */
  dot?: string;
  /** Used only to hide zero-count tabs when `hideEmpty` is enabled; never rendered as a number badge (Plan DM). */
  count?: number;
}

/** Filters out zero-count tabs when `hideEmpty` is set, always keeping the first ("Tất cả") and the active tab. */
export function shownViewTabs<K extends string>(items: ReadonlyArray<ViewTab<K>>, value: K, hideEmpty: boolean): Array<ViewTab<K>> {
  return items.filter((it, i) => !hideEmpty || i === 0 || it.key === value || it.count !== 0);
}

/**
 * Primary view tabs (Plan DM): clean segmented/pill-free tabs with optional status dots and no numeric count badges.
 * Designed to share one horizontal row with search and FilterPopover on wide screens.
 */
export function ViewTabs<K extends string>({ items, value, onChange, label, hideEmpty = false, className = '' }: {
  items: ReadonlyArray<ViewTab<K>>;
  value: K;
  onChange: (key: K) => void;
  label: string;
  hideEmpty?: boolean;
  className?: string;
}) {
  const visible = shownViewTabs(items, value, hideEmpty);
  const row = useRef<HTMLDivElement>(null);
  const fade = useScrollFade(row, [visible.length]);
  return (
    <div
      ref={row}
      role="group"
      aria-label={label}
      className={`${fade} no-scrollbar flex items-center gap-1 overflow-x-auto ${className}`}
    >
      {visible.map((it) => {
        const on = it.key === value;
        return (
          <button
            key={it.key}
            type="button"
            onClick={() => onChange(it.key)}
            aria-pressed={on}
            title={it.title}
            className={`relative flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 sm:h-9 dark:focus-visible:ring-brand-400 ${
              on
                ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-200'
                : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-navy-700/60 dark:hover:text-white'
            }`}
          >
            {it.dot && <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${it.dot}`} />}
            {it.short ? (
              <>
                <span className="sm:hidden">{it.short}</span>
                <span className="hidden sm:inline">{it.label}</span>
              </>
            ) : (
              it.label
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Single Filter trigger button for secondary criteria (Plan DM): no numeric badge on the button;
 * shows a subtle active dot when any filter is applied, while ActiveFilters displays the exact criteria.
 * - On sm+ (desktop/tablet): native `popover="auto"` anchored to the button via CSS Anchor Positioning
 *   (`hb-filter-popover` in index.css), with a viewport-clamped JS fallback where `position-area` is unsupported.
 * - On phones (< sm): opens a `BottomSheet` (Plan BY).
 */
export function FilterPopover({
  label,
  count,
  onClear,
  children,
  buttonLabel = 'Lọc',
  widthClass = 'w-72',
  className = '',
  testId,
}: {
  /** Heading inside the popover/sheet and accessible name for the group. */
  label: string;
  /** Number of active secondary filters; controls the active highlight and clear button. */
  count: number;
  /** Clears every filter managed inside this panel. */
  onClear?: () => void;
  children: ReactNode;
  buttonLabel?: string;
  widthClass?: string;
  className?: string;
  testId?: string;
}) {
  const wide = useMediaQuery('(min-width: 640px)');
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  // Sync aria-expanded from the native popover's toggle event and apply the JS fallback placement
  // only when the browser does not support CSS Anchor Positioning (`position-area`).
  useEffect(() => {
    const el = popRef.current;
    if (!wide || !el) return;
    const onToggle = (ev: Event) => {
      const next = (ev as ToggleEvent).newState === 'open';
      setOpen(next);
      if (!next) return;
      if (typeof CSS !== 'undefined' && CSS.supports('position-area', 'block-end')) return;
      const btn = triggerRef.current;
      if (!btn) return;
      const t = btn.getBoundingClientRect();
      const m = el.getBoundingClientRect();
      const gap = 6;
      const below = t.bottom + gap + m.height <= window.innerHeight - 8;
      const top = below ? t.bottom + gap : Math.max(8, t.top - gap - m.height);
      const left = Math.max(8, Math.min(t.right - m.width, window.innerWidth - m.width - 8));
      el.style.top = `${top}px`;
      el.style.left = `${left}px`;
    };
    el.addEventListener('toggle', onToggle);
    return () => el.removeEventListener('toggle', onToggle);
  }, [wide]);

  const hasFilters = count > 0;
  const active = hasFilters || (wide ? open : sheetOpen);
  const btnCls = `${ui.button.secondarySm} !min-h-8 h-8 sm:!min-h-9 sm:h-9 shrink-0 whitespace-nowrap !px-2.5 text-[12.5px] sm:!px-3 sm:text-sm ${
    active
      ? '!border !border-brand-200 !bg-brand-50 !text-brand-700 dark:!border-brand-500/40 dark:!bg-brand-500/15 dark:!text-brand-200'
      : 'border border-slate-200 !bg-white hover:!bg-slate-50 dark:border-navy-600 dark:!bg-navy-800 dark:hover:!bg-navy-700'
  } ${className}`;

  const content = (
    <>
      <SlidersHorizontal size={14} aria-hidden />
      <span>{buttonLabel}</span>
      {hasFilters && (
        <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-brand-600 dark:bg-brand-400" />
      )}
    </>
  );

  if (!wide) {
    return (
      <>
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          aria-haspopup="dialog"
          aria-label={hasFilters ? `${label}, đang bật bộ lọc` : label}
          data-testid={testId}
          className={btnCls}
        >
          {content}
        </button>
        {sheetOpen && (
          <BottomSheet title={label} onClose={() => setSheetOpen(false)}>
            <div className="hb-filter-controls space-y-2.5 px-4 py-1.5">{children}</div>
            {hasFilters && onClear && (
              <div className="mt-2 border-t border-slate-100 px-4 pt-2.5 dark:border-navy-700">
                <button
                  type="button"
                  onClick={() => {
                    onClear();
                    setSheetOpen(false);
                  }}
                  className={`${ui.button.secondarySm} w-full`}
                >
                  Xoá bộ lọc
                </button>
              </div>
            )}
          </BottomSheet>
        )}
      </>
    );
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        {...({ popovertarget: id } as Record<string, string>)}
        aria-expanded={open}
        aria-controls={id}
        aria-label={hasFilters ? `${label}, đang bật bộ lọc` : label}
        data-testid={testId}
        className={btnCls}
      >
        {content}
      </button>
      <div
        ref={popRef}
        id={id}
        {...({ popover: 'auto' } as Record<string, string>)}
        role="group"
        aria-label={label}
        className={`hb-filter-popover hb-filter-controls ${widthClass} max-h-[min(28rem,calc(100dvh-5rem))] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-xl dark:border-navy-600 dark:bg-navy-800`}
      >
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
          {hasFilters && onClear && (
            <button
              type="button"
              onClick={onClear}
              className="-my-1 py-1 text-xs font-semibold text-brand-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:text-brand-300 dark:focus-visible:ring-brand-400"
            >
              Xoá bộ lọc
            </button>
          )}
        </div>
        <div className="space-y-2.5">{children}</div>
      </div>
    </>
  );
}

export interface ActiveFilterChip {
  key: string;
  /** Short group label ("Ban", "Loại", etc.); optional for standalone boolean chips ("Ưu tiên cao"). */
  label?: string;
  value: string;
  onRemove: () => void;
}

/** Formats a chip's accessible removal label without middle dots or em dashes. */
export function chipRemoveLabel(chip: Pick<ActiveFilterChip, 'label' | 'value'>): string {
  return chip.label ? `Bỏ lọc ${chip.label}: ${chip.value}` : `Bỏ lọc ${chip.value}`;
}

/**
 * Active filter strip (Plan DM): rendered only when at least one secondary filter is applied.
 * Sleek compact tags with one-click removal and a clear-all action when multiple filters are active.
 */
export function ActiveFilters({
  chips,
  onClearAll,
  className = '',
}: {
  chips: ReadonlyArray<ActiveFilterChip>;
  onClearAll?: () => void;
  className?: string;
}) {
  if (chips.length === 0) return null;
  return (
    <div
      role="group"
      aria-label="Bộ lọc đang bật"
      data-testid="active-filters"
      className={`flex flex-wrap items-center gap-1.5 ${className}`}
    >
      {chips.map((c) => (
        <button
          key={c.key}
          type="button"
          onClick={c.onRemove}
          aria-label={chipRemoveLabel(c)}
          className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 pl-2.5 pr-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:border-navy-600 dark:bg-navy-900 dark:text-slate-200 dark:hover:border-brand-500/40 dark:hover:bg-brand-500/15 dark:hover:text-brand-200 dark:focus-visible:ring-brand-400"
        >
          <span className="truncate">
            {c.label ? (
              <>
                <span className="text-slate-500 dark:text-slate-400">{c.label}: </span>
                <span className="font-semibold">{c.value}</span>
              </>
            ) : (
              <span className="font-semibold">{c.value}</span>
            )}
          </span>
          <X size={13} aria-hidden className="shrink-0 text-slate-400 dark:text-slate-500" />
        </button>
      ))}
      {chips.length >= 2 && onClearAll && (
        <button
          type="button"
          onClick={onClearAll}
          className="-my-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:text-brand-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:text-slate-400 dark:hover:text-brand-300 dark:focus-visible:ring-brand-400"
        >
          Xoá bộ lọc
        </button>
      )}
    </div>
  );
}

/** A checkbox row inside a FilterPopover (no count numbers; keeps filter checkboxes out of selection-lists). */
export function FilterCheck({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-lg px-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-navy-700">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="flex-1">{label}</span>
    </label>
  );
}
