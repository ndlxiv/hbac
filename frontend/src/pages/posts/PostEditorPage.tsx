import { POST_CATEGORY_LABELS, friendlyError, type AdminPost, type PostCategory, type PostInput } from '@hbac/contract';
import {
  ArrowLeft, Bold, Eye, Heading2, Heading3, ImagePlus, Images, Italic, Link2, List, ListOrdered, Loader2, Pencil, Quote, Send, Trash2, type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import * as ui from '../../components/ui/styles';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { insertAtCursor, markdownImage } from '../../lib/image-upload';
import { link, prefixLines, wrap, type Edit } from '../../lib/markdown-edit';
import { paths } from '../../routes/paths';
import { useCreatePost, usePostForEdit, useSetPostStatus, useUpdatePost } from '../../services/queries';
import { MediaLibrary } from './MediaLibrary';
import { clearDraft, loadDraft, sameDraft, saveDraft, type PostDraft, type SavedDraft } from './post-draft';
import { PostPreview, type PreviewMode } from './PostPreview';
import { useImageUploader } from './use-image-uploader';

const CATEGORIES: PostCategory[] = ['tin-tuc', 'thong-bao', 'su-kien'];
const EXCERPT_MAX = 400;
/** Roughly what Facebook and Zalo show of a description. */
const EXCERPT_SHOWN = 160;

/** Mirrors the server's slugify so the address shown is the one saved. */
function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

const EMPTY: PostDraft = { title: '', slug: '', excerpt: '', body: '', coverUrl: '', category: 'tin-tuc' };
const fromPost = (p: AdminPost): PostDraft => ({ title: p.title, slug: p.slug, excerpt: p.excerpt, body: p.body, coverUrl: p.coverUrl ?? '', category: p.category });
const storage = (): Storage | undefined => {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
};
const clock = (ms: number) => new Date(ms).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });

/** Pictures in a paste or a drop. */
function imagesFrom(list: DataTransferItemList | FileList | null | undefined): File[] {
  if (!list) return [];
  const files: Array<File | null> = list instanceof FileList ? Array.from(list) : Array.from(list).map((it) => (it.kind === 'file' ? it.getAsFile() : null));
  return files.filter((f): f is File => Boolean(f && f.type.startsWith('image/')));
}

function ToolButton({ icon: Icon, label, onClick, disabled }: { icon: LucideIcon; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()} // keep the textarea's selection
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-navy-700 dark:hover:text-white"
    >
      <Icon size={17} />
    </button>
  );
}

/** The editor with the post loaded (or empty for a new one). */
function Editor({ post }: { post: AdminPost | null }) {
  const navigate = useNavigate();
  const { member } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const create = useCreatePost();
  const update = useUpdatePost();
  const setStatus = useSetPostStatus();
  const { upload, busy: uploading } = useImageUploader();

  const postId = post?.id ?? null;
  const [base, setBase] = useState<PostDraft>(() => (post ? fromPost(post) : EMPTY));
  const [draft, setDraft] = useState<PostDraft>(base);
  const [slugTouched, setSlugTouched] = useState(Boolean(post));
  const [tab, setTab] = useState<'edit' | 'preview'>('edit');
  const [mode, setMode] = useState<PreviewMode>('article');
  const [library, setLibrary] = useState<null | 'cover' | 'body'>(null);
  const [localCopy, setLocalCopy] = useState<SavedDraft | null>(() => {
    const d = loadDraft(storage(), postId);
    return d && !sameDraft(d, base) ? d : null;
  });
  const [keptAt, setKeptAt] = useState<number | null>(null);
  const bodyArea = useRef<HTMLTextAreaElement>(null);
  const coverFile = useRef<HTMLInputElement>(null);
  const bodyFile = useRef<HTMLInputElement>(null);

  const dirty = !sameDraft(draft, base);
  const busy = create.isPending || update.isPending || setStatus.isPending;
  const published = post?.status === 'PUBLISHED';
  const set = (patch: Partial<PostDraft>) => setDraft((d) => ({ ...d, ...patch }));

  // Kept on this device a moment after each change; a closed tab loses nothing.
  useEffect(() => {
    if (!dirty || localCopy) return;
    const t = window.setTimeout(() => {
      saveDraft(storage(), postId, draft);
      setKeptAt(Date.now());
    }, 800);
    return () => window.clearTimeout(t);
  }, [draft, dirty, postId, localCopy]);

  // Leaving with unsaved changes asks first (closing the tab too).
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const leave = async () => {
    if (dirty && !(await confirm('Bài có thay đổi chưa lưu lên hệ thống (vẫn còn bản lưu trên máy này). Rời trang?', { title: 'Rời trang soạn bài', confirmText: 'Rời trang' }))) return;
    navigate(paths.posts);
  };

  const onTitle = (v: string) => set(slugTouched ? { title: v } : { title: v, slug: slugify(v) });

  /** Applies a toolbar edit to the body and puts the selection back. */
  const apply = (fn: (text: string, start: number, end: number) => Edit) => {
    const el = bodyArea.current;
    const r = fn(draft.body, el?.selectionStart ?? draft.body.length, el?.selectionEnd ?? draft.body.length);
    set({ body: r.text });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(r.start, r.end);
    });
  };
  const insertImage = (url: string, name: string) =>
    apply((text, start, end) => {
      const r = insertAtCursor(text, start, end, markdownImage(url, name));
      return { text: r.text, start: r.caret, end: r.caret };
    });

  const uploadCover = async (files: FileList | null) => {
    const f = files?.[0];
    if (f) {
      const m = await upload(f);
      if (m) set({ coverUrl: m.url });
    }
    if (coverFile.current) coverFile.current.value = '';
  };
  const uploadIntoBody = async (files: File[]) => {
    for (const f of files) {
      const m = await upload(f);
      if (m) insertImage(m.url, m.originalName || f.name);
    }
    if (bodyFile.current) bodyFile.current.value = '';
  };

  const input = (): PostInput | null => {
    if (!draft.title.trim()) return toast.error('Nhập tiêu đề.'), null;
    if (!draft.body.trim()) return toast.error('Nhập nội dung.'), null;
    return {
      title: draft.title.trim(),
      slug: draft.slug.trim() || slugify(draft.title),
      excerpt: draft.excerpt.trim(),
      body: draft.body,
      category: draft.category,
      ...(draft.coverUrl.trim() ? { coverUrl: draft.coverUrl.trim() } : {}),
    };
  };

  /** Saves to the server; returns the post's id, or null when refused. */
  const save = async (): Promise<number | null> => {
    const data = input();
    if (!data) return null;
    try {
      let id = postId;
      if (id) await update.mutateAsync({ postId: id, data });
      else id = (await create.mutateAsync(data)).id;
      clearDraft(storage(), postId);
      setBase(draft);
      setKeptAt(null);
      if (!postId) navigate(`/posts/${id}/edit`, { replace: true });
      return id;
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
      return null;
    }
  };

  const onSave = async () => {
    if (await save()) toast.success(published ? 'Đã cập nhật bài đang đăng' : 'Đã lưu bản nháp');
  };

  const onPublish = async () => {
    if (!(await confirm(`Đăng bài "${draft.title.trim() || 'chưa có tiêu đề'}"? Bài sẽ hiện công khai trên trang tin tức.`, { title: 'Đăng bài', confirmText: 'Đăng' }))) return;
    const id = await save();
    if (!id) return;
    try {
      await setStatus.mutateAsync({ postId: id, published: true });
      toast.success('Đã đăng bài');
      navigate(paths.posts);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  const preview = useMemo(
    () => ({ ...draft, publishedAt: published ? (post?.publishedAt ?? '') : '', authorName: post?.authorName ?? member?.fullName ?? '' }),
    [draft, published, post, member],
  );

  return (
    <div className="mx-auto max-w-screen-2xl space-y-4" data-testid="post-editor">
      {/* Title bar: where you are, what state the article is in, and the two actions. It stays on top
          while a long article scrolls, so saving never means scrolling back up. */}
      <div className="sticky top-0 z-10 -mx-4 -mt-4 flex flex-wrap items-center gap-2 border-b border-slate-200/70 bg-slate-50/95 px-4 py-3 backdrop-blur dark:border-navy-700/70 dark:bg-navy-950/95 md:-mx-8 md:-mt-6 md:px-8">
        <button type="button" onClick={() => void leave()} aria-label="Về danh sách bài viết" className={ui.iconButton}>
          <ArrowLeft size={18} />
        </button>
        <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">{post ? 'Sửa bài viết' : 'Viết bài mới'}</h2>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${published ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-navy-700 dark:text-slate-300'}`}>
          {published ? 'Đang đăng' : 'Nháp'}
        </span>
        <span className="ml-auto text-xs text-slate-400" aria-live="polite">
          {dirty ? (keptAt ? `Chưa lưu · đã giữ trên máy lúc ${clock(keptAt)}` : 'Chưa lưu') : 'Đã lưu'}
        </span>
        <div className="flex w-full gap-2 sm:w-auto">
          <button type="button" onClick={() => void onSave()} disabled={busy || (!dirty && Boolean(post))} className={`${published ? ui.button.primary : ui.button.secondary} flex-1 sm:flex-none`}>
            {busy && !setStatus.isPending ? <Loader2 size={16} className="animate-spin" /> : null} {published ? 'Cập nhật' : 'Lưu nháp'}
          </button>
          {!published && (
            <button type="button" onClick={() => void onPublish()} disabled={busy} className={`${ui.button.primary} flex-1 sm:flex-none`}>
              {setStatus.isPending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Đăng bài
            </button>
          )}
        </div>
      </div>

      {localCopy && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200" role="status">
          <span className="min-w-0 flex-1">Có bản đang viết dở lưu trên máy này lúc {clock(localCopy.savedAt)}, chưa lưu lên hệ thống.</span>
          <button type="button" className={ui.button.secondarySm} onClick={() => { const { savedAt: _s, ...d } = localCopy; setDraft(d); setSlugTouched(true); setLocalCopy(null); }}>
            Khôi phục
          </button>
          <button type="button" className={ui.button.secondarySm} onClick={() => { clearDraft(storage(), postId); setLocalCopy(null); }}>
            Bỏ
          </button>
        </div>
      )}

      {/* Phones: one column at a time. From lg the two sit side by side. */}
      <div role="tablist" aria-label="Soạn hoặc xem trước" className="flex gap-1 rounded-xl bg-slate-100 p-1 lg:hidden dark:bg-navy-800">
        {([
          ['edit', 'Soạn', Pencil],
          ['preview', 'Xem trước', Eye],
        ] as const).map(([k, label, Icon]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg text-sm font-bold transition-colors ${tab === k ? 'bg-white text-brand-700 shadow-sm dark:bg-navy-700 dark:text-brand-300' : 'text-slate-500 dark:text-slate-400'}`}>
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <div className={`min-w-0 space-y-4 ${tab === 'edit' ? '' : 'hidden'} lg:block`}>
          <section className={`${ui.card} space-y-4`}>
            <div>
              <label htmlFor="post-title" className={ui.label}>Tiêu đề</label>
              <input id="post-title" value={draft.title} onChange={(e) => onTitle(e.target.value)} placeholder="Tiêu đề bài viết" className={`${ui.field} !text-lg font-bold`} />
            </div>
            <div className="grid gap-3 sm:grid-cols-[11rem_minmax(0,1fr)]">
              <div>
                <label htmlFor="post-cat" className={ui.label}>Chuyên mục</label>
                <select id="post-cat" value={draft.category} onChange={(e) => set({ category: e.target.value as PostCategory })} className={`${ui.field} pr-9`}>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{POST_CATEGORY_LABELS[c]}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="post-slug" className={ui.label}>Đường dẫn</label>
                <div className="flex items-center rounded-xl border border-slate-200 bg-white pl-3 focus-within:ring-2 focus-within:ring-brand-500/40 dark:border-navy-600 dark:bg-navy-900">
                  <span className="shrink-0 text-xs text-slate-400">/news/</span>
                  <input id="post-slug" value={draft.slug} onChange={(e) => { set({ slug: e.target.value }); setSlugTouched(true); }} className="min-h-[42px] w-full min-w-0 bg-transparent px-1 font-mono text-xs text-slate-700 outline-none dark:text-slate-200" />
                </div>
              </div>
            </div>
          </section>

          <section className={`${ui.card} space-y-3`}>
            <p className={ui.sectionTitle}>Ảnh bìa</p>
            <input ref={coverFile} type="file" accept="image/*" className="hidden" data-testid="cover-file-input" onChange={(e) => void uploadCover(e.target.files)} />
            {draft.coverUrl.trim() ? (
              <div className="relative overflow-hidden rounded-xl">
                <img src={draft.coverUrl.trim()} alt="Ảnh bìa" data-testid="cover-preview" className="aspect-[16/9] w-full object-cover" />
                <div className="absolute inset-x-0 bottom-0 flex justify-end gap-2 bg-gradient-to-t from-navy-950/70 to-transparent p-3">
                  <button type="button" onClick={() => coverFile.current?.click()} disabled={uploading} className={ui.button.secondarySm}>
                    {uploading ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />} Đổi ảnh
                  </button>
                  <button type="button" onClick={() => setLibrary('cover')} className={ui.button.secondarySm}><Images size={14} /> Thư viện</button>
                  <button type="button" onClick={() => set({ coverUrl: '' })} aria-label="Bỏ ảnh bìa" className={ui.button.secondarySm}><Trash2 size={14} /></button>
                </div>
              </div>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                <button type="button" onClick={() => coverFile.current?.click()} disabled={uploading}
                  className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-200 text-sm font-semibold text-slate-500 transition-colors hover:border-brand-400 hover:text-brand-600 dark:border-navy-600 dark:text-slate-300">
                  {uploading ? <Loader2 size={20} className="animate-spin" /> : <ImagePlus size={20} />} Tải ảnh lên
                </button>
                <button type="button" onClick={() => setLibrary('cover')}
                  className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-200 text-sm font-semibold text-slate-500 transition-colors hover:border-brand-400 hover:text-brand-600 dark:border-navy-600 dark:text-slate-300">
                  <Images size={20} /> Chọn từ thư viện
                </button>
              </div>
            )}
            <input id="post-cover" value={draft.coverUrl} onChange={(e) => set({ coverUrl: e.target.value })} placeholder="Hoặc dán link ảnh https://… (link Google Drive được tự chuyển)" className={`${ui.field} text-xs`} />
          </section>

          <section className={`${ui.card} space-y-2`}>
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="post-excerpt" className={ui.label}>Tóm tắt</label>
              <span className={`text-xs tabular-nums ${draft.excerpt.length > EXCERPT_SHOWN ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`}>
                {draft.excerpt.length}/{EXCERPT_MAX}
              </span>
            </div>
            <textarea id="post-excerpt" value={draft.excerpt} maxLength={EXCERPT_MAX} onChange={(e) => set({ excerpt: e.target.value })} rows={2}
              placeholder="Một hai câu, hiện ở thẻ tin và khi chia sẻ link" className={ui.field} />
            {draft.excerpt.length > EXCERPT_SHOWN && <p className="text-xs text-amber-600 dark:text-amber-400">Facebook và Zalo chỉ hiện khoảng {EXCERPT_SHOWN} ký tự đầu.</p>}
          </section>

          <section className={`${ui.card} space-y-2`}>
            <label htmlFor="post-body" className={ui.label}>Nội dung</label>
            {/* Toolbar: the Markdown without remembering it. */}
            <div className="flex flex-wrap items-center gap-0.5 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-navy-600 dark:bg-navy-900" role="toolbar" aria-label="Định dạng">
              <ToolButton icon={Bold} label="In đậm (Ctrl+B)" onClick={() => apply((t, s, e) => wrap(t, s, e, '**', 'chữ đậm'))} />
              <ToolButton icon={Italic} label="In nghiêng (Ctrl+I)" onClick={() => apply((t, s, e) => wrap(t, s, e, '_', 'chữ nghiêng'))} />
              <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-navy-600" />
              <ToolButton icon={Heading2} label="Tiêu đề mục" onClick={() => apply((t, s, e) => prefixLines(t, s, e, '## '))} />
              <ToolButton icon={Heading3} label="Tiêu đề nhỏ" onClick={() => apply((t, s, e) => prefixLines(t, s, e, '### '))} />
              <ToolButton icon={List} label="Danh sách" onClick={() => apply((t, s, e) => prefixLines(t, s, e, '- '))} />
              <ToolButton icon={ListOrdered} label="Danh sách đánh số" onClick={() => apply((t, s, e) => prefixLines(t, s, e, '', true))} />
              <ToolButton icon={Quote} label="Trích dẫn" onClick={() => apply((t, s, e) => prefixLines(t, s, e, '> '))} />
              <ToolButton icon={Link2} label="Liên kết" onClick={() => apply((t, s, e) => link(t, s, e, 'liên kết'))} />
              <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-navy-600" />
              <ToolButton icon={uploading ? Loader2 : ImagePlus} label="Chèn ảnh từ máy" onClick={() => bodyFile.current?.click()} disabled={uploading} />
              <ToolButton icon={Images} label="Chèn ảnh từ thư viện" onClick={() => setLibrary('body')} />
              <input ref={bodyFile} type="file" accept="image/*" multiple className="hidden" data-testid="body-file-input" onChange={(e) => void uploadIntoBody(Array.from(e.target.files ?? []))} />
            </div>
            <textarea
              id="post-body"
              ref={bodyArea}
              value={draft.body}
              onChange={(e) => set({ body: e.target.value })}
              onKeyDown={(e) => {
                if (!(e.ctrlKey || e.metaKey)) return;
                const k = e.key.toLowerCase();
                if (k === 'b') { e.preventDefault(); apply((t, s, en) => wrap(t, s, en, '**', 'chữ đậm')); }
                if (k === 'i') { e.preventDefault(); apply((t, s, en) => wrap(t, s, en, '_', 'chữ nghiêng')); }
              }}
              onPaste={(e) => {
                const files = imagesFrom(e.clipboardData?.items);
                if (!files.length) return;
                e.preventDefault();
                void uploadIntoBody(files);
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const files = imagesFrom(e.dataTransfer?.files);
                if (!files.length) return;
                e.preventDefault();
                void uploadIntoBody(files);
              }}
              rows={20}
              placeholder="Viết nội dung ở đây. Dán hoặc kéo thả ảnh vào để chèn."
              className={`${ui.field} font-mono text-sm leading-relaxed`}
            />
          </section>
        </div>

        <div className={`min-w-0 ${tab === 'preview' ? '' : 'hidden'} lg:sticky lg:top-20 lg:block`}>
          <section className={ui.card}>
            <PostPreview post={preview} mode={mode} onMode={setMode} />
          </section>
        </div>
      </div>

      {library && (
        <MediaLibrary
          onClose={() => setLibrary(null)}
          onPick={(m) => {
            if (library === 'cover') set({ coverUrl: m.url });
            else insertImage(m.url, m.originalName);
            setLibrary(null);
          }}
        />
      )}
    </div>
  );
}

/** /posts/new and /posts/:postId/edit (Plan X5). */
export function PostEditorPage() {
  const { postId } = useParams<{ postId: string }>();
  const id = postId ? Number(postId) : null;
  const { data, isPending, isError } = usePostForEdit(id);
  if (id === null) return <Editor key="new" post={null} />;
  if (isPending) return <Loader2 size={24} className="mx-auto my-16 animate-spin text-brand-500" />;
  if (isError || !data) return <p className="py-16 text-center text-sm text-slate-400">Không tìm thấy bài viết.</p>;
  return <Editor key={data.id} post={data} />;
}
