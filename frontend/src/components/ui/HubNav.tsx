import type { LucideIcon } from 'lucide-react';

export interface HubNavItem<K extends string> {
  key: K;
  label: string;
  count?: number;
  icon: LucideIcon;
  /** The icon's tile: a light tint and its text colour, with a dark variant. */
  tint: string;
}

export interface HubNavGroup<K extends string> {
  heading: string;
  items: ReadonlyArray<HubNavItem<K>>;
  value: K;
  onChange: (key: K) => void;
}

/**
 * The column of groups down the left of a hub (Tài liệu, Bài viết; Plan CQ 2), from lg: a small heading, then each
 * group with its icon, name and count, the chosen one light brand. It sticks while the list scrolls. Below lg the
 * screen shows its own pills or filter button instead.
 */
export function HubNav({ label, groups }: { label: string; groups: ReadonlyArray<HubNavGroup<string>> }) {
  return (
    <aside aria-label={label} className="sticky top-0 hidden max-h-[calc(100dvh-4rem)] space-y-5 self-start overflow-y-auto border-r border-slate-100 p-4 lg:block dark:border-navy-700">
      {groups.map((g) => (
        <div key={g.heading}>
          <p className="mb-2 px-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{g.heading}</p>
          <nav aria-label={g.heading} className="space-y-0.5">
            {g.items.map((item) => {
              const on = item.key === g.value;
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => g.onChange(item.key)}
                  aria-current={on ? 'page' : undefined}
                  className={`flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
                    on ? 'bg-brand-50 font-semibold text-brand-800 dark:bg-brand-500/15 dark:text-brand-200' : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-navy-700/60'
                  }`}
                >
                  <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${item.tint}`}><Icon size={15} aria-hidden /></span>
                  <span className="flex-1">{item.label}</span>
                  {item.count !== undefined && <span className="text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">{item.count}</span>}
                </button>
              );
            })}
          </nav>
        </div>
      ))}
    </aside>
  );
}

/** The hub's frame: one surface, the groups' column at the left from lg. */
export const HUB_FRAME = 'grid items-start rounded-2xl border border-slate-200 bg-white lg:grid-cols-[15rem_minmax(0,1fr)] dark:border-navy-700 dark:bg-navy-800';

/** The tile of "Tất cả" and of anything without a colour of its own. */
export const NEUTRAL_TINT = 'bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-300';
