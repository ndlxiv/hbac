import { segmentChoice, segmentItem, segmentRow, useSegmentRow } from './segmented-control';
import type { LucideIcon } from 'lucide-react';
import { useRef, type KeyboardEvent } from 'react';

export interface TabItem<K extends string> {
  key: K;
  label: string;
  /** A shorter label for phones, when the full one would wrap. */
  short?: string;
  icon?: LucideIcon;
  count?: number;
  /** The count is work waiting on the viewer: a red dot, like the menu's. */
  alert?: boolean;
  dot?: string;
}

/**
 * The one tab bar of the member area (Plan AW): a segmented control, as wide as
 * its tabs from a tablet up, the whole width (scrolling sideways if it must)
 * on a phone. Labels never wrap.
 *
 * Keyboard as in the APG tabs pattern (UX audit, 17/10/2026): the bar is one stop of
 * the Tab key (the chosen tab), ←/→ move to the next tab and open it, Home/End to the
 * first and last. A bar wider than the screen fades at the side that has more, so
 * nobody takes the visible tabs for all of them.
 */
export function Tabs<K extends string>({ items, value, onChange, label, stretch = false, onReorder, canReorder, onWarm, idPrefix, className = '' }: {
  items: ReadonlyArray<TabItem<K>>;
  value: K;
  onChange: (key: K) => void;
  label: string;
  /** Tabs share the whole width at every size (a choice inside a card), not only on phones. */
  stretch?: boolean;
  onReorder?: (source: K, target: K) => void;
  canReorder?: (key: K) => boolean;
  /** Called when a tab is pointed at, touched or focused: the screen may read its data ahead (Plan DL 6). */
  onWarm?: (key: K) => void;
  idPrefix?: string;
  className?: string;
}) {
  const { row: bar, fade } = useSegmentRow(value, items.length);
  const dragged = useRef<K | null>(null);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = items.findIndex((t) => t.key === value);
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: items.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = items[(to + items.length) % items.length];
    if (!next) return;
    onChange(next.key);
    requestAnimationFrame(() => bar.current?.querySelector<HTMLElement>(`[data-tab="${next.key}"]`)?.focus());
  };

  return (
    <div ref={bar} role="tablist" aria-label={label} onKeyDown={onKey} className={`${fade} flex w-full ${segmentRow} ${stretch ? '' : 'sm:inline-flex sm:w-auto sm:max-w-full'} ${className}`}>
      {items.map(({ key, label: text, short, count, alert, dot }) => {
        const on = value === key;
        const sortable = !!onReorder && (canReorder?.(key) ?? true);
        return (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            id={idPrefix ? `${idPrefix}${key}` : undefined}
            data-tab={key}
            onClick={() => onChange(key)}
            {...(onWarm ? { onPointerEnter: () => onWarm(key), onTouchStart: () => onWarm(key), onFocus: () => onWarm(key) } : {})}
            draggable={sortable}
            onDragStart={sortable ? (e) => {
              dragged.current = key;
              e.dataTransfer.setData('text/plain', key);
              e.dataTransfer.effectAllowed = 'move';
            } : undefined}
            onDragEnd={sortable ? () => { dragged.current = null; } : undefined}
            onDragOver={sortable ? (e) => {
              if (dragged.current === null) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
            } : undefined}
            onDrop={sortable ? (e) => {
              e.preventDefault();
              const source = dragged.current;
              dragged.current = null;
              if (source !== null && source !== key) onReorder?.(source, key);
            } : undefined}
            className={`relative flex min-h-9 flex-1 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap px-2.5 text-[13px] font-bold sm:px-4 sm:text-sm ${segmentItem} ${segmentChoice(on)} ${stretch ? '' : 'sm:flex-none'}`}
          >
            {dot && <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} />}
            {/* Tabs carry words only, as drawn (Plan BF); `icon` is kept on the item for menus that list them. */}
            {short ? (
              <>
                <span className="sm:hidden">{short}</span>
                <span className="hidden sm:inline">{text}</span>
              </>
            ) : (
              text
            )}
            {count !== undefined && (alert && count > 0 ? (
              <span className="flex items-center gap-1 tabular-nums text-rose-700 dark:text-rose-300">
                <span aria-hidden className="h-2 w-2 rounded-full bg-rose-600" />
                {count}
                <span className="sr-only"> cần xử lý</span>
              </span>
            ) : (
              <span className={`tabular-nums ${on ? 'text-brand-700 dark:text-brand-300' : 'text-slate-600 dark:text-slate-300'}`}>{count}</span>
            ))}
          </button>
        );
      })}
    </div>
  );
}
