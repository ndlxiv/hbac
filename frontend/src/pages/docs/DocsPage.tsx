import { EmptyState, ErrorState } from '../../components/ui/StatePanel';
import { DOC_CATEGORIES, DOC_CATEGORY_LABEL, type DocCategory } from '@hbac/contract';
import { BookOpen, ChevronRight, ClipboardList, FileText, Info, Loader2, Lock, Pin, Plus, Scale, Search, X, type LucideIcon } from 'lucide-react';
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

  return (
    <div className={`${ui.page.work} space-y-4`} data-testid="docs-page">
      {/* The search and the screen's action on one row; the kinds as pills (as drawn, Plan BD). */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-1 items-center gap-2 sm:max-w-[30rem]">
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

      <FilterPills className="hidden sm:flex" {...categoryFilter} />
      <AppliedFilter allKey={'all' as const} items={categoryFilter.items} value={categoryFilter.value} onChange={categoryFilter.onChange} />

      {isPending ? (
        <Spinner />
      ) : isError && !data ? (
        <ErrorState detail="Chưa tải được danh sách tài liệu." retry={() => void refetch()} />
      ) : shown.length === 0 ? (
        q || category !== 'all' ? (
          <EmptyState title="Không tìm thấy tài liệu" detail="Thử bỏ bộ lọc hoặc dùng từ khoá khác."
            action={<button type="button" className={ui.button.secondarySm} onClick={() => { setText(''); setQ(''); setParams({}, { replace: true }); }}>Bỏ lọc</button>} />
        ) : (
          <EmptyState title="Chưa có tài liệu" detail="Tài liệu sẽ hiện ở đây khi người quản lý đăng."
            action={can('docs.manage') && <Link to="/docs/new" className={ui.button.primary}>Tạo tài liệu</Link>} />
        )
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2 2xl:grid-cols-3" data-testid="docs-list">
        {DOC_CATEGORIES.filter((group) => shown.some((d) => d.category === group)).map((group) => (
          <section key={group} className={`${ui.card} !p-0 overflow-hidden`}>
          <h2 className="px-4 pt-4 font-bold sm:px-5">{DOC_CATEGORY_LABEL[group]}</h2>
          <ul className="divide-y divide-slate-100 dark:divide-navy-700">
          {shown.filter((d) => d.category === group).map((d) => {
            const look = CATEGORY_LOOK[d.category];
            const Icon = look.icon;
            return (
              <li key={d.id}>
                <Link
                  to={`/docs/${d.slug}`}
                  className="flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none dark:hover:bg-navy-700/40 dark:focus-visible:bg-navy-700/40 sm:px-5"
                >
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${look.tint}`}>
                    <Icon size={17} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate font-bold text-slate-800 dark:text-slate-100">{d.title}</span>
                      {d.pinned && <Pin size={13} className="shrink-0 fill-current text-brand-700 dark:text-brand-300" aria-label="Đã ghim" />}
                      {d.restricted && <Lock size={13} className="shrink-0 text-slate-500 dark:text-slate-400" aria-label="Giới hạn người đọc" />}
                    </span>
                    {d.summary && <span className="mt-0.5 block truncate text-sm text-slate-600 dark:text-slate-300">{d.summary}</span>}
                    <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                      {DOC_CATEGORY_LABEL[d.category]}, cập nhật {updatedAgo(d.updatedAt)}
                    </span>
                  </span>
                  <ChevronRight size={16} aria-hidden className="mt-2.5 shrink-0 text-slate-400" />
                </Link>
              </li>
            );
          })}
          </ul>
          </section>
        ))}
        </div>
      )}
    </div>
  );
}
