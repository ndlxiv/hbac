import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useId } from 'react';
import { pageItems } from '../../lib/pagination';
import { PAGE_SIZES, parseSize } from '../../lib/paging';
import type { Paged } from '../../hooks/use-paged';
import { Select } from './Select';

const step =
  'grid h-11 min-w-11 place-items-center rounded-lg px-2 text-sm font-semibold tabular-nums transition-colors sm:h-9 sm:min-w-9 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400';

/**
 * The bar under a long list (Plan BK), kept small (Plan BX): a list that fits one page has none. On a
 * phone only "2/6" between two arrows, in the middle, the 44 px buttons with no padding round them; from
 * `sm` the rows per page (10, 20, 50 or 100, `offersPageSize` says when) and numbered pages at the right.
 * Pages are buttons in a labelled nav; the current one says so. What is shown out of how many is read to
 * screen readers only (24/10/2026: the count at the left was taken off the screen; the bar is `relative`
 * so that hidden line stays inside it, see AppLayout's main); `note` is a warning that must stay in view
 * (rows hidden by the filters), shown even with one page.
 */
export function PageBar({ paged, noun, note, className = '' }: { paged: Pick<Paged, 'page' | 'pages' | 'start' | 'end' | 'total' | 'size' | 'picker' | 'setPage' | 'setSize'>; noun: string; note?: React.ReactNode; className?: string }) {
  const { page, pages, start, end, total, size, picker, setPage, setSize } = paged;
  const id = useId();
  if (total === 0 || (pages <= 1 && !picker && !note)) return null;
  return (
    <div className={`relative flex flex-wrap items-center justify-center gap-x-4 border-t border-slate-100 px-4 text-[13px] text-slate-500 sm:justify-end sm:py-1 dark:border-navy-700 dark:text-slate-400 ${className}`}>
      <span aria-live="polite" className="sr-only">
        {pages > 1 ? `Hiện ${start + 1} đến ${end} trên ${total} ${noun}` : `${total} ${noun}`}
      </span>
      {note && <span className="w-full pt-2 text-center sm:mr-auto sm:w-auto sm:pt-0 sm:text-left">{note}</span>}
      <div className="flex items-center gap-3">
        {picker && (
          <label htmlFor={id} className="flex items-center gap-2">
            <span>Số dòng</span>
            <Select
              id={id}
              value={String(size)}
              onChange={(e) => {
                const next = parseSize(e.target.value);
                if (next) setSize(next);
              }}
              className="h-9 rounded-lg border border-slate-200 bg-white pl-3 pr-9 text-[13px] text-slate-700 dark:border-navy-600 dark:bg-navy-800 dark:text-slate-200"
            >
              {PAGE_SIZES.map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </Select>
          </label>
        )}
        {pages > 1 && (
          <nav aria-label="Phân trang" className="flex items-center gap-1">
            <button type="button" onClick={() => setPage(page - 1)} disabled={page <= 1} aria-label="Trang trước" className={`${step} text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-navy-700`}>
              <ChevronLeft size={16} aria-hidden />
            </button>
            <span className="px-1 text-sm font-semibold tabular-nums text-slate-700 sm:hidden dark:text-slate-200">
              {page}/{pages}
            </span>
            <span className="hidden items-center gap-1 sm:flex">
              {pageItems(page, pages, 1).map((it, i) =>
                it === 'gap' ? (
                  <span key={`gap-${i}`} aria-hidden className="px-1 text-slate-500 dark:text-slate-400">…</span>
                ) : (
                  <button
                    key={it}
                    type="button"
                    onClick={() => setPage(it)}
                    aria-current={it === page ? 'page' : undefined}
                    aria-label={`Trang ${it}`}
                    className={`${step} ${it === page ? 'bg-brand-50 text-brand-800 ring-1 ring-brand-200 dark:bg-brand-500/15 dark:text-brand-200 dark:ring-brand-500/40' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-navy-700'}`}
                  >
                    {it}
                  </button>
                ),
              )}
            </span>
            <button type="button" onClick={() => setPage(page + 1)} disabled={page >= pages} aria-label="Trang sau" className={`${step} text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-navy-700`}>
              <ChevronRight size={16} aria-hidden />
            </button>
          </nav>
        )}
      </div>
    </div>
  );
}
