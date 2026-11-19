import { DOC_CATEGORIES, DOC_CATEGORY_LABEL, friendlyError, type Doc, type DocCategory, type DocInput, type DocLink, type RoleSummary } from '@hbac/contract';
import { ArrowLeft, Loader2, Plus, Trash2 } from 'lucide-react';
import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import * as ui from '../../components/ui/styles';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useDocumentTitle } from '../../hooks/use-document-title';
import { useDeleteDoc, useDoc, useRoles, useSaveDoc } from '../../services/queries';
import { DocMarkdown } from './DocMarkdown';
import { MoreMenu } from '../../components/ui/MoreMenu';
import { MarkdownToolbar, markdownShortcut, useMarkdownApply } from '../../components/MarkdownToolbar';
import { Tabs } from '../../components/ui/Tabs';
import { useLeaveGuard } from '../../hooks/use-leave-guard';
import { useMediaQuery } from '../../hooks/use-media-query';
import { Spinner } from '../../components/ui/Spinner';

const CHIP = 'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm text-slate-700 transition-colors dark:text-slate-200';
const ON = 'border-brand-300 bg-brand-50 dark:border-brand-500/40 dark:bg-brand-500/10';
const OFF = 'border-slate-200 dark:border-navy-700';

const flip = (ids: number[], id: number) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

/** Role chips. A role holding a permission you lack cannot be added or removed (the server refuses it too). */
function RoleChips({ roles, value, onChange, guarded, testId }: {
  roles: RoleSummary[];
  value: number[];
  onChange: (ids: number[]) => void;
  guarded: (r: RoleSummary) => boolean;
  testId: string;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2" data-testid={testId}>
      {roles.map((r) => {
        const locked = guarded(r);
        return (
          <label
            key={r.id}
            className={`${CHIP} ${value.includes(r.id) ? ON : OFF} ${locked ? 'cursor-not-allowed opacity-60' : ''}`}
            title={locked ? 'Bạn thiếu quyền của vai trò này' : undefined}
          >
            <input type="checkbox" checked={value.includes(r.id)} disabled={locked} onChange={() => onChange(flip(value, r.id))} />
            <span className="flex-1">{r.name}</span>
            <span className="text-xs text-slate-500 dark:text-slate-400">{r.memberCount} người</span>
          </label>
        );
      })}
    </div>
  );
}

function Form({ doc }: { doc: Doc | null }) {
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const { member, can } = useAuth();
  const manage = can('docs.manage');
  const { data: allRoles } = useRoles();
  const save = useSaveDoc();
  const remove = useDeleteDoc();

  const [title, setTitle] = useState(doc?.title ?? '');
  const [category, setCategory] = useState<DocCategory>(doc?.category ?? 'process');
  const [summary, setSummary] = useState(doc?.summary ?? '');
  const [body, setBody] = useState(doc?.body ?? '');
  const [links, setLinks] = useState<DocLink[]>(doc?.links ?? []);
  const [pinned, setPinned] = useState(doc?.pinned ?? false);
  const [editorRoleIds, setEditorRoleIds] = useState<number[]>(doc?.editorRoleIds ?? []);
  const [readerRoleIds, setReaderRoleIds] = useState<number[]>(doc?.readerRoleIds ?? []);
  const [limited, setLimited] = useState((doc?.readerRoleIds.length ?? 0) > 0);
  // A phone writes or looks, one at a time; from lg the preview stands beside what is written, live.
  const [pane, setPane] = useState<'write' | 'preview'>('write');
  const wide = useMediaQuery('(min-width: 1024px)');
  // Typing stays quick in a long document: the preview catches up when the keys rest.
  const shownBody = useDeferredValue(body);
  const bodyArea = useRef<HTMLTextAreaElement>(null);
  const { apply } = useMarkdownApply(bodyArea, body, setBody);

  // What was there when the screen opened, to tell whether anything would be lost.
  const [start] = useState(() => JSON.stringify({ title, category, summary, body, links, pinned, editorRoleIds, readerRoleIds, limited }));
  const dirty = useMemo(
    () => JSON.stringify({ title, category, summary, body, links, pinned, editorRoleIds, readerRoleIds, limited }) !== start,
    [title, category, summary, body, links, pinned, editorRoleIds, readerRoleIds, limited, start],
  );
  const leave = useLeaveGuard(dirty);

  // The system role reads and edits everything already; offering it would change nothing.
  const roles = (allRoles ?? []).filter((r) => !r.isSystem);
  const lacks = (r: RoleSummary) => r.permissions.some((p) => !member?.permissions.includes(p));
  const setLink = (i: number, patch: Partial<DocLink>) => setLinks((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLinks = links.map((l) => ({ url: l.url.trim(), title: l.title.trim() })).filter((l) => l.url);
    if (cleanLinks.some((l) => !l.url.startsWith('https://'))) return toast.error('Link phải bắt đầu bằng https://');
    if (limited && readerRoleIds.length === 0) return toast.error('Chọn ít nhất một vai trò được đọc');
    const data: DocInput = {
      title, category, summary, body, links: cleanLinks, pinned, editorRoleIds, readerRoleIds: limited ? readerRoleIds : [],
    };
    try {
      const saved = await save.mutateAsync({ id: doc?.id ?? null, data });
      toast.success(doc ? 'Đã lưu tài liệu' : 'Đã tạo tài liệu');
      leave.allow();
      navigate(`/docs/${saved.slug}`, { replace: true });
    } catch (err) {
      if (!handleAuthError(err)) toast.error(friendlyError(err));
    }
  };

  const del = async () => {
    if (!doc || !(await confirm(`Xoá "${doc.title}"? Không khôi phục được.`, { title: 'Xoá tài liệu', confirmText: 'Xoá', danger: true }))) return;
    try {
      await remove.mutateAsync(doc.id);
      toast.success('Đã xoá tài liệu');
      leave.allow();
      navigate('/docs', { replace: true });
    } catch (err) {
      if (!handleAuthError(err)) toast.error(friendlyError(err));
    }
  };

  return (
    <form onSubmit={submit} className={`${ui.page.manage} space-y-4`} data-testid="doc-editor">
      <div className="flex items-center justify-between gap-2">
        <Link
          to={doc ? `/docs/${doc.slug}` : '/docs'}
          className="-my-2 inline-flex min-w-0 items-center gap-1.5 py-2 text-sm font-semibold text-slate-500 hover:text-brand-600 dark:text-slate-400"
        >
          <ArrowLeft size={15} className="shrink-0" /> <span className="truncate">{doc ? doc.title : 'Tài liệu'}</span>
        </Link>
        {/* Deleting is not beside saving (ui-conventions: a destructive action goes in the ⋯ menu). */}
        {doc?.canManage && <MoreMenu label="Thao tác với tài liệu" items={[{ label: 'Xoá tài liệu', icon: Trash2, onClick: () => void del(), danger: true, disabled: remove.isPending }]} />}
      </div>

      <section className={`${ui.card} space-y-4`}>
        <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">{doc ? 'Sửa tài liệu' : 'Tài liệu mới'}</h2>
        <div>
          <label htmlFor="doc-title" className={ui.label}>Tiêu đề</label>
          <input id="doc-title" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} placeholder="Quy trình mượn phòng" className={ui.field} />
        </div>
        <div>
          <p className={ui.label}>Nhóm</p>
          <div role="radiogroup" aria-label="Nhóm" className="flex flex-wrap gap-1.5">
            {DOC_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={category === c}
                onClick={() => setCategory(c)}
                className={`min-h-9 rounded-lg px-3 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
                  category === c ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-300 dark:hover:bg-navy-600'
                }`}
              >
                {DOC_CATEGORY_LABEL[c]}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label htmlFor="doc-summary" className={ui.label}>Tóm tắt</label>
          <input id="doc-summary" value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={300} className={ui.field} />
        </div>
      </section>

      <section className={`${ui.card} space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="doc-body" className={ui.label}>Nội dung (Markdown)</label>
        </div>
        {(wide || pane === 'write') && <MarkdownToolbar apply={apply} />}
        {!wide && (
          <Tabs stretch label="Soạn hoặc xem trước" value={pane} onChange={setPane} items={[{ key: 'write', label: 'Soạn' }, { key: 'preview', label: 'Xem trước' }]} />
        )}
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          {(wide || pane === 'write') && (
            <textarea
              ref={bodyArea}
              id="doc-body"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              onKeyDown={(e) => markdownShortcut(e, apply)}
              rows={16}
              maxLength={50_000}
              placeholder={'## Các bước\n1. …\n2. …\n\n## Lưu ý\n- [ ] …'}
              // Grows with what is written, up to most of the screen (field-sizing; elsewhere 16 rows that scroll).
              className={`${ui.field} min-h-[16rem] max-h-[70vh] font-mono text-[13px] leading-relaxed [field-sizing:content]`}
            />
          )}
          {(wide || pane === 'preview') && (
            <div className="min-h-[16rem] rounded-xl border border-slate-100 p-4 lg:sticky lg:top-4 lg:max-h-[70vh] lg:overflow-y-auto dark:border-navy-700" data-testid="doc-preview" aria-label="Xem trước">
              {shownBody.trim() ? <DocMarkdown body={shownBody} /> : <p className="text-sm text-slate-500 dark:text-slate-400">Chưa có nội dung</p>}
            </div>
          )}
        </div>
      </section>

      <section className={`${ui.card} space-y-2`}>
        <p className={ui.label}>Biểu mẫu và link (Form, Doc, Sheet, Drive)</p>
        {links.map((l, i) => (
          <div key={i} className="grid grid-cols-[1fr_auto] gap-2 rounded-xl border border-slate-100 p-2 dark:border-navy-700 sm:grid-cols-[1fr_12rem_auto]">
            <input
              value={l.url}
              onChange={(e) => setLink(i, { url: e.target.value })}
              placeholder="https://forms.gle/…"
              aria-label={`Link ${i + 1}`}
              inputMode="url"
              className={`${ui.field} col-span-2 sm:col-span-1`}
            />
            <input value={l.title} onChange={(e) => setLink(i, { title: e.target.value })} placeholder="Tên (tuỳ chọn)" aria-label={`Tên link ${i + 1}`} maxLength={120} className={ui.field} />
            <button type="button" onClick={() => setLinks((ls) => ls.filter((_, j) => j !== i))} aria-label={`Xoá link ${i + 1}`} className={ui.iconButton}>
              <Trash2 size={16} />
            </button>
          </div>
        ))}
        {links.length < 10 && (
          <button
            type="button"
            onClick={() => setLinks((ls) => [...ls, { url: '', title: '' }])}
            className="-my-1 inline-flex items-center gap-1 py-1 text-sm font-bold text-brand-700 hover:text-brand-700 dark:text-brand-400"
          >
            <Plus size={15} /> Thêm link
          </button>
        )}
      </section>

      {manage && (
        <section className={`${ui.card} space-y-4`}>
          <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
            <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} /> Ghim lên đầu danh sách
          </label>
          <div className="space-y-2">
            <p className={ui.label}>Vai trò được sửa (ngoài người có quyền Quản lý tài liệu)</p>
            <RoleChips roles={roles} value={editorRoleIds} onChange={setEditorRoleIds} guarded={lacks} testId="doc-editor-roles" />
          </div>
          <div className="space-y-2">
            <p className={ui.label}>Ai được đọc</p>
            <div role="radiogroup" aria-label="Ai được đọc" className="flex flex-wrap gap-2">
              {([
                [false, 'Mọi thành viên'],
                [true, 'Chỉ một số vai trò'],
              ] as const).map(([v, text]) => (
                <label key={text} className={`${CHIP} ${limited === v ? ON : OFF}`}>
                  <input type="radio" name="doc-readers" checked={limited === v} onChange={() => setLimited(v)} /> {text}
                </label>
              ))}
            </div>
            {limited && <RoleChips roles={roles} value={readerRoleIds} onChange={setReaderRoleIds} guarded={() => false} testId="doc-reader-roles" />}
          </div>
        </section>
      )}

      {/* Saving is always in reach, however long the document (as the campaign and article editors). */}
      <div className="sticky bottom-0 z-20 -mx-4 border-t border-slate-200 bg-white/95 px-4 pb-safe backdrop-blur md:-mx-8 md:px-8 dark:border-navy-700 dark:bg-navy-900/95" data-testid="doc-editor-bar">
        <div className="flex flex-wrap items-center gap-2 py-3">
          <p className="min-w-0 flex-1 text-sm text-slate-600 dark:text-slate-300" role="status">
            {dirty ? 'Có thay đổi chưa lưu' : doc ? 'Chưa thay đổi gì' : 'Tài liệu mới'}
          </p>
          <Link to={doc ? `/docs/${doc.slug}` : '/docs'} className={ui.button.secondary}>Huỷ</Link>
          <button type="submit" disabled={save.isPending || !title.trim() || (doc !== null && !dirty)} className={ui.button.primary}>
            {save.isPending && <Loader2 size={16} className="animate-spin" />} {doc ? 'Lưu' : 'Tạo tài liệu'}
          </button>
        </div>
      </div>
    </form>
  );
}

/** /docs/new (docs.manage) and /docs/:slug/edit (docs.manage or an editor role of that document). */
export function DocEditor() {
  const { slug } = useParams();
  const { data: doc, isPending, isError } = useDoc(slug);
  useDocumentTitle(`${slug ? 'Sửa tài liệu' : 'Tài liệu mới'} | HBAC Hub`);
  if (!slug) return <Form doc={null} />;
  if (isPending) return <Spinner area="page" />;
  if (isError || !doc || !doc.canEdit) {
    return <div className={`${ui.card} mx-auto max-w-3xl py-10 text-center text-sm text-slate-500 dark:text-slate-400`}>Không tìm thấy tài liệu, hoặc bạn không được sửa tài liệu này.</div>;
  }
  return <Form key={doc.id} doc={doc} />;
}
