import { ApiError, DOC_CATEGORIES, DOC_CATEGORY_LABEL, fieldOf, friendlyError, type Doc, type DocCategory, type DocInput, type DocLink, type RoleSummary } from '@hbac/contract';
import { ArrowLeft, ChevronLeft, ChevronRight, History, Loader2, Plus, Trash2 } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import * as ui from '../../components/ui/styles';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useFieldErrors } from '../../hooks/use-field-errors';
import { FieldError, FormError } from '../../components/ui/FieldError';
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
import { clearDocDraft, docDraftKey, draftDiffers, readDocDraft, writeDocDraft, type DocDraft } from './doc-draft';

const CHIP = 'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm text-slate-700 transition-colors dark:text-slate-200';
const ON = 'border-brand-300 bg-brand-50 dark:border-brand-500/40 dark:bg-brand-500/10';
const OFF = 'border-slate-200 dark:border-navy-700';

const flip = (ids: number[], id: number) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
const local = (): Storage | null => { try { return window.localStorage; } catch { return null; } };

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

type Part = 'write' | 'info';

/**
 * Writing a document (Plan CE D): the words first, everything about them after. A new one is two steps, Viết (the
 * title and the body over the whole screen, the preview beside it) then Thông tin và quyền (group, summary, form
 * links, who reads, who edits, pinned) where it is created. An existing one opens on what it says, its
 * information and access one tab away. The part is in the address so Back goes back to it. The toolbar stays in
 * reach while scrolling, a phone loses its bottom bar while writing, and what is typed is kept on the device.
 */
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
  const [notifyReaders, setNotifyReaders] = useState(false);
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

  // The part on screen, from the address. A new document cannot show its second step without a title.
  const [params, setParams] = useSearchParams();
  const asked: Part = params.get('part') === 'info' ? 'info' : 'write';
  const part: Part = !doc && asked === 'info' && !title.trim() ? 'write' : asked;
  const goPart = (p: Part) => setParams((prev) => { const q = new URLSearchParams(prev); if (p === 'write') q.delete('part'); else q.set('part', p); return q; });
  // An address asking for the second step too early is put right at once, so typing the title does not jump there.
  useEffect(() => {
    if (part !== asked) setParams((prev) => { const q = new URLSearchParams(prev); q.delete('part'); return q; }, { replace: true });
  }, [part, asked]); // eslint-disable-line react-hooks/exhaustive-deps
  const partTitle = useRef<HTMLHeadingElement>(null);
  const shown = useRef(part);
  useEffect(() => {
    if (shown.current === part) return;
    shown.current = part;
    document.getElementById('main')?.scrollTo({ top: 0 });
    partTitle.current?.focus({ preventScroll: true });
  }, [part]);

  // What was there when the screen opened, to tell whether anything would be lost.
  const [start] = useState(() => JSON.stringify({ title, category, summary, body, links, pinned, notifyReaders, editorRoleIds, readerRoleIds, limited }));
  const dirty = useMemo(
    () => JSON.stringify({ title, category, summary, body, links, pinned, notifyReaders, editorRoleIds, readerRoleIds, limited }) !== start,
    [title, category, summary, body, links, pinned, notifyReaders, editorRoleIds, readerRoleIds, limited, start],
  );
  const leave = useLeaveGuard(dirty);

  // Kept on the device while written; a draft left from before is offered back, never put in by itself.
  const draftKey = docDraftKey(member?.memberId ?? '', doc?.id ?? null);
  const [offer, setOffer] = useState<DocDraft | null>(() => {
    const s = local();
    const d = s ? readDocDraft(s, draftKey) : null;
    return d && draftDiffers(d, { title, category, summary, body, links }) ? d : null;
  });
  useEffect(() => {
    if (!dirty || offer) return;
    const t = window.setTimeout(() => { const s = local(); if (s) writeDocDraft(s, draftKey, { title, category, summary, body, links, at: Date.now() }); }, 800);
    return () => window.clearTimeout(t);
  }, [title, category, summary, body, links, dirty, offer, draftKey]);
  const forgetDraft = () => { const s = local(); if (s) clearDocDraft(s, draftKey); };
  const restore = (d: DocDraft) => {
    setTitle(d.title); setCategory(d.category); setSummary(d.summary); setBody(d.body); setLinks(d.links);
    setOffer(null);
  };

  // The system role reads and edits everything already; offering it would change nothing.
  const roles = (allRoles ?? []).filter((r) => !r.isSystem);
  const lacks = (r: RoleSummary) => r.permissions.some((p) => !member?.permissions.includes(p));
  const setLink = (i: number, patch: Partial<DocLink>) => setLinks((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  // The server names the input a refusal is about (Plan CN 3); title and body are on the Viết part, summary on the other.
  const fe = useFieldErrors({ prefix: 'doc' });
  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    fe.clear();
    const cleanLinks = links.map((l) => ({ url: l.url.trim(), title: l.title.trim() })).filter((l) => l.url);
    // What stops saving is on the information part: say it there.
    if (cleanLinks.some((l) => !l.url.startsWith('https://'))) { goPart('info'); return fe.fail(new ApiError('Liên kết phải bắt đầu bằng https://')); }
    if (limited && readerRoleIds.length === 0) { goPart('info'); return fe.fail(new ApiError('Chọn ít nhất một vai trò được đọc.')); }
    const data: DocInput = {
      title, category, summary, body, links: cleanLinks, pinned, notifyReaders, editorRoleIds, readerRoleIds: limited ? readerRoleIds : [],
    };
    try {
      const saved = await save.mutateAsync({ id: doc?.id ?? null, data });
      forgetDraft();
      toast.success(doc ? 'Đã lưu tài liệu' : 'Đã tạo tài liệu');
      leave.allow();
      navigate(`/docs/${saved.slug}`, { replace: true });
    } catch (err) {
      if (handleAuthError(err)) return;
      const at = { title: 'write', body: 'write', summary: 'info' }[fieldOf(err) ?? ''];
      if (at && at !== part) {
        goPart(at as 'write' | 'info');
        window.setTimeout(() => fe.fail(err), 80);
      } else fe.fail(err);
    }
  };

  const del = async () => {
    if (!doc || !(await confirm(`Xoá "${doc.title}"? Không khôi phục được.`, { title: 'Xoá tài liệu', confirmText: 'Xoá', danger: true }))) return;
    try {
      await remove.mutateAsync(doc.id);
      forgetDraft();
      toast.success('Đã xoá tài liệu');
      leave.allow();
      navigate('/docs', { replace: true });
    } catch (err) {
      if (!handleAuthError(err)) toast.error(friendlyError(err));
    }
  };

  const writePart = (
    <section className="flex min-h-0 flex-1 flex-col gap-3" aria-labelledby="doc-part-title">
      <h2 id="doc-part-title" ref={part === 'write' ? partTitle : undefined} tabIndex={-1} className="sr-only">Viết</h2>
      <input
        {...fe.props('title')}
        value={title}
        onChange={(e) => { setTitle(e.target.value); fe.touch('title'); }}
        required
        maxLength={120}
        placeholder="Tiêu đề tài liệu"
        aria-label="Tiêu đề"
        className="w-full rounded-xl border border-transparent bg-transparent px-1 py-1 text-2xl font-bold text-slate-800 outline-none placeholder:text-slate-500 hover:border-slate-200 focus:border-brand-600 focus:ring-1 focus:ring-brand-600 aria-[invalid=true]:border-rose-600 dark:text-slate-100 dark:placeholder:text-slate-400 dark:hover:border-navy-600 dark:aria-[invalid=true]:border-rose-400"
      />
      <FieldError {...fe.slot('title')} />
      {/* The tools stay in reach however far the body runs. */}
      <div className="sticky top-0 z-10 -mx-1 flex flex-wrap items-center gap-2 bg-slate-50/95 px-1 py-1.5 backdrop-blur dark:bg-navy-950/95">
        {(wide || pane === 'write') && <MarkdownToolbar apply={apply} />}
        {!wide && (
          <Tabs stretch label="Soạn hoặc xem trước" value={pane} onChange={setPane} items={[{ key: 'write', label: 'Soạn' }, { key: 'preview', label: 'Xem trước' }]} />
        )}
      </div>
      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-2">
        {(wide || pane === 'write') && (
          <textarea
            ref={bodyArea}
            {...fe.props('body')}
            value={body}
            onChange={(e) => { setBody(e.target.value); fe.touch('body'); }}
            onKeyDown={(e) => markdownShortcut(e, apply)}
            maxLength={50_000}
            aria-label="Nội dung (Markdown)"
            placeholder={'## Các bước\n1. …\n2. …\n\n## Lưu ý\n- [ ] …'}
            // As tall as the screen leaves it, growing with what is written beyond that.
            className={`${ui.field} min-h-[calc(100dvh-20rem)] font-mono text-[13px] leading-relaxed [field-sizing:content]`}
          />
        )}
        {(wide || pane === 'preview') && (
          <div className="min-h-[calc(100dvh-20rem)] rounded-xl border border-slate-200 bg-white p-5 lg:sticky lg:top-14 lg:max-h-[calc(100dvh-12rem)] lg:overflow-y-auto dark:border-navy-700 dark:bg-navy-800" data-testid="doc-preview" aria-label="Xem trước">
            {title.trim() && <p className="mb-3 text-xl font-bold text-slate-800 dark:text-slate-100">{title}</p>}
            {shownBody.trim() ? <DocMarkdown body={shownBody} /> : <p className="text-sm text-slate-500 dark:text-slate-400">Chưa có nội dung</p>}
          </div>
        )}
      </div>
    </section>
  );

  const infoPart = (
    <section className="mx-auto w-full max-w-3xl space-y-4" aria-labelledby="doc-info-title">
      <div>
        <h2 id="doc-info-title" ref={part === 'info' ? partTitle : undefined} tabIndex={-1} className="text-lg font-bold text-slate-800 outline-none dark:text-slate-100">Thông tin và quyền</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">Nhóm và tóm tắt giúp tìm tài liệu trong danh sách. Liên kết biểu mẫu hiện thành nút ở đầu tài liệu.</p>
      </div>
      <section className={`${ui.card} space-y-4`}>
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
          <input {...fe.props('summary')} value={summary} onChange={(e) => { setSummary(e.target.value); fe.touch('summary'); }} maxLength={300} placeholder="Một câu nói tài liệu này để làm gì" className={ui.field} />
          <FieldError {...fe.slot('summary')} />
        </div>
      </section>

      <section className={`${ui.card} space-y-2`}>
        <p className={ui.label}>Biểu mẫu và liên kết (Form, Doc, Sheet, Drive)</p>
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
            <input value={l.title} onChange={(e) => setLink(i, { title: e.target.value })} placeholder="Tên (tuỳ chọn)" aria-label={`Tên liên kết ${i + 1}`} maxLength={120} className={ui.field} />
            <button type="button" onClick={() => setLinks((ls) => ls.filter((_, j) => j !== i))} aria-label={`Xoá liên kết ${i + 1}`} className={ui.iconButton}>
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
            <Plus size={15} /> Thêm liên kết
          </button>
        )}
      </section>

      {manage ? (
        <section className={`${ui.card} space-y-4`}>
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
          <div className="space-y-2">
            <p className={ui.label}>Vai trò được sửa (ngoài người có quyền Quản lý tài liệu)</p>
            <RoleChips roles={roles} value={editorRoleIds} onChange={setEditorRoleIds} guarded={lacks} testId="doc-editor-roles" />
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
            <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} /> Ghim lên đầu danh sách
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
            <input type="checkbox" checked={pinned || notifyReaders} disabled={pinned} onChange={(e) => setNotifyReaders(e.target.checked)} /> Báo cho người có quyền đọc
          </label>
          {pinned && <p className="text-sm text-slate-500 dark:text-slate-400">Tài liệu được ghim tự động báo cho người đọc khi lưu.</p>}
        </section>
      ) : (
        <p className="text-sm text-slate-500 dark:text-slate-400">Ai được đọc, ai được sửa và ghim do người có quyền Quản lý tài liệu đặt.</p>
      )}
    </section>
  );

  return (
    // At least the screen tall, so the bar sits at its foot and the editor takes what is left.
    <form onSubmit={submit} className={`${ui.page.work} flex min-h-[calc(100dvh-6rem)] flex-col gap-4 md:min-h-[calc(100dvh-7rem)]`} data-testid="doc-editor">
      <FormError id={fe.formErrorId} message={fe.formError} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to={doc ? `/docs/${doc.slug}` : '/docs'}
          className="-my-2 inline-flex min-w-0 items-center gap-1.5 py-2 text-sm font-semibold text-slate-500 hover:text-brand-600 dark:text-slate-400"
        >
          <ArrowLeft size={15} className="shrink-0" /> <span className="truncate">{doc ? doc.title : 'Tài liệu'}</span>
        </Link>
        <div className="flex items-center gap-2">
          {/* A new one: where one is, of two. An existing one: its two parts as tabs. */}
          {doc ? (
            <Tabs label="Phần của tài liệu" value={part} onChange={goPart} className="!inline-flex !w-auto"
              items={[{ key: 'write' as const, label: 'Nội dung' }, { key: 'info' as const, label: 'Thông tin và quyền' }]} />
          ) : (
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-300" data-testid="doc-step">
              Bước {part === 'write' ? 1 : 2}/2: {part === 'write' ? 'Viết' : 'Thông tin và quyền'}
            </p>
          )}
          {/* Deleting is not beside saving (ui-conventions: a destructive action goes in the ⋯ menu). */}
          {doc?.canManage && <MoreMenu label="Thao tác với tài liệu" items={[{ label: 'Xoá tài liệu', icon: Trash2, onClick: () => void del(), danger: true, disabled: remove.isPending }]} />}
        </div>
      </div>

      {offer && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200" data-testid="doc-draft-offer" role="status">
          <History size={16} aria-hidden className="shrink-0" />
          <span className="min-w-0 flex-1">
            Có bản đang viết dở trên máy này, lúc {new Date(offer.at).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}.
          </span>
          <button type="button" onClick={() => restore(offer)} className={ui.button.primarySm}>Mở lại bản đó</button>
          <button type="button" onClick={() => { forgetDraft(); setOffer(null); }} className={ui.button.secondarySm}>Bỏ</button>
        </div>
      )}

      {part === 'write' ? writePart : infoPart}

      {/* Saving is always in reach, however long the document. */}
      <div className="sticky bottom-0 z-20 -mx-4 mt-auto border-t border-slate-200 bg-white/95 px-4 pb-safe backdrop-blur md:-mx-8 md:px-8 dark:border-navy-700 dark:bg-navy-900/95" data-testid="doc-editor-bar">
        <div className="flex flex-wrap items-center gap-2 py-3">
          <p className="min-w-0 basis-full text-xs text-slate-600 sm:basis-auto sm:flex-1 sm:text-sm dark:text-slate-300" role="status">
            {!doc && part === 'write' && !title.trim() ? 'Đặt tiêu đề để đi tiếp' : dirty ? 'Có thay đổi chưa lưu' : doc ? 'Chưa thay đổi gì' : 'Tài liệu mới'}
          </p>
          {doc ? (
            <>
              <Link to={`/docs/${doc.slug}`} className={`${ui.button.secondary} flex-1 sm:flex-none`}>Huỷ</Link>
              <button type="submit" disabled={save.isPending || !title.trim() || !dirty} className={`${ui.button.primary} flex-1 sm:flex-none`}>
                {save.isPending && <Loader2 size={16} className="animate-spin" />} Lưu
              </button>
            </>
          ) : part === 'write' ? (
            <>
              <Link to="/docs" className={`${ui.button.secondary} flex-1 sm:flex-none`}>Huỷ</Link>
              <button type="button" onClick={() => goPart('info')} disabled={!title.trim()} className={`${ui.button.primary} flex-1 sm:flex-none`} data-testid="doc-next">
                Tiếp: Thông tin và quyền <ChevronRight size={16} aria-hidden />
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => goPart('write')} className={`${ui.button.secondary} flex-1 sm:flex-none`} data-testid="doc-back">
                <ChevronLeft size={16} aria-hidden /> Quay lại
              </button>
              <button type="submit" disabled={save.isPending || !title.trim()} className={`${ui.button.primary} flex-1 sm:flex-none`}>
                {save.isPending && <Loader2 size={16} className="animate-spin" />} Tạo tài liệu
              </button>
            </>
          )}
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
