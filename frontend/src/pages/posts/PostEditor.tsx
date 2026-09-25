import { POST_CATEGORY_LABELS, friendlyError, type AdminPost, type PostCategory, type PostInput } from '@hbac/contract';
import { Eye, ImagePlus, Images, Loader2, Pencil, Save, X } from 'lucide-react';
import { useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { insertAtCursor, markdownImage } from '../../lib/image-upload';
import { useCreatePost, useUpdatePost } from '../../services/queries';
import { MediaLibrary } from './MediaLibrary';
import { useImageUploader } from './use-image-uploader';

const FIELD =
  'w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-100';
const LABEL = 'mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400';

const CATEGORIES: PostCategory[] = ['tin-tuc', 'thong-bao', 'su-kien'];

/** Mirrors the server's slugify so the preview matches the saved URL. */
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

export function PostEditor({ post, onClose }: { post: AdminPost | null; onClose: () => void }) {
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const create = useCreatePost();
  const update = useUpdatePost();

  const [title, setTitle] = useState(post?.title ?? '');
  const [slug, setSlug] = useState(post?.slug ?? '');
  const [slugTouched, setSlugTouched] = useState(Boolean(post));
  const [excerpt, setExcerpt] = useState(post?.excerpt ?? '');
  const [body, setBody] = useState(post?.body ?? '');
  const [coverUrl, setCoverUrl] = useState(post?.coverUrl ?? '');
  const [category, setCategory] = useState<PostCategory>((post?.category as PostCategory) ?? 'tin-tuc');
  const [preview, setPreview] = useState(false);
  // Which field the media library is choosing for, when open.
  const [library, setLibrary] = useState<null | 'cover' | 'body'>(null);
  const { upload, busy: uploading } = useImageUploader();
  const coverFile = useRef<HTMLInputElement>(null);
  const bodyFile = useRef<HTMLInputElement>(null);
  const bodyArea = useRef<HTMLTextAreaElement>(null);

  /** Puts Markdown for an image where the caret is (or at the end). */
  const insertImage = (url: string, name: string) => {
    const el = bodyArea.current;
    const start = el?.selectionStart ?? body.length;
    const end = el?.selectionEnd ?? body.length;
    const next = insertAtCursor(body, start, end, markdownImage(url, name));
    setBody(next.text);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(next.caret, next.caret);
    });
  };

  const uploadCover = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    const m = await upload(f);
    if (m) {
      setCoverUrl(m.url);
      toast.success('Đã tải ảnh bìa lên');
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

  // Pasting a screenshot or dropping a file uploads it and inserts it in place.
  const imagesFrom = (list: DataTransferItemList | FileList | null | undefined): File[] => {
    if (!list) return [];
    const files: Array<File | null> =
      list instanceof FileList
        ? Array.from(list)
        : Array.from(list).map((it) => (it.kind === 'file' ? it.getAsFile() : null));
    return files.filter((f): f is File => Boolean(f && f.type.startsWith('image/')));
  };

  const busy = create.isPending || update.isPending;

  // The slug follows the title until someone edits it by hand; after that it
  // is theirs, because changing a published URL silently would break links.
  const onTitle = (v: string) => {
    setTitle(v);
    if (!slugTouched) setSlug(slugify(v));
  };

  const save = async () => {
    if (!title.trim()) return toast.error('Nhập tiêu đề.');
    if (!body.trim()) return toast.error('Nhập nội dung.');

    const data: PostInput = {
      title: title.trim(),
      slug: slug.trim() || slugify(title),
      excerpt: excerpt.trim(),
      body,
      category,
      ...(coverUrl.trim() ? { coverUrl: coverUrl.trim() } : {}),
    };

    try {
      if (post) {
        await update.mutateAsync({ postId: post.id, data });
        toast.success('Đã lưu bài viết');
      } else {
        await create.mutateAsync(data);
        toast.success('Đã tạo bài nháp. Bấm biểu tượng con mắt để đăng.');
      }
      onClose();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/50 backdrop-blur-sm" onClick={onClose} />
      <div className="modal-in relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl dark:bg-navy-800 sm:rounded-3xl">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-4 dark:border-navy-700">
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
            {post ? 'Sửa bài viết' : 'Viết bài mới'}
          </h3>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setPreview((v) => !v)}
              aria-pressed={preview}
              className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-300"
            >
              {preview ? <Pencil size={14} /> : <Eye size={14} />} {preview ? 'Soạn' : 'Xem trước'}
            </button>
            <button
              onClick={onClose}
              aria-label="Đóng"
              className="flex h-9 w-9 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-700"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4">
          <div>
            <label htmlFor="post-title" className={LABEL}>Tiêu đề</label>
            <input id="post-title" value={title} onChange={(e) => onTitle(e.target.value)} className={FIELD} />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="post-slug" className={LABEL}>Đường dẫn</label>
              <input
                id="post-slug"
                value={slug}
                onChange={(e) => { setSlug(e.target.value); setSlugTouched(true); }}
                className={`${FIELD} font-mono text-xs`}
              />
              <p className="mt-1 truncate text-[11px] text-slate-400">/tin-tuc/{slug || '…'}</p>
            </div>
            <div>
              <label htmlFor="post-cat" className={LABEL}>Danh mục</label>
              <select
                id="post-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as PostCategory)}
                className={`${FIELD} pr-9`}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{POST_CATEGORY_LABELS[c]}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="post-cover" className={LABEL}>Ảnh bìa</label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="post-cover"
                value={coverUrl}
                onChange={(e) => setCoverUrl(e.target.value)}
                placeholder="Tải ảnh lên, hoặc dán link https://…"
                className={FIELD}
              />
              <input
                ref={coverFile}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                data-testid="cover-file-input"
                onChange={(e) => void uploadCover(e.target.files)}
              />
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => coverFile.current?.click()}
                  disabled={uploading}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-60"
                >
                  {uploading ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />} Tải ảnh lên
                </button>
                <button
                  type="button"
                  onClick={() => setLibrary('cover')}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 dark:bg-navy-700 dark:text-slate-200 dark:hover:bg-navy-600"
                >
                  <Images size={14} /> Thư viện
                </button>
              </div>
            </div>
            {coverUrl.trim() && (
              <img
                src={coverUrl.trim()}
                alt="Xem trước ảnh bìa"
                data-testid="cover-preview"
                className="mt-2 aspect-[16/9] w-full max-w-xs rounded-xl border border-slate-200 object-cover dark:border-navy-700"
              />
            )}
            <p className="mt-1 text-[11px] text-slate-400">
              Ảnh tải lên được thu nhỏ và lưu trên hệ thống của CLB. Dán link thì phải là https; link chia sẻ Google
              Drive được tự chuyển sang dạng ảnh trực tiếp.
            </p>
          </div>

          <div>
            <label htmlFor="post-excerpt" className={LABEL}>Tóm tắt</label>
            <textarea
              id="post-excerpt"
              value={excerpt}
              onChange={(e) => setExcerpt(e.target.value)}
              rows={2}
              placeholder="Một hai câu hiện ở thẻ bài và ở preview khi chia sẻ link."
              className={FIELD}
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label htmlFor="post-body" className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                Nội dung (Markdown)
              </label>
              {!preview && (
                <div className="flex gap-1">
                  <input
                    ref={bodyFile}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    multiple
                    className="hidden"
                    data-testid="body-file-input"
                    onChange={(e) => void uploadIntoBody(Array.from(e.target.files ?? []))}
                  />
                  <button
                    type="button"
                    onClick={() => bodyFile.current?.click()}
                    disabled={uploading}
                    className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand-600 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-50 dark:text-brand-300 dark:hover:bg-brand-500/10"
                  >
                    {uploading ? <Loader2 size={13} className="animate-spin" /> : <ImagePlus size={13} />} Chèn ảnh
                  </button>
                  <button
                    type="button"
                    onClick={() => setLibrary('body')}
                    className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 dark:text-slate-300 dark:hover:bg-navy-700"
                  >
                    <Images size={13} /> Từ thư viện
                  </button>
                </div>
              )}
            </div>
            {preview ? (
              <div className="min-h-[240px] rounded-xl border border-slate-200 bg-white p-4 text-sm leading-relaxed text-slate-700 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-300 [&_h2]:mt-4 [&_h2]:text-xl [&_h2]:font-bold [&_li]:ml-5 [&_ul]:list-disc [&_a]:text-brand-600 [&_a]:underline">
                <ReactMarkdown>{body || '_Chưa có nội dung_'}</ReactMarkdown>
              </div>
            ) : (
              <textarea
                id="post-body"
                ref={bodyArea}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                onPaste={(e) => {
                  const files = imagesFrom(e.clipboardData?.items);
                  if (files.length === 0) return;
                  e.preventDefault();
                  void uploadIntoBody(files);
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  const files = imagesFrom(e.dataTransfer?.files);
                  if (files.length === 0) return;
                  e.preventDefault();
                  void uploadIntoBody(files);
                }}
                rows={14}
                placeholder={'## Tiêu đề mục\n\nNội dung. **In đậm**, *nghiêng*, [liên kết](https://...).\n\n- Gạch đầu dòng'}
                className={`${FIELD} font-mono text-xs leading-relaxed`}
              />
            )}
            <p className="mt-1 text-[11px] text-slate-400">
              Dùng Markdown. Dán hoặc kéo thả ảnh vào đây để tải lên. HTML thô bị bỏ qua để tránh rủi ro bảo mật trên
              trang công khai.
            </p>
          </div>
        </div>

        <div className="flex gap-2 border-t border-slate-100 px-5 py-4 dark:border-navy-700">
          <button
            onClick={onClose}
            className="flex-1 rounded-xl bg-slate-100 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-200"
          >
            Huỷ
          </button>
          <button
            onClick={() => void save()}
            disabled={busy}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-brand-600 py-2.5 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Lưu
          </button>
        </div>
      </div>
      {library && (
        <MediaLibrary
          onClose={() => setLibrary(null)}
          onPick={(m) => {
            if (library === 'cover') setCoverUrl(m.url);
            else insertImage(m.url, m.originalName);
            setLibrary(null);
          }}
        />
      )}
    </div>
  );
}
