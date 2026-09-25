import { POST_CATEGORY_LABELS, friendlyError, type AdminPost, type PostCategory, type PostInput } from '@hbac/contract';
import { Eye, Loader2, Pencil, Save, X } from 'lucide-react';
import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useCreatePost, useUpdatePost } from '../../services/queries';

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
            <label htmlFor="post-cover" className={LABEL}>Ảnh bìa (URL)</label>
            <input
              id="post-cover"
              value={coverUrl}
              onChange={(e) => setCoverUrl(e.target.value)}
              placeholder="https://…"
              className={FIELD}
            />
            <p className="mt-1 text-[11px] text-slate-400">
              Phải là link https. Link chia sẻ Google Drive được tự chuyển sang dạng ảnh trực tiếp.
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
            <label htmlFor="post-body" className={LABEL}>Nội dung (Markdown)</label>
            {preview ? (
              <div className="min-h-[240px] rounded-xl border border-slate-200 bg-white p-4 text-sm leading-relaxed text-slate-700 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-300 [&_h2]:mt-4 [&_h2]:text-xl [&_h2]:font-bold [&_li]:ml-5 [&_ul]:list-disc [&_a]:text-brand-600 [&_a]:underline">
                <ReactMarkdown>{body || '_Chưa có nội dung_'}</ReactMarkdown>
              </div>
            ) : (
              <textarea
                id="post-body"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={14}
                placeholder={'## Tiêu đề mục\n\nNội dung. **In đậm**, *nghiêng*, [liên kết](https://...).\n\n- Gạch đầu dòng'}
                className={`${FIELD} font-mono text-xs leading-relaxed`}
              />
            )}
            <p className="mt-1 text-[11px] text-slate-400">
              Dùng Markdown. HTML thô bị bỏ qua để tránh rủi ro bảo mật trên trang công khai.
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
    </div>
  );
}
