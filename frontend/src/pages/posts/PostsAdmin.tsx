import { POST_CATEGORY_LABELS, friendlyError, type AdminPost, type PostCategory, type PostInput } from '@hbac/contract';
import { CalendarClock, Eye, EyeOff, FileText, Images, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { paths } from '../../routes/paths';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useAllPosts, useDeletePost, useSetPostStatus } from '../../services/queries';
import { MediaLibrary } from './MediaLibrary';
import * as ui from '../../components/ui/styles';

export function PostsAdmin() {
  const { data: posts, isPending } = useAllPosts();
  const setStatus = useSetPostStatus();
  const remove = useDeletePost();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();

  const navigate = useNavigate();
  const [busyId, setBusyId] = useState<number | null>(null);
  const [showLibrary, setShowLibrary] = useState(false);

  const list = posts ?? [];

  const togglePublish = async (p: AdminPost) => {
    const publishing = p.status !== 'PUBLISHED';
    if (publishing) {
      const ok = await confirm(`Đăng bài "${p.title}"? Bài sẽ hiện công khai trên trang tin tức.`, {
        title: 'Đăng bài',
        confirmText: 'Đăng',
      });
      if (!ok) return;
    }
    setBusyId(p.id);
    try {
      await setStatus.mutateAsync({ postId: p.id, published: publishing });
      toast.success(publishing ? 'Đã đăng bài' : 'Đã gỡ bài xuống nháp');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (p: AdminPost) => {
    const ok = await confirm(`Xoá hẳn bài "${p.title}"? Không khôi phục được.`, {
      title: 'Xoá bài viết',
      danger: true,
      confirmText: 'Xoá',
    });
    if (!ok) return;
    setBusyId(p.id);
    try {
      await remove.mutateAsync(p.id);
      toast.success('Đã xoá bài viết');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className={`${ui.page.manage} space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800 dark:text-slate-100">
          <FileText size={20} className="text-brand-600 dark:text-brand-400" /> Bài viết
        </h2>
        <div className="flex gap-2">
          <button
            onClick={() => setShowLibrary(true)}
            className="flex items-center gap-2 rounded-xl bg-slate-100 px-4 min-h-11 py-2 text-sm font-bold text-slate-600 transition-colors hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-200 dark:hover:bg-navy-600"
          >
            <Images size={16} /> Thư viện ảnh
          </button>
          <button
            onClick={() => navigate(paths.postNew)}
            className="flex items-center gap-2 rounded-xl bg-brand-600 px-4 min-h-11 py-2 text-sm font-bold text-white transition-colors hover:bg-brand-700"
          >
            <Plus size={16} /> Viết bài mới
          </button>
        </div>
      </div>

      {isPending ? (
        <div className="space-y-2">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-slate-200 dark:bg-navy-800" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 py-12 text-center text-sm text-slate-400 dark:border-navy-700">
          Chưa có bài viết nào. Bấm &quot;Viết bài mới&quot; để bắt đầu.
        </p>
      ) : (
        <div className="space-y-2">
          {list.map((p) => {
            const published = p.status === 'PUBLISHED';
            const busy = busyId === p.id;
            return (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                        published
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                          : 'bg-slate-200 text-slate-600 dark:bg-navy-700 dark:text-slate-300'
                      }`}
                    >
                      {published ? 'Đã đăng' : 'Nháp'}
                    </span>
                    {!published && p.scheduledAt && (
                      <span className="flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-bold text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                        <CalendarClock size={11} /> Hẹn đăng {p.scheduledAt.slice(8, 10)}/{p.scheduledAt.slice(5, 7)} {p.scheduledAt.slice(11, 16)}
                      </span>
                    )}
                    <span className="text-[11px] font-semibold text-brand-600 dark:text-brand-400">
                      {POST_CATEGORY_LABELS[p.category as PostCategory]}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-sm font-bold text-slate-800 dark:text-slate-100">{p.title}</p>
                  <p className="truncate font-mono text-xs text-slate-400">/news/{p.slug}</p>
                </div>

                <div className="flex shrink-0 gap-1.5">
                  <button
                    onClick={() => void togglePublish(p)}
                    disabled={busy}
                    title={published ? 'Gỡ xuống nháp' : 'Đăng bài'}
                    aria-label={published ? 'Gỡ xuống nháp' : 'Đăng bài'}
                    className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 disabled:opacity-50 dark:bg-navy-700 dark:text-slate-300"
                  >
                    {busy ? <Loader2 size={16} className="animate-spin" /> : published ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                  <button
                    onClick={() => navigate(`/posts/${p.id}/edit`)}
                    title="Sửa"
                    aria-label="Sửa"
                    className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-600 text-white hover:bg-brand-700"
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    onClick={() => void handleDelete(p)}
                    disabled={busy}
                    title="Xoá"
                    aria-label="Xoá"
                    className="flex h-10 w-10 items-center justify-center rounded-lg bg-rose-100 text-rose-700 hover:bg-rose-200 disabled:opacity-50 dark:bg-rose-500/15 dark:text-rose-300"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showLibrary && <MediaLibrary onClose={() => setShowLibrary(false)} />}
    </div>
  );
}

export type { PostInput };
