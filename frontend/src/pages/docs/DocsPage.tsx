import { EmptyState, ErrorState } from '../../components/ui/StatePanel';
import { DOC_CATEGORIES, DOC_CATEGORY_LABEL, type DocCategory } from '@hbac/contract';
import { BookOpen, ChevronRight, ClipboardList, FileText, Info, Library, Loader2, Lock, Pin, Plus, Scale, Search, X, type LucideIcon } from 'lucide-react';
import { updatedAgo } from './doc-time';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AppliedFilter, FilterButton } from '../../components/ui/PhoneFilter';
import * as ui from '../../components/ui/styles';
import { FilterPills } from '../../components/ui/FilterPills';
import { useAuth } from '../../contexts/auth';
import { useDocs } from '../../services/queries';
import { countByCategory, filterDocs } from './doc-outline';
import { Spinner } from '../../components/ui/Spinner';

export const CATEGORY_LOOK: Record<DocCategory, { icon: LucideIcon; tint: string }> = {
  process: { icon: BookOpen, tint: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300' },
  form: { icon: ClipboardList, tint: 'bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300' },
  guide: { icon: Info, tint: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  rule: { icon: Scale, tint: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  other: { icon: FileText, tint: 'bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-300' },
};

const isCategory = (s: string | null): s is DocCategory => DOC_CATEGORIES.includes(s as DocCategory);

/** "Tài liệu": the club's processes, forms, guides and rules (Plan S). */
export function DocsPage() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const category = isCategory(params.get('category')) ? (params.get('category') as DocCategory) : 'all';
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 250);
    return () => clearTimeout(t);
  }, [text]);

  const { data, isPending, isFetching, isError, refetch } = useDocs(q);
  const docs = useMemo(() => data ?? [], [data]);
  const counts = useMemo(() => countByCategory(docs), [docs]);
  const shown = useMemo(() => filterDocs(docs, category), [docs, category]);

  const categoryFilter = {
    label: 'Nhóm tài liệu',
    value: category as DocCategory | 'all',
    onChange: (k: DocCategory | 'all') => setParams(k === 'all' ? {} : { category: k }, { replace: true }),
    items: [{ key: 'all' as const, label: 'Tất cả', count: counts.all }, ...DOC_CATEGORIES.map((c) => ({ key: c as DocCategory | 'all', label: DOC_CATEGORY_LABEL[c], count: counts[c] }))] as Array<{ key: DocCategory | 'all'; label: string; count: number }>,
  };

  const searching = q !== '' || category !== 'all';
  const pinned = searching ? [] : docs.filter((d) => d.pinned);
  const listed = searching ? shown : shown.filter((d) => !d.pinned);
  const clear = () => { setText(''); setQ(''); setParams({}, { replace: true }); };

  // A docs hub (28/11/2026, after developers.cloudflare.com and Notion's wiki): the same one surface as a document,
  // the groups down its left with their counts, what is pinned first as cards, then every document one per line with
  // its group and when it changed. A phone keeps the search, the filter button and the list.
  return (
    <div className="grid items-start rounded-2xl border border-slate-200 bg-white lg:grid-cols-[15rem_minmax(0,1fr)] dark:border-navy-700 dark:bg-navy-800" data-testid="docs-page">
      <aside aria-label="Nhóm tài liệu" className="sticky top-0 hidden max-h-[calc(100dvh-4rem)] self-start overflow-y-auto border-r border-slate-100 p-4 lg:block dark:border-navy-700">
        <p className="mb-2 px-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Nhóm</p>
        <nav className="space-y-0.5">
          {categoryFilter.items.map((item) => {
            const look = item.key === 'all' ? null : CATEGORY_LOOK[item.key];
            const Icon = look?.icon ?? Library;
            const on = item.key === category;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => categoryFilter.onChange(item.key)}
                aria-current={on ? 'page' : undefined}
                className={`flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
                  on ? 'bg-brand-50 font-semibold text-brand-800 dark:bg-brand-500/15 dark:text-brand-200' : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-navy-700/60'
                }`}
              >
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${look?.tint ?? 'bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-300'}`}><Icon size={15} aria-hidden /></span>
                <span className="flex-1">{item.label}</span>
                <span className="text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">{item.count}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      <div className="min-w-0 space-y-5 p-4 sm:p-6 lg:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex flex-1 items-center gap-2 sm:max-w-xl">
            <div className="relative min-w-0 flex-1">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
              <input
                type="text"
                enterKeyHint="search"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Tìm quy trình, biểu mẫu"
                aria-label="Tìm tài liệu"
                className={`${ui.field} pl-9 pr-9`}
              />
              {isFetching && q ? (
                <Loader2 size={16} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-slate-500 dark:text-slate-400" />
              ) : (
                text && (
                  <button type="button" onClick={() => setText('')} aria-label="Xoá tìm kiếm" className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-600">
                    <X size={15} />
                  </button>
                )
              )}
            </div>
            <FilterButton allKey={'all' as const} {...categoryFilter} />
          </div>
          {/* On a phone the bar's "+" writes one (Plan BY). */}
          {can('docs.manage') && (
            <Link to="/docs/new" className={`${ui.button.primary} hidden sm:ml-auto md:inline-flex`}>
              <Plus size={16} /> Tài liệu mới
            </Link>
          )}
        </div>

        {/* Between a phone and the column of groups, the pills. */}
        <div className="lg:hidden"><FilterPills className="hidden sm:flex" {...categoryFilter} /></div>
        <AppliedFilter allKey={'all' as const} items={categoryFilter.items} value={categoryFilter.value} onChange={categoryFilter.onChange} />

        {isPending ? (
          <Spinner />
        ) : isError && !data ? (
          <ErrorState detail="Chưa tải được danh sách tài liệu." retry={() => void refetch()} />
        ) : shown.length === 0 ? (
          searching ? (
            <EmptyState title="Không tìm thấy tài liệu" detail="Thử bỏ bộ lọc hoặc dùng từ khoá khác."
              action={<button type="button" className={ui.button.secondarySm} onClick={clear}>Bỏ lọc</button>} />
          ) : (
            <EmptyState title="Chưa có tài liệu"
              action={can('docs.manage') && <Link to="/docs/new" className={ui.button.primary}>Tạo tài liệu</Link>} />
          )
        ) : (
          <>
            {pinned.length > 0 && (
              <section aria-labelledby="docs-pinned" className="space-y-3">
                <h2 id="docs-pinned" className="flex items-center gap-1.5 text-sm font-bold text-slate-800 dark:text-slate-100">
                  <Pin size={14} aria-hidden className="fill-current text-brand-700 dark:text-brand-300" /> Đã ghim
                </h2>
                <ul className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3" data-testid="docs-pinned">
                  {pinned.map((d) => {
                    const look = CATEGORY_LOOK[d.category];
                    const Icon = look.icon;
                    return (
                      <li key={d.id}>
                        <Link to={`/docs/${d.slug}`} className="group flex h-full flex-col gap-2 rounded-xl border border-slate-200 p-4 transition-colors hover:border-brand-300 hover:bg-brand-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:border-navy-700 dark:hover:border-brand-500/50 dark:hover:bg-brand-500/5 dark:focus-visible:ring-brand-400">
                          <span className="flex items-center gap-2.5">
                            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${look.tint}`}><Icon size={17} aria-hidden /></span>
                            <span className="min-w-0 flex-1 truncate font-bold text-slate-900 group-hover:text-brand-700 dark:text-slate-100 dark:group-hover:text-brand-300">{d.title}</span>
                            {d.restricted && <Lock size={13} className="shrink-0 text-slate-500 dark:text-slate-400" aria-label="Giới hạn người đọc" />}
                          </span>
                          {d.summary && <span className="line-clamp-2 text-sm text-slate-600 dark:text-slate-300">{d.summary}</span>}
                          <span className="mt-auto text-xs text-slate-500 dark:text-slate-400">{DOC_CATEGORY_LABEL[d.category]}, cập nhật {updatedAgo(d.updatedAt)}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {listed.length > 0 && (
              <section aria-labelledby="docs-all" className="space-y-3">
                <h2 id="docs-all" className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  {searching ? `${shown.length} tài liệu` : pinned.length ? 'Tài liệu khác' : 'Tất cả tài liệu'}
                </h2>
                <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-navy-700 dark:border-navy-700" data-testid="docs-list">
                  {listed.map((d) => {
                    const look = CATEGORY_LOOK[d.category];
                    const Icon = look.icon;
                    return (
                      <li key={d.id}>
                        <Link
                          to={`/docs/${d.slug}`}
                          className="group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none md:grid-cols-[auto_minmax(0,1fr)_8rem_8rem_auto] dark:hover:bg-navy-700/40 dark:focus-visible:bg-navy-700/40"
                        >
                          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${look.tint}`}><Icon size={17} aria-hidden /></span>
                          <span className="min-w-0">
                            <span className="flex items-center gap-1.5">
                              <span className="truncate font-semibold text-slate-900 group-hover:text-brand-700 dark:text-slate-100 dark:group-hover:text-brand-300">{d.title}</span>
                              {d.pinned && <Pin size={13} className="shrink-0 fill-current text-brand-700 dark:text-brand-300" aria-label="Đã ghim" />}
                              {d.restricted && <Lock size={13} className="shrink-0 text-slate-500 dark:text-slate-400" aria-label="Giới hạn người đọc" />}
                            </span>
                            {d.summary && <span className="block truncate text-sm text-slate-600 dark:text-slate-300">{d.summary}</span>}
                            <span className="block text-xs text-slate-500 md:hidden dark:text-slate-400">{DOC_CATEGORY_LABEL[d.category]}, cập nhật {updatedAgo(d.updatedAt)}</span>
                          </span>
                          <span className="hidden text-sm text-slate-600 md:block dark:text-slate-300">{DOC_CATEGORY_LABEL[d.category]}</span>
                          <span className="hidden text-right text-xs text-slate-500 md:block dark:text-slate-400">{updatedAgo(d.updatedAt)}</span>
                          <ChevronRight size={16} aria-hidden className="shrink-0 text-slate-400" />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
