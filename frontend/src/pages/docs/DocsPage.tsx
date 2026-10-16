import { DOC_CATEGORIES, DOC_CATEGORY_LABEL, type DocCategory } from '@hbac/contract';
import { BookMarked, BookOpen, ClipboardList, FileText, Info, Loader2, Lock, Pin, Plus, Scale, Search, X, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import * as ui from '../../components/ui/styles';
import { useAuth } from '../../contexts/auth';
import { useDocumentTitle } from '../../hooks/use-document-title';
import { timeAgo } from '../../lib/time-ago';
import { useDocs } from '../../services/queries';
import { countByCategory, filterDocs } from './doc-outline';
import { Spinner } from '../../components/ui/Spinner';

export const CATEGORY_LOOK: Record<DocCategory, { icon: LucideIcon; tint: string }> = {
  process: { icon: BookOpen, tint: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300' },
  form: { icon: ClipboardList, tint: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300' },
  guide: { icon: Info, tint: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  rule: { icon: Scale, tint: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  other: { icon: FileText, tint: 'bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-300' },
};

const isCategory = (s: string | null): s is DocCategory => DOC_CATEGORIES.includes(s as DocCategory);

/** "Tài liệu": the club's processes, forms, guides and rules (Plan S). */
export function DocsPage() {
  useDocumentTitle('Tài liệu');
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const category = isCategory(params.get('category')) ? (params.get('category') as DocCategory) : 'all';
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 250);
    return () => clearTimeout(t);
  }, [text]);

  const { data, isPending, isFetching } = useDocs(q);
  const docs = useMemo(() => data ?? [], [data]);
  const counts = useMemo(() => countByCategory(docs), [docs]);
  const shown = useMemo(() => filterDocs(docs, category), [docs, category]);

  const tab = (key: DocCategory | 'all', label: string) => (
    <button
      key={key}
      type="button"
      role="tab"
      aria-selected={category === key}
      onClick={() => setParams(key === 'all' ? {} : { category: key }, { replace: true })}
      className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
        category === key ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-300 dark:hover:bg-navy-600'
      }`}
    >
      {label}
      <span className={category === key ? 'text-white/80' : 'text-slate-500 dark:text-slate-400'}>{counts[key]}</span>
    </button>
  );

  return (
    <div className={`${ui.page.manage} space-y-4`} data-testid="docs-page">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800 dark:text-slate-100">
          <BookMarked size={20} className="text-brand-700 dark:text-brand-400" /> Tài liệu
        </h2>
        {can('docs.manage') && (
          <Link to="/docs/new" className={ui.button.primarySm}>
            <Plus size={16} /> Tài liệu mới
          </Link>
        )}
      </div>

      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
        <input
          type="text"
          enterKeyHint="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Tìm quy trình, biểu mẫu…"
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

      <div role="tablist" aria-label="Nhóm tài liệu" className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
        {tab('all', 'Tất cả')}
        {DOC_CATEGORIES.map((c) => tab(c, DOC_CATEGORY_LABEL[c]))}
      </div>

      {isPending ? (
        <Spinner />
      ) : shown.length === 0 ? (
        <div className={`${ui.card} py-10 text-center text-sm text-slate-500 dark:text-slate-400`}>
          {q ? `Không có tài liệu nào khớp "${q}"` : 'Chưa có tài liệu nào'}
        </div>
      ) : (
        <ul className={`${ui.card} !p-0 divide-y divide-slate-100 overflow-hidden dark:divide-navy-700`} data-testid="docs-list">
          {shown.map((d) => {
            const look = CATEGORY_LOOK[d.category];
            const Icon = look.icon;
            return (
              <li key={d.id}>
                <Link
                  to={`/docs/${d.slug}`}
                  className="flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none dark:hover:bg-navy-700/40 dark:focus-visible:bg-navy-700/40 sm:px-5"
                >
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${look.tint}`}>
                    <Icon size={17} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate font-semibold text-slate-800 dark:text-slate-100">{d.title}</span>
                      {d.pinned && <Pin size={13} className="shrink-0 fill-current text-brand-700 dark:text-brand-300" aria-label="Đã ghim" />}
                      {d.restricted && <Lock size={13} className="shrink-0 text-amber-500" aria-label="Giới hạn người đọc" />}
                    </span>
                    {d.summary && <span className="mt-0.5 block truncate text-sm text-slate-500 dark:text-slate-400">{d.summary}</span>}
                    <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                      {DOC_CATEGORY_LABEL[d.category]} · cập nhật {timeAgo(d.updatedAt).toLowerCase()}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
