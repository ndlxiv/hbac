import { ArrowDown, ArrowUp } from 'lucide-react';
import type { ReactNode, Ref } from 'react';
import { Spinner } from './Spinner';

/**
 * One table for every list of rows with columns (Plan CY 3, 29/11/2026, after eoffice's `AppTable`): declared columns,
 * a head that sticks while the page scrolls, sorting by a button in the header (`aria-sort` on the sorted column only,
 * modern-web-guidance "sortable-table"), the states (loading, error, empty) and, below a breakpoint, the same rows as a
 * list of cards. Choosing rows stays with the selection kit (`SelectionHeader`, `SelectAvatar`): a column draws the
 * tick and `rowProps` says a row is chosen. Content tables (Markdown, charts) are not this.
 */
export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** The header is read to screen readers only (an actions column). */
  srHeader?: boolean;
  align?: 'left' | 'right';
  /** A width class for its `<col>` (`w-14`, `w-[30%]`); the others share what is left. */
  width?: string;
  /** Hidden below this breakpoint. */
  hideBelow?: 'sm' | 'md' | 'lg' | 'xl';
  /** Sorted by this key when its header is pressed (with `sort` on the table). */
  sortKey?: string;
  /** More classes for its cells. */
  className?: string;
}

export interface RowProps {
  testId?: string;
  id?: string;
  onClick?: () => void;
  selected?: boolean;
  className?: string;
}

const HIDE: Record<NonNullable<Column<unknown>['hideBelow']>, string> = {
  sm: 'hidden sm:table-cell',
  md: 'hidden md:table-cell',
  lg: 'hidden lg:table-cell',
  xl: 'hidden xl:table-cell',
};
// Literal classes, so Tailwind sees them: the list below the breakpoint, the table from it.
const SWITCH: Record<'sm' | 'md' | 'lg' | 'xl', { cards: string; table: string }> = {
  sm: { cards: 'sm:hidden', table: 'hidden sm:block' },
  md: { cards: 'md:hidden', table: 'hidden md:block' },
  lg: { cards: 'lg:hidden', table: 'hidden lg:block' },
  xl: { cards: 'xl:hidden', table: 'hidden xl:block' },
};
const PAD = { normal: 'px-4 py-2.5', compact: 'px-3 py-1.5' } as const;

export function DataTable<T>({
  label,
  columns,
  rows,
  rowKey,
  rowProps,
  sort,
  sticky = true,
  fixed = false,
  minWidth,
  density = 'normal',
  bodyRef,
  boxRef,
  minHeight,
  loading = false,
  error,
  empty,
  cards,
  className = '',
  testId,
  bodyTestId,
}: {
  /** What the table holds, read as its name (a caption seen by screen readers). */
  label: string;
  columns: ReadonlyArray<Column<T> | false | null | undefined>;
  rows: readonly T[];
  rowKey: (row: T, index: number) => string | number;
  rowProps?: (row: T) => RowProps;
  sort?: { key: string; desc: boolean; onSort: (key: string) => void };
  /** The head sticks to the top of the page while it scrolls (off inside a box that scrolls sideways). */
  sticky?: boolean;
  /** Fixed column widths (`table-fixed`): the widths of the columns hold whatever the names. */
  fixed?: boolean;
  /** A width below which the table scrolls sideways in its own region (`min-w-[640px]`). */
  minWidth?: string;
  density?: keyof typeof PAD;
  /** The table's body, for `usePaged` (pass it only while the table is the one shown; the cards take `cards.ref`). */
  bodyRef?: Ref<HTMLTableSectionElement>;
  /** The box round the rows shown (cards or table), where `minHeight` holds: for `useTallest`. */
  boxRef?: Ref<HTMLDivElement>;
  /** Keeps the height of a full page (`usePaged`'s `minHeight`), the head included. */
  minHeight?: number;
  loading?: boolean;
  /** Shown instead of the rows (an `ErrorState`). */
  error?: ReactNode;
  /** Shown when there is no row. */
  empty?: ReactNode;
  /** Below `below`, the rows as cards drawn by `render` (a phone's list); the table from it. */
  cards?: { below: keyof typeof SWITCH; render: (row: T) => ReactNode; className?: string; ref?: Ref<HTMLUListElement>; /** A line between cards (default); off for cards with their own border. */ divided?: boolean; /** On each card, in place of the row's. */ testId?: string };
  className?: string;
  testId?: string;
  /** On the table's body, where the rows are. */
  bodyTestId?: string;
}) {
  if (loading) return <Spinner />;
  if (error) return <>{error}</>;
  if (rows.length === 0) return <>{empty ?? null}</>;

  const cols = columns.filter((c): c is Column<T> => Boolean(c));
  const pad = PAD[density];
  const scrolls = Boolean(minWidth);
  const head = (c: Column<T>) => {
    const sorted = sort && c.sortKey && sort.key === c.sortKey;
    const cls = `${c.srHeader ? '' : pad} font-medium ${c.align === 'right' ? 'text-right' : 'text-left'} ${c.hideBelow ? HIDE[c.hideBelow] : ''}`;
    return (
      <th key={c.key} scope="col" aria-sort={sorted ? (sort.desc ? 'descending' : 'ascending') : undefined} className={cls}>
        {c.srHeader ? (
          <span className="sr-only">{c.header}</span>
        ) : sort && c.sortKey ? (
          <button
            type="button"
            onClick={() => sort.onSort(c.sortKey!)}
            className={`inline-flex min-h-6 items-center gap-1 rounded hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:hover:text-slate-100 dark:focus-visible:ring-brand-400 ${sorted ? 'text-slate-800 dark:text-slate-100' : ''}`}
          >
            {c.header}
            {sorted && (sort.desc ? <ArrowDown size={12} aria-hidden /> : <ArrowUp size={12} aria-hidden />)}
          </button>
        ) : (
          c.header
        )}
      </th>
    );
  };

  const table = (
    <table className={`w-full text-sm ${fixed ? 'table-fixed' : ''} ${minWidth ?? ''}`}>
      <caption className="sr-only">{label}</caption>
      {cols.some((c) => c.width) && (
        <colgroup>
          {cols.map((c) => (
            <col key={c.key} className={`${c.width ?? ''} ${c.hideBelow ? HIDE[c.hideBelow].replace('table-cell', 'table-column') : ''}`} />
          ))}
        </colgroup>
      )}
      <thead
        className={`bg-slate-50 text-xs text-slate-500 shadow-[0_1px_0_0_theme(colors.slate.200)] dark:bg-navy-900 dark:text-slate-400 dark:shadow-[0_1px_0_0_theme(colors.navy.700)] ${sticky && !scrolls ? 'sticky top-0 z-10' : ''}`}
      >
        <tr>{cols.map(head)}</tr>
      </thead>
      <tbody ref={bodyRef} data-testid={bodyTestId} className="divide-y divide-slate-100 dark:divide-navy-700">
        {rows.map((r, i) => {
          const p = rowProps?.(r) ?? {};
          return (
            <tr
              key={rowKey(r, i)}
              id={p.id}
              data-testid={p.testId}
              onClick={p.onClick}
              className={`${p.onClick ? 'cursor-pointer' : ''} ${p.selected ? 'bg-brand-50/60 dark:bg-brand-500/10' : 'hover:bg-slate-50 dark:hover:bg-navy-700/40'} ${p.className ?? ''}`}
            >
              {cols.map((c) => (
                <td key={c.key} className={`${pad} ${c.align === 'right' ? 'text-right' : ''} ${c.hideBelow ? HIDE[c.hideBelow] : ''} ${c.className ?? ''}`}>
                  {c.cell(r)}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );

  const box = scrolls ? (
    // A table wider than its place scrolls in a named region the keyboard can reach (modern-web-guidance "responsive-table").
    <div role="region" aria-label={label} tabIndex={0} className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400">
      {table}
    </div>
  ) : (
    table
  );

  return (
    <div ref={boxRef} className={className} data-testid={testId} style={minHeight ? { minHeight } : undefined}>
      {/* The table first, then the cards: only one is shown, and the page reads the table's rows first. */}
      <div className={cards ? SWITCH[cards.below].table : undefined}>{box}</div>
      {cards && (
        <ul ref={cards.ref} aria-label={label} className={`${cards.divided === false ? '' : 'divide-y divide-slate-100 dark:divide-navy-700'} ${SWITCH[cards.below].cards} ${cards.className ?? ''}`}>
          {rows.map((r, i) => (
            <li key={rowKey(r, i)} data-testid={cards.testId ?? rowProps?.(r).testId}>{cards.render(r)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
