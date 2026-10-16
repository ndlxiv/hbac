import type { LucideIcon } from 'lucide-react';
import { useEffect, useRef } from 'react';

export interface TabItem<K extends string> {
  key: K;
  label: string;
  /** A shorter label for phones, when the full one would wrap. */
  short?: string;
  icon?: LucideIcon;
  count?: number;
  /** The count is work waiting on the viewer: a red dot, like the menu's. */
  alert?: boolean;
}

/**
 * The one tab bar of the member area (Plan AW): a segmented control, as wide as
 * its tabs from a tablet up, the whole width (scrolling sideways if it must)
 * on a phone. Labels never wrap.
 */
export function Tabs<K extends string>({ items, value, onChange, label, stretch = false, className = '' }: {
  items: ReadonlyArray<TabItem<K>>;
  value: K;
  onChange: (key: K) => void;
  label: string;
  /** Tabs share the whole width at every size (a choice inside a card), not only on phones. */
  stretch?: boolean;
  className?: string;
}) {
  const bar = useRef<HTMLDivElement>(null);
  // A bar that scrolls sideways (many tabs on a phone) brings the chosen tab into
  // view, so a link straight to the last tab does not open on a hidden one.
  useEffect(() => {
    const el = bar.current;
    const on = el?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!el || !on || el.scrollWidth <= el.clientWidth) return;
    const left = on.offsetLeft - el.offsetLeft;
    if (left < el.scrollLeft || left + on.offsetWidth > el.scrollLeft + el.clientWidth) el.scrollLeft = left - (el.clientWidth - on.offsetWidth) / 2;
  }, [value]);

  return (
    <div ref={bar} role="tablist" aria-label={label} className={`no-scrollbar flex w-full gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1 dark:bg-navy-800 ${stretch ? '' : 'sm:inline-flex sm:w-auto sm:max-w-full'} ${className}`}>
      {items.map(({ key, label: text, short, icon: Icon, count, alert }) => {
        const on = value === key;
        return (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(key)}
            className={`relative flex min-h-9 flex-1 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 sm:px-4 ${stretch ? '' : 'sm:flex-none'} ${
              on ? 'bg-white text-brand-700 shadow-sm dark:bg-navy-700 dark:text-brand-300' : 'text-slate-600 hover:text-slate-800 dark:text-slate-300 dark:hover:text-slate-100'
            }`}
          >
            {Icon && <Icon size={15} className="shrink-0" />}
            {short ? (
              <>
                <span className="sm:hidden">{short}</span>
                <span className="hidden sm:inline">{text}</span>
              </>
            ) : (
              text
            )}
            {count !== undefined && (alert && count > 0 ? (
              <span className="flex items-center gap-1 tabular-nums text-rose-600 dark:text-rose-400">
                <span aria-hidden className="h-2 w-2 rounded-full bg-rose-600" />
                {count}
                <span className="sr-only"> cần xử lý</span>
              </span>
            ) : (
              <span className={`tabular-nums ${on ? 'text-brand-700 dark:text-brand-300' : 'text-slate-500 dark:text-slate-400'}`}>{count}</span>
            ))}
          </button>
        );
      })}
    </div>
  );
}
