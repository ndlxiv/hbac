import { ApiError, DOC_CATEGORY_LABEL } from '@hbac/contract';
import { ArrowLeft, ChevronDown, ChevronLeft, ChevronRight, Link2, ListTree, Lock, Pencil, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import * as ui from '../../components/ui/styles';
import { useToast } from '../../contexts/toast';
import { useDocumentTitle } from '../../hooks/use-document-title';
import { useMediaQuery } from '../../hooks/use-media-query';
import { copyToClipboard } from '../../lib/format';
import { useDoc, useDocs, useRoles } from '../../services/queries';
import { TaskLinkRow } from '../tasks/TaskBits';
import { DocMarkdown } from './DocMarkdown';
import { outline, type OutlineItem } from './doc-outline';
import { Modal } from '../../components/ui/Modal';
import { ErrorState } from '../../components/ui/StatePanel';
import { Spinner } from '../../components/ui/Spinner';

const vnDate = (iso: string) =>
  new Date(iso).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' });

/**
 * The heading being read: the last one above a line 96 px under the top of the reading area (Plan BF).
 * Told by an IntersectionObserver as a heading crosses that line (Plan CB), where a scroll handler
 * measured every heading at every scroll event and forced a layout each time.
 */
function useReading(items: OutlineItem[]): string | null {
  const [at, setAt] = useState<string | null>(items[0]?.id ?? null);
  useEffect(() => {
    const main = document.querySelector('main');
    if (!main || items.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        // Measured again on each crossing, never kept from earlier ones: a jump (a link in the outline, a fast drag)
        // carries headings past the line without either side seeing them, and the outline stayed on the old one.
        const line = entries[0]?.rootBounds?.top ?? main.getBoundingClientRect().top + 96;
        let current = items[0]!.id;
        for (const i of items) {
          const el = document.getElementById(i.id);
          if (el && el.getBoundingClientRect().top < line) current = i.id;
        }
        setAt(current);
      },
      // The root's top edge moved down to the line: crossing it either way is a change of heading.
      { root: main, rootMargin: '-96px 0px 0px 0px', threshold: 0 },
    );
    for (const i of items) {
      const el = document.getElementById(i.id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [items]);
  return at;
}

/** The outline, as drawn: a line down its left, the heading being read in brand colour. */
function Toc({ items, at }: { items: OutlineItem[]; at?: string | null }) {
  return (
    <nav aria-label="Mục lục" className="text-sm">
      {items.map((i) => {
        const on = i.id === at;
        return (
          <a
            key={i.id}
            href={`#${i.id}`}
            aria-current={on ? 'location' : undefined}
            className={`block border-l-2 py-1.5 pr-2 transition-colors hover:text-slate-900 dark:hover:text-white ${i.level === 3 ? 'pl-6' : 'pl-3'} ${
              on ? 'border-brand-600 font-semibold text-brand-700 dark:border-brand-400 dark:text-brand-300' : 'border-slate-200 font-medium text-slate-600 dark:border-navy-600 dark:text-slate-300'
            }`}
          >
            {i.text}
          </a>
        );
      })}
    </nav>
  );
}

/** One document: its steps, its forms, and who last changed it. */
export function DocPage() {
  const { slug } = useParams();
  const toast = useToast();
  const { hash, state } = useLocation();
  const navigate = useNavigate();
  const docsSearch = typeof state?.docsSearch === 'string' ? state.docsSearch : '';
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const showTree = useMediaQuery('(min-width: 1024px)');
  const { data: docs } = useDocs('');
  const { data: doc, isPending, isError, error, refetch } = useDoc(slug);
  const { data: roles } = useRoles();
  const toc = useMemo(() => outline(doc?.body ?? ''), [doc?.body]);
  const reading = useReading(toc);
  useEffect(() => {
    if (doc && hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [doc, hash]);
  useDocumentTitle(doc ? `${doc.title} | Tài liệu | HBAC` : null);

  const back = (
    <Link to={{ pathname: '/docs', search: docsSearch }} className="-my-2 inline-flex items-center gap-1.5 py-2 text-sm font-semibold text-slate-500 hover:text-brand-600 dark:text-slate-400">
      <ArrowLeft size={15} /> Tài liệu
    </Link>
  );

  if (isPending) return <Spinner area="page" />;
  if (isError || !doc) {
    return (
      <div className={`${ui.page.read} space-y-4`}>
        {back}
        {error instanceof ApiError && error.status === 404
          ? <div className={`${ui.card} py-10 text-center text-sm text-slate-500 dark:text-slate-400`}>Không tìm thấy tài liệu. Mở danh sách để chọn tài liệu khác.</div>
          : <ErrorState detail="Chưa tải được tài liệu này." retry={() => void refetch()} />}
      </div>
    );
  }

  const roleNames = (ids: number[]) => ids.map((id) => roles?.find((r) => r.id === id)?.name).filter(Boolean).join(', ');
  const copyLink = async () =>
    (await copyToClipboard(`${window.location.origin}/docs/${doc.slug}`)) ? toast.success('Đã sao chép liên kết') : toast.error('Không sao chép được');

  const siblings = (docs ?? []).filter((item) => item.category === doc.category);
  const position = siblings.findIndex((item) => item.slug === doc.slug);
  const adjacent = position < 0 ? [] : [siblings[position - 1], siblings[position + 1]];
  const visible = docs ?? [];

  const tree = (
    <div className="space-y-3">
      <form className="relative" role="search" onSubmit={(event) => {
        event.preventDefault();
        const q = search.trim();
        navigate({ pathname: '/docs', search: q ? new URLSearchParams({ q }).toString() : '' });
      }}>
        <button type="submit" aria-label="Tìm tài liệu" className="absolute inset-y-0 right-0 grid w-11 place-items-center text-slate-500 dark:text-slate-400"><Search size={15} aria-hidden /></button>
        <input type="search" className={`${ui.field} pr-11`} aria-label="Tìm tài liệu" placeholder="Tìm tài liệu" value={search} onChange={(event) => setSearch(event.target.value)} />
      </form>
      <nav aria-label="Danh sách tài liệu" className="space-y-1">
        {Object.entries(DOC_CATEGORY_LABEL).map(([category, label]) => {
          const items = visible.filter((item) => item.category === category);
          if (!items.length) return null;
          return (
            <details key={category} open={category === doc.category} className="group">
              <summary className="flex min-h-9 cursor-pointer list-none items-center gap-1.5 rounded-lg px-2 text-[13px] font-bold text-slate-800 hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-navy-700/60 [&::-webkit-details-marker]:hidden">
                <ChevronRight size={15} aria-hidden className="shrink-0 text-slate-500 transition-transform group-open:rotate-90 dark:text-slate-400" />
                <span className="flex-1">{label}</span>
                <span className="text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">{items.length}</span>
              </summary>
              <div className="mb-1 ml-[15px] border-l border-slate-200 pl-2 dark:border-navy-700">
                {items.map((item) => (
                  <Link
                    onClick={() => setDrawerOpen(false)}
                    key={item.slug}
                    to={`/docs/${item.slug}`} state={state}
                    aria-current={item.slug === doc.slug ? 'page' : undefined}
                    className="-ml-[9px] block border-l-2 border-transparent py-1.5 pl-3 pr-2 text-sm leading-5 text-slate-600 hover:text-slate-900 aria-[current=page]:border-brand-600 aria-[current=page]:font-semibold aria-[current=page]:text-brand-700 dark:text-slate-300 dark:hover:text-white dark:aria-[current=page]:border-brand-400 dark:aria-[current=page]:text-brand-300"
                  >
                    {item.title}
                  </Link>
                ))}
              </div>
            </details>
          );
        })}
        {docs && !visible.length && <p className="px-2 text-sm text-slate-500 dark:text-slate-400">Không tìm thấy tài liệu.</p>}
      </nav>
    </div>
  );

  // Read like a docs site (28/11/2026, after developers.cloudflare.com): one surface the width of the screen, the tree at
  // its left and the outline at its right sticking while the words scroll, the words at a readable width between them.
  // On smaller screens, the outline folds above the article and the tree opens from a button.
  return (
    <div className="min-w-0 space-y-3" data-testid="doc-page">
      {/* The trail stays at the top while the words scroll (28/11/2026), on the page's own colour so nothing shows
          through; the tree and the outline stick just under it. */}
      <div className="sticky top-0 z-20 -mx-4 -mt-4 flex min-h-12 items-center justify-between gap-2 border-b border-slate-200/70 bg-slate-50/95 px-4 backdrop-blur md:-mx-6 md:-mt-6 md:px-6 dark:border-navy-800 dark:bg-navy-950/95" data-testid="doc-trail">
        <nav aria-label="Đường dẫn tài liệu" className="flex min-w-0 items-center gap-2 text-sm">
          {back}<span aria-hidden className="text-slate-400">/</span>
          <Link to={`/docs?category=${doc.category}`} className="-my-2 shrink-0 py-2 text-slate-600 hover:underline dark:text-slate-300">{DOC_CATEGORY_LABEL[doc.category]}</Link>
          {/* The title is the page's heading just below; on a phone it would only wrap the trail onto a second line. */}
          <span aria-hidden className="hidden text-slate-400 sm:inline">/</span>
          <span aria-current="page" className="hidden truncate text-slate-900 sm:inline dark:text-slate-100">{doc.title}</span>
        </nav>
        {!showTree && (
          <button type="button" onClick={() => setDrawerOpen(true)} aria-label="Danh sách tài liệu" className={`${ui.iconButton} shrink-0`}>
            <ListTree size={18} aria-hidden />
          </button>
        )}
      </div>
      {!showTree && drawerOpen && (
        <Modal open label="Danh sách tài liệu" onClose={() => setDrawerOpen(false)} size="form"
          className="!my-0 !ml-0 !h-app !max-h-none !w-[min(22rem,100%)] !rounded-none">
          <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-4 py-2 dark:border-navy-700">
            <h2 className="font-semibold">Danh sách tài liệu</h2>
            <button type="button" aria-label="Đóng danh sách" className={ui.iconButton} onClick={() => setDrawerOpen(false)}><X size={18} /></button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">{tree}</div>
        </Modal>
      )}
      <div className={`grid items-start rounded-2xl border border-slate-200 bg-white lg:grid-cols-[13rem_minmax(0,1fr)] dark:border-navy-700 dark:bg-navy-800 ${toc.length ? '2xl:grid-cols-[15rem_minmax(0,1fr)_13rem]' : ''}`}>
        {showTree && (
          <aside aria-label="Cây tài liệu" className="sticky top-12 max-h-[calc(100dvh-7rem)] min-w-0 self-start overflow-y-auto border-r border-slate-100 p-4 dark:border-navy-700">
            {tree}
          </aside>
        )}
        <article className="min-w-0 px-4 py-6 sm:px-8 2xl:px-10 lg:py-10">
          <div className="mx-auto max-w-3xl space-y-6">
            <header className="space-y-3">
              {/* The tags at the left, the page's two actions as icons at the top right (28/11/2026). */}
              <div className="flex items-start justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 pt-1.5 text-xs font-bold">
                <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">{DOC_CATEGORY_LABEL[doc.category]}</span>
                {doc.pinned && <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600 dark:bg-navy-700 dark:text-slate-300">Đã ghim</span>}
                {doc.restricted && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" title="Chỉ các vai trò này đọc được">
                    <Lock size={12} /> {roleNames(doc.readerRoleIds) || 'Giới hạn người đọc'}
                  </span>
                )}
              </div>
              <div className="-mr-2 -mt-1 flex shrink-0 gap-1">
                <button type="button" onClick={copyLink} aria-label="Sao chép liên kết" title="Sao chép liên kết" className={ui.iconButton}>
                  <Link2 size={18} aria-hidden />
                </button>
                {doc.canEdit && (
                  <Link to={`/docs/${doc.slug}/edit`} aria-label="Sửa" title="Sửa" className={ui.iconButton}>
                    <Pencil size={18} aria-hidden />
                  </Link>
                )}
              </div>
              </div>
              <h2 className="break-words text-[26px] font-extrabold leading-tight text-slate-900 sm:text-[32px] dark:text-white">{doc.title}</h2>
              {doc.summary && <p className="text-base leading-7 text-slate-600 dark:text-slate-300">{doc.summary}</p>}
            </header>

            {toc.length > 0 && (
              <details className="group rounded-xl border border-slate-200 2xl:hidden dark:border-navy-700">
                {/* A control that looks like one: a full-height row with a chevron that turns. */}
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 text-sm font-bold text-slate-700 dark:text-slate-200 [&::-webkit-details-marker]:hidden">
                  <ListTree size={16} className="text-brand-700 dark:text-brand-300" aria-hidden /> Mục lục
                  <ChevronDown size={18} className="ml-auto text-slate-500 transition-transform group-open:rotate-180 dark:text-slate-400" aria-hidden />
                </summary>
                <div className="px-4 pb-3">
                  <Toc items={toc} />
                </div>
              </details>
            )}

            {doc.links.length > 0 && (
              <section className="space-y-2" data-testid="doc-links">
                <p className={ui.sectionTitle}>Biểu mẫu và liên kết</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {doc.links.map((l, i) => (
                    <TaskLinkRow key={i} link={l} />
                  ))}
                </div>
              </section>
            )}

            {doc.body && <DocMarkdown body={doc.body} />}

            <p className="border-t border-slate-100 pt-4 text-[13px] text-slate-500 dark:border-navy-700 dark:text-slate-400" data-testid="doc-updated">
              Cập nhật {vnDate(doc.updatedAt)} bởi {doc.updatedByName}
            </p>

            {adjacent.some(Boolean) && (
              <nav aria-label="Tài liệu cùng nhóm" className="grid gap-3 sm:grid-cols-2">
                {adjacent.map((item, index) => item ? (
                  <Link key={item.slug} to={`/docs/${item.slug}`} state={state} className={`group flex flex-col gap-0.5 rounded-xl border border-slate-200 px-4 py-3 hover:border-brand-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:border-navy-700 dark:hover:border-brand-500/50 ${index === 1 ? 'sm:col-start-2 sm:items-end sm:text-right' : ''}`}>
                    <span className="flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {index === 0 && <ChevronLeft size={14} aria-hidden />}{index === 0 ? 'Trước' : 'Tiếp theo'}{index === 1 && <ChevronRight size={14} aria-hidden />}
                    </span>
                    <span className="text-sm font-semibold text-brand-700 group-hover:underline dark:text-brand-300">{item.title}</span>
                  </Link>
                ) : null)}
              </nav>
            )}
          </div>
        </article>

        {toc.length > 0 && (
          <aside aria-label="Trên trang này" className="sticky top-12 hidden max-h-[calc(100dvh-7rem)] self-start 2xl:block overflow-y-auto border-l border-slate-100 p-4 dark:border-navy-700">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Trên trang này</p>
            <Toc items={toc} at={reading} />
          </aside>
        )}
      </div>
    </div>
  );
}
