import { EmptyState, ErrorState } from '../../components/ui/StatePanel';
import { DOC_CATEGORIES, DOC_CATEGORY_LABEL, type DocCategory } from '@hbac/contract';
import { BookOpen, ChevronRight, ClipboardList, FileText, Info, Library, Loader2, Lock, Pin, Plus, Scale, Search, X, type LucideIcon } from 'lucide-react';
import { updatedAgo } from './doc-time';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AppliedFilter, FilterButton } from '../../components/ui/PhoneFilter';
import * as ui from '../../components/ui/styles';
import { FilterPills } from '../../components/ui/FilterPills';
import { useAuth } from '../../contexts/auth';
import { useDocs } from '../../services/queries';
import { countByCategory, filterDocs } from './doc-outline';
import { PageBar } from '../../components/ui/PageBar';
import { usePaged } from '../../hooks/use-paged';
import { Spinner } from '../../components/ui/Spinner';
import { HUB_BAR, HUB_BODY, HUB_CARD, HUB_FRAME, HUB_HEAD, HUB_LIST, HUB_ROW_HOVER, HubNav, NEUTRAL_TINT } from '../../components/ui/HubNav';

export const CATEGORY_LOOK: Record<DocCategory, { icon: LucideIcon; tint: string }> = {
  process: { icon: BookOpen, tint: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300' },
  form: { icon: ClipboardList, tint: 'bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300' },
  guide: { icon: Info, tint: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  rule: { icon: Scale, tint: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  other: { icon: FileText, tint: NEUTRAL_TINT },
};

const isCategory = (s: string | null): s is DocCategory => DOC_CATEGORIES.includes(s as DocCategory);

/** "Tài liệu": the club's processes, forms, guides and rules (Plan S). */
export function DocsPage() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const category = isCategory(params.get('category')) ? (params.get('category') as DocCategory) : 'all';
  const text = params.get('q') ?? '';
  // The box keeps its own text while typing: a value that comes back from the address on every key can drop a
  // Vietnamese letter being composed (Telex, VNI). The address follows 250 ms after the last key.
  const [input, setInput] = useState(text);
  const written = useRef(text);
  const q = text.trim();
  useEffect(() => {
    if (text !== written.current) {
      written.current = text;
      setInput(text); // Back, Forward or a link changed the address: the box follows.
    }
  }, [text]);
  const updateFilters = (nextText: string, nextCategory: DocCategory | 'all') => {
    const next = new URLSearchParams();
    if (nextText) next.set('q', nextText);
    if (nextCategory !== 'all') next.set('category', nextCategory);
    setParams(next, { replace: true });
  };
  const writeText = (value: string) => {
    written.current = value;
    setParams((prev) => {
      const category = prev.get('category');
      const next = new URLSearchParams();
      if (value) next.set('q', value);
      if (category) next.set('category', category);
      return next;
    }, { replace: true });
  };
  useEffect(() => {
    if (input === written.current) return;
    const timer = setTimeout(() => writeText(input), 250);
    return () => clearTimeout(timer);
    // writeText only reads refs and the setter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input]);
  const readerState = { docsSearch: params.toString() };

  const { data, isPending, isFetching, isError, refetch } = useDocs(q);
  const docs = useMemo(() => data ?? [], [data]);
  const counts = useMemo(() => countByCategory(docs), [docs]);
  const shown = useMemo(() => filterDocs(docs, category), [docs, category]);

  const categoryFilter = {
    label: 'Nhóm tài liệu',
    value: category as DocCategory | 'all',
    onChange: (k: DocCategory | 'all') => updateFilters(text, k),
    items: [{ key: 'all' as const, label: 'Tất cả', count: counts.all }, ...DOC_CATEGORIES.map((c) => ({ key: c as DocCategory | 'all', label: DOC_CATEGORY_LABEL[c], count: counts[c] }))] as Array<{ key: DocCategory | 'all'; label: string; count: number }>,
  };

  const searching = q !== '' || category !== 'all';
  const paged = usePaged(shown, { id: 'docs', fixedSize: 20, rowEstimate: 60 });
  const pinned = !searching && paged.page === 1 ? paged.rows.filter((d) => d.pinned) : [];
  const listed = searching || paged.page > 1 ? paged.rows : paged.rows.filter((d) => !d.pinned);
  const clear = () => { setInput(''); written.current = ''; updateFilters('', 'all'); };

  // A docs hub (28/11/2026, after developers.cloudflare.com and Notion's wiki): the same one surface as a document,
  // the groups down its left with their counts, what is pinned first as cards, then every document one per line with
  // its group and when it changed. A phone keeps the search, the filter button and the list.
  return (
    <div className={HUB_FRAME} data-testid="docs-page">
      <HubNav
        label="Nhóm tài liệu"
        groups={[{
          heading: 'Nhóm',
          value: category,
          onChange: (k) => categoryFilter.onChange(k as DocCategory | 'all'),
          items: categoryFilter.items.map((item) => ({ ...item, icon: item.key === 'all' ? Library : CATEGORY_LOOK[item.key].icon, tint: item.key === 'all' ? NEUTRAL_TINT : CATEGORY_LOOK[item.key].tint })),
        }]}
      />

      <div className={HUB_BODY}>
        {/* The search and the button stay on top while the list scrolls (28/11/2026). */}
        <div className={HUB_BAR}>
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:max-w-xl">
            <div className="relative min-w-0 flex-1">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
              <input
                type="text"
                enterKeyHint="search"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Tìm theo tên hoặc nội dung"
                aria-label="Tìm tài liệu"
                className={`${ui.field} pl-9 pr-9`}
              />
              {isFetching && q ? (
                <Loader2 size={16} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-slate-500 dark:text-slate-400" />
              ) : (
                input && (
                  <button type="button" onClick={() => { setInput(''); writeText(''); }} aria-label="Xoá tìm kiếm" className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-600">
                    <X size={15} />
                  </button>
                )
              )}
            </div>
            <FilterButton allKey={'all' as const} {...categoryFilter} />
          </div>
          {/* On a phone the bar's "+" writes one (Plan BY). */}
          {can('docs.manage') && (
            <Link to="/docs/new" className={`${ui.button.primary} ml-auto hidden md:inline-flex`}>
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
                        <Link to={`/docs/${d.slug}`} state={readerState} className={HUB_CARD}>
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
              <section aria-labelledby="docs-all" className={HUB_LIST}>
                {/* The list's head stays under the search bar while the list scrolls. */}
                <div className={HUB_HEAD}>
                  <h2 id="docs-all" className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    {searching ? `${shown.length} tài liệu` : pinned.length ? 'Tài liệu khác' : 'Tất cả tài liệu'}
                  </h2>
                </div>
                <ul ref={paged.listRef} className="divide-y divide-slate-100 dark:divide-navy-700" data-testid="docs-list">
                  {listed.map((d) => {
                    const look = CATEGORY_LOOK[d.category];
                    const Icon = look.icon;
                    return (
                      <li key={d.id}>
                        <Link
                          to={`/docs/${d.slug}`} state={readerState}
                          className={`group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 focus-visible:bg-slate-50 focus-visible:outline-none sm:px-5 md:grid-cols-[auto_minmax(0,1fr)_8rem_8rem_auto] dark:focus-visible:bg-navy-700/40 ${HUB_ROW_HOVER}`}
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
            <PageBar paged={paged} noun="tài liệu" />
          </>
        )}
      </div>
    </div>
  );
}
