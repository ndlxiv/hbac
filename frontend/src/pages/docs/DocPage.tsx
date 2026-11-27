import { ApiError, DOC_CATEGORY_LABEL, foldText } from '@hbac/contract';
import { ArrowLeft, ChevronDown, Link2, ListTree, Lock, Pencil, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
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
    const above = new Map<string, boolean>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) above.set(e.target.id, e.boundingClientRect.top < (e.rootBounds?.top ?? 0));
        let current = items[0]!.id;
        for (const i of items) if (above.get(i.id)) current = i.id;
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
  const { hash } = useLocation();
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const wide = useMediaQuery('(min-width: 1280px)');
  const { data: docs } = useDocs('');
  const { data: doc, isPending, isError, error, refetch } = useDoc(slug);
  const { data: roles } = useRoles();
  const toc = useMemo(() => outline(doc?.body ?? ''), [doc?.body]);
  const reading = useReading(toc);
  useEffect(() => {
    if (doc && hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [doc, hash]);
  useDocumentTitle(doc ? `${doc.title} | Tài liệu | HBAC Hub` : null);

  const back = (
    <Link to="/docs" className="-my-2 inline-flex items-center gap-1.5 py-2 text-sm font-semibold text-slate-500 hover:text-brand-600 dark:text-slate-400">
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
  const visible = (docs ?? []).filter((item) => foldText(item.title).includes(foldText(search.trim())));

  const tree = (
    <div>
      <input className={`${ui.field} mt-3`} aria-label="Tìm tài liệu" value={search} onChange={(event) => setSearch(event.target.value)} />
      <nav aria-label="Danh sách tài liệu" className="mt-3 max-h-[60vh] space-y-2 overflow-y-auto">
        {Object.entries(DOC_CATEGORY_LABEL).map(([category, label]) => {
          const items = visible.filter((item) => item.category === category);
          if (!items.length) return null;
          return (
            <details key={category} open={category === doc.category || Boolean(search)}>
              <summary className="flex min-h-8 cursor-pointer items-center text-sm font-semibold">{label}</summary>
              {items.map((item) => (
                <Link onClick={() => setDrawerOpen(false)} key={item.slug} to={`/docs/${item.slug}`} aria-current={item.slug === doc.slug ? 'page' : undefined} className="block rounded px-2 py-1.5 text-sm aria-[current=page]:bg-brand-50 aria-[current=page]:text-brand-700 dark:aria-[current=page]:bg-navy-700 dark:aria-[current=page]:text-brand-300">
                  {item.title}
                </Link>
              ))}
            </details>
          );
        })}
        {docs && !visible.length && <p className="text-sm">Không tìm thấy tài liệu.</p>}
      </nav>
    </div>
  );

  return (
    <div className={`${ui.page.manage} space-y-4`} data-testid="doc-page">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Đường dẫn tài liệu" className="flex flex-wrap items-center gap-2 text-sm">
          {back}<span aria-hidden>/</span>
          <Link to={`/docs?category=${doc.category}`} className="hover:underline">{DOC_CATEGORY_LABEL[doc.category]}</Link>
          <span aria-hidden>/</span><span aria-current="page">{doc.title}</span>
        </nav>
        {!wide && <button type="button" onClick={() => setDrawerOpen(true)} className={ui.button.secondarySm}><ListTree size={16} /> Danh sách tài liệu</button>}
      </div>
      {!wide && drawerOpen && (
        <Modal open label="Danh sách tài liệu" onClose={() => setDrawerOpen(false)} size="form"
          className="!my-0 !ml-0 !h-app !max-h-none !w-[min(24rem,100%)] !rounded-none">
          <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-4 py-2 dark:border-navy-700">
            <h2 className="font-semibold">Danh sách tài liệu</h2>
            <button type="button" aria-label="Đóng danh sách" className={ui.iconButton} onClick={() => setDrawerOpen(false)}><X size={18} /></button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">{tree}</div>
        </Modal>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_15rem] xl:grid-cols-[13rem_minmax(0,1fr)_15rem]">
        {wide && <aside className={`${ui.card} sticky top-4 min-w-0`}>
          <h2 className="font-semibold">Danh sách tài liệu</h2>
          {tree}
        </aside>}
        <article className="min-w-0 space-y-4">
          <header className={`${ui.card} space-y-3`}>
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">{DOC_CATEGORY_LABEL[doc.category]}</span>
              {doc.pinned && <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600 dark:bg-navy-700 dark:text-slate-300">Đã ghim</span>}
              {doc.restricted && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" title="Chỉ các vai trò này đọc được">
                  <Lock size={12} /> {roleNames(doc.readerRoleIds) || 'Giới hạn người đọc'}
                </span>
              )}
            </div>
            <h2 className="text-[28px] font-extrabold leading-9 text-slate-900 dark:text-white">{doc.title}</h2>
            {doc.summary && <p className="text-slate-600 dark:text-slate-300">{doc.summary}</p>}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-navy-700">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Cập nhật {vnDate(doc.updatedAt)} bởi {doc.updatedByName}
              </p>
              <div className="flex gap-2">
                <button type="button" onClick={copyLink} className={ui.button.secondarySm}>
                  <Link2 size={15} /> Sao chép liên kết
                </button>
                {doc.canEdit && (
                  <Link to={`/docs/${doc.slug}/edit`} className={ui.button.secondarySm}>
                    <Pencil size={15} /> Sửa
                  </Link>
                )}
              </div>
            </div>
          </header>

          {toc.length > 0 && (
            <details className={`${ui.card} group !py-0 lg:hidden`}>
              {/* A control that looks like one: a full-height row with a chevron that turns. */}
              <summary className="-mx-4 flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-2xl px-4 text-sm font-bold text-slate-700 sm:-mx-5 sm:px-5 dark:text-slate-200 [&::-webkit-details-marker]:hidden">
                <ListTree size={16} className="text-brand-700 dark:text-brand-300" aria-hidden /> Mục lục
                <ChevronDown size={18} className="ml-auto text-slate-500 transition-transform group-open:rotate-180 dark:text-slate-400" aria-hidden />
              </summary>
              <div className="pb-3">
                <Toc items={toc} />
              </div>
            </details>
          )}

          {doc.links.length > 0 && (
            <section className={`${ui.card} space-y-2`} data-testid="doc-links">
              <p className={ui.sectionTitle}>Biểu mẫu và liên kết</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {doc.links.map((l, i) => (
                  <TaskLinkRow key={i} link={l} />
                ))}
              </div>
            </section>
          )}

          {doc.body && (
            <section className={ui.card}>
              <DocMarkdown body={doc.body} />
            </section>
          )}
          <nav aria-label="Tài liệu cùng nhóm" className="flex flex-wrap justify-between gap-2">
            {adjacent.map((item, index) => item && (
              <Link key={item.slug} to={`/docs/${item.slug}`} className={ui.button.secondarySm}>
                {index === 0 ? 'Trước' : 'Tiếp theo'}: {item.title}
              </Link>
            ))}
          </nav>
        </article>

        {toc.length > 0 ? (
          <aside className="sticky top-4 hidden lg:block">
            <div className={`${ui.card} space-y-2`}>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Mục lục</p>
              <Toc items={toc} at={reading} />
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}
