import { DOC_CATEGORY_LABEL } from '@hbac/contract';
import { ArrowLeft, ChevronDown, Link2, ListTree, Lock, Pencil, Pin } from 'lucide-react';
import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import * as ui from '../../components/ui/styles';
import { useToast } from '../../contexts/toast';
import { useDocumentTitle } from '../../hooks/use-document-title';
import { copyToClipboard } from '../../lib/format';
import { useDoc, useRoles } from '../../services/queries';
import { TaskLinkRow } from '../tasks/TaskBits';
import { DocMarkdown } from './DocMarkdown';
import { CATEGORY_LOOK } from './DocsPage';
import { outline, type OutlineItem } from './doc-outline';
import { Spinner } from '../../components/ui/Spinner';

const vnDate = (iso: string) =>
  new Date(iso).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' });

function Toc({ items }: { items: OutlineItem[] }) {
  return (
    <nav aria-label="Mục lục" className="space-y-0.5 text-sm">
      {items.map((i) => (
        <a
          key={i.id}
          href={`#${i.id}`}
          className={`block rounded-lg py-1.5 pr-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-navy-700 dark:hover:text-slate-100 ${
            i.level === 3 ? 'pl-6' : 'pl-3 font-semibold'
          }`}
        >
          {i.text}
        </a>
      ))}
    </nav>
  );
}

/** One document: its steps, its forms, and who last changed it. */
export function DocPage() {
  const { slug } = useParams();
  const toast = useToast();
  const { data: doc, isPending, isError } = useDoc(slug);
  const { data: roles } = useRoles();
  const toc = useMemo(() => outline(doc?.body ?? ''), [doc?.body]);
  useDocumentTitle(doc ? `${doc.title} · Tài liệu · HBAC Hub` : null);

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
        <div className={`${ui.card} py-10 text-center text-sm text-slate-500 dark:text-slate-400`}>Không tìm thấy tài liệu.</div>
      </div>
    );
  }

  const look = CATEGORY_LOOK[doc.category];
  const Icon = look.icon;
  const roleNames = (ids: number[]) => ids.map((id) => roles?.find((r) => r.id === id)?.name).filter(Boolean).join(', ');
  const copyLink = async () =>
    (await copyToClipboard(`${window.location.origin}/docs/${doc.slug}`)) ? toast.success('Đã sao chép link') : toast.error('Không sao chép được');

  return (
    <div className={`${ui.page.manage} space-y-4`} data-testid="doc-page">
      {back}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_15rem]">
        <article className="min-w-0 space-y-4">
          <header className={`${ui.card} space-y-3`}>
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <span className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 ${look.tint}`}>
                <Icon size={13} /> {DOC_CATEGORY_LABEL[doc.category]}
              </span>
              {doc.pinned && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2 py-1 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                  <Pin size={12} /> Đã ghim
                </span>
              )}
              {doc.restricted && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" title="Chỉ các vai trò này đọc được">
                  <Lock size={12} /> {roleNames(doc.readerRoleIds) || 'Giới hạn người đọc'}
                </span>
              )}
            </div>
            <h2 className="text-2xl font-extrabold leading-tight text-slate-900 dark:text-white">{doc.title}</h2>
            {doc.summary && <p className="text-slate-500 dark:text-slate-400">{doc.summary}</p>}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-navy-700">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Cập nhật {vnDate(doc.updatedAt)} bởi {doc.updatedByName}
              </p>
              <div className="flex gap-2">
                <button type="button" onClick={copyLink} className={ui.button.secondarySm}>
                  <Link2 size={15} /> Sao chép link
                </button>
                {doc.canEdit && (
                  <Link to={`/docs/${doc.slug}/edit`} className={ui.button.primarySm}>
                    <Pencil size={15} /> Sửa
                  </Link>
                )}
              </div>
            </div>
          </header>

          {toc.length > 2 && (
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
              <p className={ui.sectionTitle}>Biểu mẫu và link</p>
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
        </article>

        {toc.length > 0 && (
          <aside className="sticky top-4 hidden lg:block">
            <div className={`${ui.card} !p-3`}>
              <p className={`mb-1.5 flex items-center gap-1.5 px-3 ${ui.sectionTitle}`}>
                <ListTree size={13} /> Mục lục
              </p>
              <Toc items={toc} />
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
