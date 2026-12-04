import { ApiError, POST_CATEGORY_LABELS, friendlyError, type AdminPost, type PostCategory, type PostInput } from '@hbac/contract';
import { Modal } from '../../components/ui/Modal';
import { MarkdownToolbar, ToolButton, ToolDivider, markdownShortcut, useMarkdownApply } from '../../components/MarkdownToolbar';
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, ArrowLeft, CalendarClock, Eye, ImagePlus, Images, Link2, CheckCircle2, Copy, ExternalLink, Loader2, MessageSquareText, Pencil, Scaling, Send, Trash2, X } from 'lucide-react';
import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import * as ui from '../../components/ui/styles';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { insertAtCursor, markdownImage } from '../../lib/image-upload';
import { alignLines, insertLink, isLinkTarget, readingStats, setImageCaption, type Align, type ImageSize } from '../../lib/markdown-edit';
import { hasFormatting, htmlToMarkdown } from '../../lib/paste-markdown';
import { paths, publicPaths } from '../../routes/paths';
import {
  useCreatePost, useDeletePostDraft, usePostDraft, usePostForEdit, useSavePostDraft, useSchedulePost, useSetPostStatus, useUpdatePost,
} from '../../services/queries';
import { MediaLibrary } from './MediaLibrary';
import { clearDraft, loadDraft, sameDraft, saveDraft, type PostDraft, type SavedDraft } from './post-draft';
import { PostPreview, type PreviewMode } from './PostPreview';
import { useMediaQuery } from '../../hooks/use-media-query';

/** Re-renders only when what it shows changes, not on every keystroke elsewhere in the form. */
const Preview = memo(PostPreview);
import { useImageUploader } from './use-image-uploader';
import { Spinner } from '../../components/ui/Spinner';
import { Tabs } from '../../components/ui/Tabs';
import { useFieldErrors } from '../../hooks/use-field-errors';
import { FieldError, FormError } from '../../components/ui/FieldError';
import { Select } from '../../components/ui/Select';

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

/** "2026-09-30T08:00:00+07:00" → "30/09 08:00". */
const whenLabel = (iso: string) => {
  const m = /^\d{4}-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(iso);
  return m ? `${m[2]}/${m[1]} ${m[3]}:${m[4]}` : iso;
};

/** Tomorrow in Vietnam, 'YYYY-MM-DD': the schedule dialog's first suggestion. */
const vnTomorrow = () => new Date(Date.now() + 7 * 3600_000 + 86_400_000).toISOString().slice(0, 10);

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <Modal open onClose={onClose} size="short" label={title} className="space-y-4 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">{title}</h3>
      {children}
    </Modal>
  );
}

/** Pictures in a paste or a drop. */
function imagesFrom(list: DataTransferItemList | FileList | null | undefined): File[] {
  if (!list) return [];
  const files: Array<File | null> = list instanceof FileList ? Array.from(list) : Array.from(list).map((it) => (it.kind === 'file' ? it.getAsFile() : null));
  return files.filter((f): f is File => Boolean(f && f.type.startsWith('image/')));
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
  // A working copy left from before: on this device (localStorage) or on the server (another device),
  // whichever is newer, offered back once (Plan Z).
  const postKey = postId === null ? 'new' : String(postId);
  const [localCopy, setLocalCopy] = useState<(SavedDraft & { where: 'máy này' | 'hệ thống' }) | null>(() => {
    const d = loadDraft(storage(), postId);
    return d && !sameDraft(d, base) ? { ...d, where: 'máy này' } : null;
  });
  const [keptAt, setKeptAt] = useState<number | null>(null);
  const [serverAt, setServerAt] = useState<string | null>(null);
  const serverDraft = usePostDraft(postKey);
  const saveServer = useSavePostDraft();
  const dropServer = useDeletePostDraft();
  const schedule = useSchedulePost();
  const [linkOpen, setLinkOpen] = useState<null | { start: number; end: number; label: string }>(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [sizeOpen, setSizeOpen] = useState(false);
  useEffect(() => {
    const d = serverDraft.data;
    if (!d) return;
    const at = Date.parse(d.savedAt);
    setLocalCopy((cur) => {
      if (sameDraft(d.data, base) || sameDraft(d.data, draft)) return cur;
      if (cur && cur.savedAt >= at) return cur;
      return { ...d.data, savedAt: at, where: 'hệ thống' };
    });
    // Only when the server copy arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverDraft.data]);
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

  // And on the server a little later, so another device picks it up. The article itself is untouched.
  useEffect(() => {
    if (!dirty || localCopy) return;
    const t = window.setTimeout(() => {
      saveServer.mutate({ postKey, data: draft }, { onSuccess: (r) => setServerAt(r.savedAt) });
    }, 3000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, dirty, postKey, localCopy]);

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

  // Toolbar edits go through the browser's insert command, so Ctrl+Z undoes them (shared with the document editor).
  const { apply, replace: replaceBody } = useMarkdownApply(bodyArea, draft.body, (body) => set({ body }));
  const align = (a: Align, size?: ImageSize) => apply((t, st, en) => alignLines(t, st, en, a, size));
  const openLink = () => {
    const el = bodyArea.current;
    const start = el?.selectionStart ?? draft.body.length;
    const end = el?.selectionEnd ?? start;
    setLinkOpen({ start, end, label: draft.body.slice(start, end) });
  };
  const caption = async () => {
    const el = bodyArea.current;
    const caret = el?.selectionStart ?? 0;
    if (!setImageCaption(draft.body, caret, '')) return toast.info('Đặt con trỏ vào dòng có ảnh để thêm chú thích.');
    const text = await confirm('Dòng chữ hiện dưới ảnh. Để trống để bỏ chú thích.', { title: 'Chú thích ảnh', withInput: true, inputLabel: 'Chú thích', confirmText: 'Lưu' });
    if (text === null || typeof text !== 'string') return;
    const r = setImageCaption(bodyArea.current?.value ?? draft.body, caret, text);
    if (r) replaceBody(r);
  };
  /** Formatted text pasted from Docs, Word or a page: converted to Markdown where the caret is. */
  const pasteFormatted = async (html: string) => {
    const el = bodyArea.current;
    const start = el?.selectionStart ?? draft.body.length;
    const end = el?.selectionEnd ?? start;
    try {
      const md = await htmlToMarkdown(html);
      if (!md) return;
      const text = bodyArea.current?.value ?? draft.body;
      replaceBody({ text: text.slice(0, start) + md + text.slice(end), start: start + md.length, end: start + md.length });
      if (/<img/i.test(html)) toast.info('Ảnh trong nội dung dán không được giữ: hãy chèn lại bằng nút ảnh.');
    } catch {
      toast.error('Không chuyển được định dạng, đã bỏ qua.');
    }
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
  /**
   * Pictures into the body (Plan AM): each gets its place at once, a line
   * "Đang tải ảnh …" where the cursor is, so writing goes on while they
   * upload side by side; each line becomes its picture as soon as it lands,
   * or goes away if it failed (the reason is already shown).
   */
  const uploadIntoBody = async (files: File[]) => {
    if (bodyFile.current) bodyFile.current.value = '';
    if (files.length === 0) return;
    const token = Date.now().toString(36).slice(-4);
    const marks = files.map((f, i) => `_Đang tải ảnh ${f.name.replace(/[_*[\]]/g, '')}… (${token}${i})_`);
    apply((text, start, end) => {
      const r = insertAtCursor(text, start, end, `\n\n${marks.join('\n\n')}\n\n`);
      return { text: r.text, start: r.caret, end: r.caret };
    });
    await Promise.all(
      files.map(async (f, i) => {
        const m = await upload(f);
        const done = m ? markdownImage(m.url, m.originalName || f.name).trim() : '';
        setDraft((d) => ({ ...d, body: d.body.replace(marks[i]!, done) }));
      }),
    );
  };

  // The server names the input a refusal is about (Plan CN 3).
  const fe = useFieldErrors({ ids: { title: 'post-title', slug: 'post-slug', coverUrl: 'post-cover', body: 'post-body' } });
  const input = (): PostInput | null => {
    fe.clear();
    if (!draft.title.trim()) return fe.fail(new ApiError('Nhập tiêu đề.', 'title')), null;
    if (!draft.body.trim()) return fe.fail(new ApiError('Nhập nội dung.', 'body')), null;
    return {
      title: draft.title.trim(),
      slug: draft.slug.trim() || slugify(draft.title),
      excerpt: draft.excerpt.trim(),
      body: draft.body,
      category: draft.category,
      ...(draft.coverUrl.trim() ? { coverUrl: draft.coverUrl.trim() } : {}),
    };
  };

  /** Saves to the server; returns the post's id and settled address, or null when refused. */
  const saveAs = async (): Promise<{ id: number; publicId: string; slug: string } | null> => {
    const data = input();
    if (!data) return null;
    try {
      const saved = postId ? await update.mutateAsync({ postId, data }) : await create.mutateAsync(data);
      clearDraft(storage(), postId);
      dropServer.mutate(postKey);
      setBase(draft);
      setKeptAt(null);
      setServerAt(null);
      if (!postId) navigate(`/posts/${saved.publicId}/edit`, { replace: true });
      return saved;
    } catch (e) {
      if (!handleAuthError(e)) fe.fail(e);
      return null;
    }
  };
  const save = async (): Promise<number | null> => (await saveAs())?.id ?? null;

  const onSave = async () => {
    if (await save()) toast.success(published ? 'Đã cập nhật bài đang đăng' : 'Đã lưu bản nháp');
  };

  const onPublish = async () => {
    if (!(await confirm(`Đăng bài "${draft.title.trim() || 'chưa có tiêu đề'}"? Bài sẽ hiện công khai trên trang tin tức.`, { title: 'Đăng bài', confirmText: 'Đăng' }))) return;
    const saved = await saveAs();
    if (!saved) return;
    try {
      await setStatus.mutateAsync({ postId: saved.id, published: true });
      // Plan AM: say so, and offer the article itself, rather than leaving for the list at once.
      // Through the address's state: a new article has just moved from /posts/new to its own
      // edit address, which mounts this page afresh (and a reload must not show it again).
      navigate(`/posts/${saved.publicId}/edit`, { replace: true, state: { published: { slug: saved.slug, title: draft.title.trim() } } });
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  const location = useLocation();
  const publishedNow = (location.state as { published?: { slug: string; title: string } } | null)?.published ?? null;
  const [justPublished, setJustPublished] = useState(publishedNow);
  useEffect(() => {
    if (publishedNow) setJustPublished(publishedNow);
  }, [publishedNow]);
  const stats = useMemo(() => readingStats(draft.body), [draft.body]);

  const cancelSchedule = async () => {
    if (!postId) return;
    try {
      await schedule.mutateAsync({ postId, at: null });
      toast.success('Đã huỷ hẹn giờ đăng');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  /** Saves what is on screen, then schedules it; the hourly job publishes it at that hour. */
  const onSchedule = async (day: string, hour: string) => {
    const id = dirty || !postId ? await save() : postId;
    if (!id) return;
    try {
      await schedule.mutateAsync({ postId: id, at: `${day}T${hour.padStart(2, '0')}:00` });
      setScheduleOpen(false);
      toast.success(`Bài sẽ tự đăng lúc ${hour.padStart(2, '0')}:00 ngày ${day.split('-').reverse().join('/')}`);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  // Plan AE 1.3: the whole article is rendered again for the preview, so it follows the text at the
  // pace React can spare (typing stays first), and on a phone only while its tab is open.
  const shownDraft = useDeferredValue(draft);
  const wide = useMediaQuery('(min-width: 1024px)');
  // Below md the actions stand at the foot, where the app's bottom menu is on other screens (Plan EB).
  const phone = useMediaQuery('(max-width: 767.98px)');
  const preview = useMemo(
    () => ({ ...shownDraft, publishedAt: published ? (post?.publishedAt ?? '') : '', authorName: post?.authorName ?? member?.fullName ?? '' }),
    [shownDraft, published, post, member],
  );

  const saveState = (
    <span className="text-xs text-slate-500 dark:text-slate-400" aria-live="polite">
      {stats.words.toLocaleString('vi-VN')} chữ, {stats.minutes} phút đọc.{' '}
      {dirty ? (serverAt ? `Chưa lưu bài, nháp tự lưu lúc ${clock(Date.parse(serverAt))}` : keptAt ? `Chưa lưu, đã giữ trên máy lúc ${clock(keptAt)}` : 'Chưa lưu') : 'Đã lưu'}
    </span>
  );
  const scheduledChip = post?.scheduledAt && !published && (
    <span className="flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-bold text-brand-700 dark:bg-brand-500/15 dark:text-brand-300" data-testid="scheduled-chip">
      <CalendarClock size={12} /> Hẹn đăng {whenLabel(post.scheduledAt)}
      <button type="button" aria-label="Huỷ hẹn giờ" title="Huỷ hẹn giờ" onClick={() => void cancelSchedule()} className="-my-1 -mr-1 rounded-full p-0.5 hover:bg-brand-100 dark:hover:bg-brand-500/20">
        <X size={12} />
      </button>
    </span>
  );
  // On a phone three actions share the width: no icons, one line each.
  const action = (look: string) => `${look} flex-1 whitespace-nowrap sm:flex-none max-md:px-2`;
  const actions = (
    <>
      <button type="button" onClick={() => void onSave()} disabled={busy || (!dirty && Boolean(post))} className={action(published ? ui.button.primary : ui.button.secondary)}>
        {busy && !setStatus.isPending ? <Loader2 size={16} className="animate-spin" /> : null} {published ? 'Cập nhật' : 'Lưu nháp'}
      </button>
      {!published && (
        <button type="button" onClick={() => setScheduleOpen(true)} disabled={busy} className={action(ui.button.secondary)}>
          {!phone && <CalendarClock size={16} />} Hẹn giờ
        </button>
      )}
      {!published && (
        <button type="button" onClick={() => void onPublish()} disabled={busy} className={action(ui.button.primary)}>
          {setStatus.isPending ? <Loader2 size={16} className="animate-spin" /> : !phone && <Send size={16} />} Đăng bài
        </button>
      )}
    </>
  );

  return (
    <div className={`${ui.page.work} space-y-4`} data-testid="post-editor">
      <FormError id={fe.formErrorId} message={fe.formError} />
      {/* Title bar: where you are, what state the article is in, and from md the actions. It stays on top
          while a long article scrolls, so saving never means scrolling back up. On a phone it is one row and
          the actions stand at the foot (Plan EB). */}
      <div data-testid="post-editor-head" className="sticky top-0 z-10 -mx-4 -mt-4 flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-4 py-3 dark:border-navy-700 dark:bg-navy-800 md:-mx-8 md:-mt-6 md:px-6">
        <button type="button" onClick={() => void leave()} aria-label="Về danh sách bài viết" className={ui.iconButton}>
          <ArrowLeft size={18} />
        </button>
        <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">{post ? 'Sửa bài viết' : 'Viết bài mới'}</h2>
        <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${published ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-300'}`}>
          {published ? 'Đã đăng' : 'Nháp'}
        </span>
        {!phone && scheduledChip}
        {!phone && saveState}
        {!phone && <div className="flex w-full gap-2 sm:ml-auto sm:w-auto">{actions}</div>}
      </div>

      {localCopy && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200" role="status">
          <span className="min-w-0 flex-1">
            Có bản đang viết dở {localCopy.where === 'hệ thống' ? 'từ máy khác' : 'trên máy này'} lúc {clock(localCopy.savedAt)}, chưa lưu vào bài.
          </span>
          <button type="button" className={ui.button.secondarySm} onClick={() => { const { savedAt: _s, where: _w, ...d } = localCopy; setDraft(d); setSlugTouched(true); setLocalCopy(null); }}>
            Khôi phục
          </button>
          <button type="button" className={ui.button.secondarySm} onClick={() => { clearDraft(storage(), postId); dropServer.mutate(postKey); setLocalCopy(null); }}>
            Bỏ
          </button>
        </div>
      )}

      {/* Phones: one column at a time. From lg the two sit side by side. */}
      <Tabs
        label="Soạn hoặc xem trước"
        stretch
        className="lg:hidden"
        items={[{ key: 'edit', label: 'Soạn', icon: Pencil }, { key: 'preview', label: 'Xem trước', icon: Eye }]}
        value={tab}
        onChange={setTab}
      />

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <div className={`min-w-0 space-y-4 ${tab === 'edit' ? '' : 'hidden'} lg:block`}>
          <section className={`${ui.card} space-y-4`}>
            <div>
              <label htmlFor="post-title" className={ui.label}>Tiêu đề</label>
              <input {...fe.props('title')} value={draft.title} onChange={(e) => { onTitle(e.target.value); fe.touch('title'); }} placeholder="Tiêu đề bài viết" className={`${ui.field} !text-lg font-bold`} />
              <FieldError {...fe.slot('title')} />
            </div>
            <div className="grid gap-3 sm:grid-cols-[11rem_minmax(0,1fr)]">
              <div>
                <label htmlFor="post-cat" className={ui.label}>Chuyên mục</label>
                <Select id="post-cat" value={draft.category} onChange={(e) => set({ category: e.target.value as PostCategory })} className={`${ui.field} pr-9`}>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{POST_CATEGORY_LABELS[c]}</option>)}
                </Select>
              </div>
              <div>
                <label htmlFor="post-slug" className={ui.label}>Đường dẫn</label>
                <div className="flex items-center rounded-xl border border-slate-200 bg-white pl-3 focus-within:ring-2 focus-within:ring-brand-600 has-[[aria-invalid=true]]:border-rose-600 dark:focus-within:ring-brand-400 dark:border-navy-600 dark:bg-navy-900 dark:has-[[aria-invalid=true]]:border-rose-400">
                  <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">/news/</span>
                  <input {...fe.props('slug')} value={draft.slug} onChange={(e) => { set({ slug: e.target.value }); setSlugTouched(true); fe.touch('slug'); }} className="min-h-[42px] w-full min-w-0 bg-transparent px-1 font-mono text-xs text-slate-700 outline-none dark:text-slate-200" />
                </div>
                <FieldError {...fe.slot('slug')} />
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
            <div>
              <label htmlFor="post-cover" className={ui.label}>Hoặc dán liên kết ảnh (liên kết Google Drive được tự chuyển)</label>
              <input {...fe.props('coverUrl')} type="url" inputMode="url" value={draft.coverUrl} onChange={(e) => { set({ coverUrl: e.target.value }); fe.touch('coverUrl'); }} placeholder="https://…" className={ui.field} />
              <FieldError {...fe.slot('coverUrl')} />
            </div>
          </section>

          <section className={`${ui.card} space-y-2`}>
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="post-excerpt" className={ui.label}>Tóm tắt</label>
              <span className={`text-xs tabular-nums ${draft.excerpt.length > EXCERPT_SHOWN ? 'text-amber-700 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'}`}>
                {draft.excerpt.length}/{EXCERPT_MAX}
              </span>
            </div>
            <textarea id="post-excerpt" value={draft.excerpt} maxLength={EXCERPT_MAX} onChange={(e) => set({ excerpt: e.target.value })} rows={2}
              placeholder="Một hai câu, hiện ở thẻ tin và khi chia sẻ liên kết" className={ui.field} />
            {draft.excerpt.length > EXCERPT_SHOWN && <p className="text-xs text-amber-700 dark:text-amber-400">Facebook và Zalo chỉ hiện khoảng {EXCERPT_SHOWN} ký tự đầu.</p>}
          </section>

          <section className={`${ui.card} space-y-2`}>
            <label htmlFor="post-body" className={ui.label}>Nội dung</label>
            {/* Toolbar: the Markdown without remembering it. It sticks under the title bar while a long body scrolls by
                (Plan CQ 3: the body grows with its text now, as Tài liệu's does). */}
            <div className="sticky top-[3.8125rem] z-[5] -mx-1 bg-white px-1 py-1 dark:bg-navy-800 md:top-[4.5rem]">
            <MarkdownToolbar apply={apply} onLink={openLink}>
              <ToolButton icon={AlignLeft} label="Căn trái (bỏ căn)" onClick={() => align('left')} />
              <ToolButton icon={AlignCenter} label="Căn giữa" onClick={() => align('center')} />
              <ToolButton icon={AlignRight} label="Căn phải" onClick={() => align('right')} />
              <ToolButton icon={AlignJustify} label="Căn đều" onClick={() => align('justify')} />
              <ToolDivider />
              <ToolButton icon={uploading ? Loader2 : ImagePlus} label="Chèn ảnh từ máy" onClick={() => bodyFile.current?.click()} disabled={uploading} />
              <ToolButton icon={Images} label="Chèn ảnh từ thư viện" onClick={() => setLibrary('body')} />
              <div className="relative">
                <ToolButton icon={Scaling} label="Cỡ ảnh" onClick={() => setSizeOpen((v) => !v)} />
                {sizeOpen && (
                  <div className={`${ui.popover} absolute left-0 top-10 z-20 w-40 p-1`} role="menu">
                    {([
                      ['small', 'Ảnh nhỏ'],
                      ['medium', 'Ảnh vừa'],
                      ['full', 'Toàn khung'],
                    ] as const).map(([k, label]) => (
                      <button key={k} type="button" role="menuitem" onMouseDown={(e) => e.preventDefault()} onClick={() => { align('center', k); setSizeOpen(false); }}
                        className="block w-full rounded-lg px-3 py-2 text-left text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-navy-700">
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <ToolButton icon={MessageSquareText} label="Chú thích ảnh" onClick={() => void caption()} />
              <input ref={bodyFile} type="file" accept="image/*" multiple className="hidden" data-testid="body-file-input" onChange={(e) => void uploadIntoBody(Array.from(e.target.files ?? []))} />
            </MarkdownToolbar>
            </div>
            <textarea
              {...fe.props('body')}
              ref={bodyArea}
              value={draft.body}
              onChange={(e) => { set({ body: e.target.value }); fe.touch('body'); }}
              onKeyDown={(e) => {
                markdownShortcut(e, apply);
              }}
              onPaste={(e) => {
                const files = imagesFrom(e.clipboardData?.items);
                if (files.length) {
                  e.preventDefault();
                  return void uploadIntoBody(files);
                }
                // Formatted text (Google Docs, Word, a web page) keeps its bold, headings, lists, links, tables.
                const html = e.clipboardData?.getData('text/html') ?? '';
                if (html && hasFormatting(html)) {
                  e.preventDefault();
                  void pasteFormatted(html);
                }
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const files = imagesFrom(e.dataTransfer?.files);
                if (!files.length) return;
                e.preventDefault();
                void uploadIntoBody(files);
              }}
              rows={20}
              placeholder="Viết nội dung ở đây, hoặc dán từ Google Docs, Word (giữ định dạng). Dán hoặc kéo thả ảnh vào để chèn."
              // As tall as its text (Plan CQ 3): one scroll, the page's. A box scrolling inside the page handed the wheel
              // back and forth with it, and the preview beside it jumped. Without field-sizing (Safari) it keeps its 20 rows.
              className={`${ui.field} min-h-[30rem] font-mono text-sm leading-relaxed [field-sizing:content]`}
            />
            <FieldError {...fe.slot('body')} />
          </section>
        </div>

        {/* The preview stays in view and never taller than it (Plan CQ 3): from lg its frame fills the screen's height and
            the article scrolls inside the frame, the one scrollbar there. No contain: paint: it would hold Phóng to in. */}
        <div className={`min-w-0 ${tab === 'preview' ? '' : 'hidden'} lg:sticky lg:top-20 lg:block`}>
          {/* On a grey pane, as drawn (Plan BF). */}
          <section aria-label="Xem trước" className="rounded-2xl bg-slate-100 p-4 [contain:layout] dark:bg-navy-900" data-testid="post-preview-pane">
            {(wide || tab === 'preview') && <Preview post={preview} mode={mode} onMode={setMode} fitPane={wide} />}
          </section>
        </div>
      </div>

      {phone && (
        <div className="sticky bottom-0 z-20 -mx-4 -mb-4 border-t border-slate-200 bg-white px-4 pb-safe dark:border-navy-700 dark:bg-navy-900" data-testid="post-editor-bar">
          <div className="space-y-2 py-2">
            <div className="flex flex-wrap items-center gap-2">{scheduledChip}{saveState}</div>
            <div className="flex gap-2">{actions}</div>
          </div>
        </div>
      )}

      {linkOpen && <LinkDialog initial={linkOpen.label} onClose={() => setLinkOpen(null)} onInsert={(label, url) => {
        const text = bodyArea.current?.value ?? draft.body;
        replaceBody(insertLink(text, linkOpen.start, linkOpen.end, label, url));
        setLinkOpen(null);
      }} />}
      {scheduleOpen && <ScheduleDialog busy={busy || schedule.isPending} onClose={() => setScheduleOpen(false)} onSubmit={(d, h) => void onSchedule(d, h)} />}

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
      {justPublished && (
        <PublishedDialog
          {...justPublished}
          onView={() => navigate(`${publicPaths.news}/${justPublished.slug}`)}
          onList={() => navigate(paths.posts)}
          onClose={() => {
            setJustPublished(null);
            navigate(location.pathname, { replace: true, state: null });
          }}
        />
      )}
    </div>
  );
}

function LinkDialog({ initial, onClose, onInsert }: { initial: string; onClose: () => void; onInsert: (label: string, url: string) => void }) {
  const [label, setLabel] = useState(initial);
  const [url, setUrl] = useState('https://');
  const ok = isLinkTarget(url);
  return (
    <Dialog title="Chèn liên kết" onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (ok) onInsert(label, url); }}>
        <div>
          <label htmlFor="link-label" className={ui.label}>Chữ hiển thị</label>
          <input id="link-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Ví dụ: Đơn đăng ký" className={ui.field} />
        </div>
        <div>
          <label htmlFor="link-url" className={ui.label}>Địa chỉ</label>
          <input id="link-url" value={url} onChange={(e) => setUrl(e.target.value)} autoFocus inputMode="url" className={ui.field} />
          {!ok && url !== 'https://' && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">Địa chỉ web (https://…), email (mailto:) hoặc số điện thoại (tel:).</p>}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className={`${ui.button.secondary} flex-1`}>Huỷ</button>
          <button type="submit" disabled={!ok} className={`${ui.button.primary} flex-1`}>Chèn</button>
        </div>
      </form>
    </Dialog>
  );
}

function ScheduleDialog({ busy, onClose, onSubmit }: { busy: boolean; onClose: () => void; onSubmit: (day: string, hour: string) => void }) {
  const [day, setDay] = useState(vnTomorrow);
  const [hour, setHour] = useState('8');
  return (
    <Dialog title="Hẹn giờ đăng" onClose={onClose}>
      <p className="text-sm text-slate-500 dark:text-slate-400">Bài được lưu nháp rồi tự đăng vào giờ đã chọn (giờ Việt Nam, theo giờ tròn).</p>
      <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
        <div>
          <label htmlFor="schedule-day" className={ui.label}>Ngày</label>
          <input id="schedule-day" type="date" value={day} onChange={(e) => setDay(e.target.value)} className={ui.field} />
        </div>
        <div>
          <label htmlFor="schedule-hour" className={ui.label}>Giờ</label>
          <Select id="schedule-hour" value={hour} onChange={(e) => setHour(e.target.value)} className={`${ui.field} pr-9`}>
            {Array.from({ length: 24 }, (_, h) => <option key={h} value={String(h)}>{`${String(h).padStart(2, '0')}:00`}</option>)}
          </Select>
        </div>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={onClose} className={`${ui.button.secondary} flex-1`}>Huỷ</button>
        <button type="button" disabled={busy || !day} onClick={() => onSubmit(day, hour)} className={`${ui.button.primary} flex-1`}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <CalendarClock size={16} />} Hẹn giờ
        </button>
      </div>
    </Dialog>
  );
}

/** /posts/new and /posts/:postId/edit (Plan X5). */
export function PostEditorPage() {
  const { postId } = useParams<{ postId: string }>();
  const navigate = useNavigate();
  const { data, isPending, isError } = usePostForEdit(postId ?? null);
  useEffect(() => {
    if (data?.publicId && postId !== data.publicId) navigate(`/posts/${data.publicId}/edit${window.location.search}`, { replace: true });
  }, [data?.publicId, navigate, postId]);
  if (!postId) return <Editor key="new" post={null} />;
  if (isPending) return <Spinner area="page" />;
  if (isError || !data) return <p className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">Không tìm thấy bài viết.</p>;
  return <Editor key={data.id} post={data} />;
}

/**
 * After publishing (Plan AM): it is live, here is where, and one click opens
 * it as visitors see it. "Ở lại" keeps the editor open for a correction.
 */
function PublishedDialog({ slug, title, onView, onList, onClose }: { slug: string; title: string; onView: () => void; onList: () => void; onClose: () => void }) {
  const toast = useToast();
  const url = `${window.location.origin}${publicPaths.news}/${slug}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Đã sao chép liên kết bài viết');
    } catch {
      toast.error('Không sao chép được, hãy chọn liên kết và sao chép thủ công.');
    }
  };
  return (
    <Modal open onClose={onClose} size="confirm" labelledBy="published-title" testId="published-dialog" className="space-y-4 p-6 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
          <CheckCircle2 size={26} />
        </span>
        <div>
          <p id="published-title" className="text-lg font-bold text-slate-800 dark:text-slate-100">Đã đăng bài</p>
          <p className="mt-1 break-words text-sm text-slate-600 [overflow-wrap:anywhere] dark:text-slate-300">{title}</p>
        </div>
        <button type="button" onClick={() => void copy()} className="flex w-full items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-left text-xs text-slate-500 hover:bg-slate-100 dark:bg-navy-900/60 dark:text-slate-400 dark:hover:bg-navy-700" title="Sao chép liên kết">
          <Link2 size={14} className="shrink-0" /> <span className="min-w-0 flex-1 truncate">{url}</span> <Copy size={14} className="shrink-0" />
        </button>
        <div className="grid gap-2">
          <button type="button" onClick={onView} className={ui.button.primary}>
            <ExternalLink size={16} /> Xem bài
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={onList} className={ui.button.secondary}>Về danh sách bài</button>
            <button type="button" onClick={onClose} className={ui.button.secondary}>Ở lại</button>
          </div>
        </div>
    </Modal>
  );
}
