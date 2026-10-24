import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useId } from 'react';
import { pageItems } from '../../lib/pagination';
import { PAGE_SIZES, parseSize } from '../../lib/paging';
import type { Paged } from '../../hooks/use-paged';

const step =
  'grid h-11 min-w-11 place-items-center rounded-lg px-2 text-sm font-semibold tabular-nums transition-colors sm:h-9 sm:min-w-9 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400';

/**
 * The bar under a long list (Plan BK), at the right: the rows per page (10, 20, 50 or 100; until picked,
 * a number fixed for the window's size) and the pages, numbered from a tablet up, "2/6" between two arrows
 * on a phone. Pages are buttons in a labelled nav; the current one says so. What is shown out of how many
 * is read to screen readers only (24/10/2026: the count at the left was taken off the screen; the bar is
 * `relative` so that hidden line stays inside it, see AppLayout's main); `note` is a
 * warning that must stay in view (rows hidden by the filters), shown at the left.
 */
export function PageBar({ paged, noun, note, className = '' }: { paged: Paged; noun: string; note?: React.ReactNode; className?: string }) {
  const { page, pages, start, end, total, size, setPage, setSize } = paged;
  const id = useId();
  if (total === 0) return null;
  return (
    <div className={`relative flex flex-wrap items-center justify-end gap-x-4 gap-y-2 border-t border-slate-100 px-4 py-2 text-[13px] text-slate-500 dark:border-navy-700 dark:text-slate-400 ${className}`}>
      <span aria-live="polite" className="sr-only">
        {pages > 1 ? `Hiện ${start + 1} đến ${end} trên ${total} ${noun}` : `${total} ${noun}`}
      </span>
      {note && <span className="mr-auto">{note}</span>}
      <div className="flex items-center gap-3">
        <label htmlFor={id} className="flex items-center gap-2">
          <span className="hidden sm:inline">Số dòng</span>
          <span className="sr-only sm:hidden">Số dòng mỗi trang</span>
          <select
            id={id}
            value={String(size)}
            onChange={(e) => {
              const next = parseSize(e.target.value);
              if (next) setSize(next);
            }}
            className="h-11 rounded-lg border border-slate-200 bg-white pl-3 pr-9 text-[13px] text-slate-700 sm:h-9 dark:border-navy-600 dark:bg-navy-800 dark:text-slate-200"
          >
            {PAGE_SIZES.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </label>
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
