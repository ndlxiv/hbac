import { POST_CATEGORY_LABELS, friendlyError, type AdminPost, type PostCategory, type PostInput } from '@hbac/contract';
import { CalendarClock, CalendarDays, ExternalLink, Eye, EyeOff, FileText, Images, Loader2, Megaphone, Newspaper, Pencil, Plus, Search, Trash2, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { paths } from '../../routes/paths';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useAllPosts, useDeletePost, useSetPostStatus, useUpdatePost } from '../../services/queries';
import { MediaLibrary } from './MediaLibrary';
import * as ui from '../../components/ui/styles';
import { FilterPills } from '../../components/ui/FilterPills';
import { dropVariants, srcSetFor } from '../../lib/image-variants';
import { MoreMenu } from '../../components/ui/MoreMenu';
import { PageHeader } from '../../components/ui/PageHeader';
import { Tabs } from '../../components/ui/Tabs';
import { POST_CATEGORIES, POST_STATES, categoryParam, filterPosts, postCounts, postState, readPostFilters, shortDate, type PostState } from './posts-list';
import { useMediaQuery } from '../../hooks/use-media-query';

export function PostsAdmin() {
  const { data: posts, isPending } = useAllPosts();
  const wide = useMediaQuery('(min-width: 640px)');
  const setStatus = useSetPostStatus();
  const remove = useDeletePost();
  const update = useUpdatePost();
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

  const moveTo = async (p: AdminPost, category: PostCategory) => {
    if (p.status === 'PUBLISHED') {
      const ok = await confirm(`Chuyển bài "${p.title}" sang mục ${POST_CATEGORY_LABELS[category]}? Trang tin tức sẽ xếp bài vào mục này.`, {
        title: 'Đổi loại bài',
        confirmText: 'Chuyển',
      });
      if (!ok) return;
    }
    setBusyId(p.id);
    try {
      await update.mutateAsync({
        postId: p.id,
        data: { title: p.title, slug: p.slug, excerpt: p.excerpt, body: p.body, coverUrl: p.coverUrl ?? undefined, category },
      });
      toast.success(`Đã chuyển sang ${POST_CATEGORY_LABELS[category]}`);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setBusyId(null);
    }
  };

  // Filters live in the address (/posts?category=thong-bao&status=published), so a link keeps them.
  const [params, setParams] = useSearchParams();
  const { category, state, q } = readPostFilters(params);
  const setFilter = (key: 'category' | 'status' | 'q', value: string) => {
    const next = new URLSearchParams(params);
    if (!value || value === 'all') next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => setLimit(PAGE), [category, state, q]);
  const counts = postCounts(list, category, state);
  const shown = filterPosts(list, category, state, q);

  return (
    <div className={`${ui.page.manage} ${ui.stack}`} data-testid="posts-admin">
      <PageHeader
        icon={FileText}
        title="Bài viết"
        description="Tin tức, thông báo và sự kiện trên trang công khai của CLB."
        actions={
          <>
            <button type="button" onClick={() => setShowLibrary(true)} className={ui.button.secondary}>
              <Images size={16} /> Thư viện ảnh
            </button>
            <button type="button" onClick={() => navigate(paths.postNew)} className={ui.button.primary}>
              <Plus size={16} /> Viết bài mới
            </button>
          </>
        }
      />

      {/* The bars stand from the first frame, counts filled in when the list arrives: the list no longer drops under them (CLS 0.1). */}
      {(isPending || list.length > 0) && (
        <div className="space-y-3">
          <Tabs
            label="Loại bài"
            value={category}
            onChange={(k) => setFilter('category', categoryParam(k))}
            items={[
              { key: 'all', label: 'Tất cả', count: isPending ? undefined : counts.byCategory.all },
              ...POST_CATEGORIES.map((c) => ({ key: c, label: POST_CATEGORY_LABELS[c], count: isPending ? undefined : counts.byCategory[c] })),
            ]}
          />
        </div>
      )}

      {isPending ? (
        <div className="space-y-2">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-slate-200 dark:bg-navy-800" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 py-12 text-center text-sm text-slate-500 dark:text-slate-400 dark:border-navy-700">
          Chưa có bài viết nào. Bấm &quot;Viết bài mới&quot; để bắt đầu.
        </p>
      ) : shown.length === 0 ? (
        <div className={`${ui.card} !p-0 overflow-hidden`}>
          {/* The state pills and the search in the list's head (as drawn, Plan BD). */}
          <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:px-5 lg:flex-row lg:items-center dark:border-navy-700">
            <FilterPills
              label="Lọc theo trạng thái"
              value={state}
              onChange={(k) => setFilter('status', k)}
              items={(['all', ...POST_STATES] as const).map((k) => ({ key: k, label: k === 'all' ? 'Mọi trạng thái' : STATE_LABEL[k], count: isPending ? undefined : counts.byState[k] }))}
            />
            <div className="relative lg:ml-auto lg:w-72">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
              <input value={q} onChange={(e) => setFilter('q', e.target.value)} placeholder="Tìm tiêu đề, đường dẫn, tác giả" aria-label="Tìm bài viết" className={`${ui.field} pl-9`} />
            </div>
          </div>
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">Không có bài nào khớp.</p>
            <button type="button" onClick={() => setParams({}, { replace: true })} className={ui.button.secondarySm}>Bỏ lọc</button>
          </div>
        </div>
      ) : (
        <div className={`${ui.card} !p-0 overflow-hidden`}>
          {/* The state pills and the search in the list's head (as drawn, Plan BD). */}
          <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:px-5 lg:flex-row lg:items-center dark:border-navy-700">
            <FilterPills
              label="Lọc theo trạng thái"
              value={state}
              onChange={(k) => setFilter('status', k)}
              items={(['all', ...POST_STATES] as const).map((k) => ({ key: k, label: k === 'all' ? 'Mọi trạng thái' : STATE_LABEL[k], count: isPending ? undefined : counts.byState[k] }))}
            />
            <div className="relative lg:ml-auto lg:w-72">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
              <input value={q} onChange={(e) => setFilter('q', e.target.value)} placeholder="Tìm tiêu đề, đường dẫn, tác giả" aria-label="Tìm bài viết" className={`${ui.field} pl-9`} />
            </div>
          </div>
          <ul className="divide-y divide-slate-100 dark:divide-navy-700" data-testid="posts-list">
            {shown.slice(0, limit).map((p) => {
              const st = postState(p);
              const published = st === 'published';
              const busy = busyId === p.id;
              const CatIcon = CATEGORY_ICON[p.category];
              return (
                <li key={p.id} data-testid="post-row" className="flex items-center gap-4 px-4 py-3 sm:px-5">
                  {/* The cover, small (a resized copy, never the upload itself), from sm (as drawn). */}
                  <span aria-hidden className="hidden h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-gradient-to-br from-brand-100 to-brand-300 sm:block dark:from-navy-700 dark:to-brand-900">
                    {p.coverUrl && (
                      <img src={p.coverUrl} srcSet={srcSetFor(p.coverUrl, [96, 192], 192)} sizes="96px" alt="" loading="lazy" decoding="async" onError={(e) => dropVariants(e.currentTarget, String(p.coverUrl))} className="h-full w-full object-cover" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-bold uppercase tracking-wide ${STATE_CHIP[st]}`}>
                        {st === 'scheduled' && p.scheduledAt ? (
                          <span className="flex items-center gap-1"><CalendarClock size={11} /> Hẹn {p.scheduledAt.slice(8, 10)}/{p.scheduledAt.slice(5, 7)} {p.scheduledAt.slice(11, 16)}</span>
                        ) : STATE_LABEL[st]}
                      </span>
                      <span className="flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-bold text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                        <CatIcon size={11} /> {POST_CATEGORY_LABELS[p.category]}
                      </span>
                    </div>
                    <button type="button" onClick={() => navigate(`/posts/${p.id}/edit`)} className="mt-1 block min-h-6 max-w-full text-left text-sm font-bold text-slate-800 line-clamp-2 hover:text-brand-700 sm:truncate dark:text-slate-100 dark:hover:text-brand-300">
                      {p.title}
                    </button>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {published && p.publishedAt ? `Đăng ${shortDate(p.publishedAt)} · ` : ''}{p.authorName ? `${p.authorName} · ` : ''}<span className="font-mono">/news/{p.slug}</span>
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {/* A phone keeps the title's room: publishing and editing are in the ⋯ menu there. */}
                    <button
                      type="button"
                      onClick={() => void togglePublish(p)}
                      disabled={busy}
                      title={published ? 'Gỡ xuống nháp' : 'Đăng bài'}
                      aria-label={published ? 'Gỡ xuống nháp' : 'Đăng bài'}
                      className={`${ui.iconButton} hidden sm:grid`}
                    >
                      {busy ? <Loader2 size={16} className="animate-spin" /> : published ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                    <button type="button" onClick={() => navigate(`/posts/${p.id}/edit`)} title="Sửa" aria-label="Sửa" className={`${ui.iconButton} hidden sm:grid`}>
                      <Pencil size={16} />
                    </button>
                    <MoreMenu
                      label={`Thao tác với bài "${p.title}"`}
                      items={[
                        ...(wide ? [] : [
                          { label: 'Sửa', icon: Pencil, onClick: () => navigate(`/posts/${p.id}/edit`) },
                          { label: published ? 'Gỡ xuống nháp' : 'Đăng bài', icon: published ? EyeOff : Eye, disabled: busy, onClick: () => void togglePublish(p) },
                        ]),
                        ...(published ? [{ label: 'Xem bài', icon: ExternalLink, onClick: () => window.open(`/news/${p.slug}`, '_blank', 'noopener') }] : []),
                        ...POST_CATEGORIES.filter((c) => c !== p.category).map((c) => ({
                          label: `Chuyển sang ${POST_CATEGORY_LABELS[c]}`,
                          icon: CATEGORY_ICON[c],
                          disabled: busy,
                          onClick: () => void moveTo(p, c),
                        })),
                        { label: 'Xoá', icon: Trash2, danger: true, disabled: busy, onClick: () => void handleDelete(p) },
                      ]}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
          {shown.length > limit && (
            <div className="border-t border-slate-100 p-3 text-center dark:border-navy-700">
              <button type="button" onClick={() => setLimit((n) => n + PAGE)} className={ui.button.secondarySm}>
                Xem thêm ({shown.length - limit} bài)
              </button>
            </div>
          )}
        </div>
      )}

      {showLibrary && <MediaLibrary onClose={() => setShowLibrary(false)} />}
    </div>
  );
}

const PAGE = 30;

const STATE_LABEL: Record<PostState, string> = { published: 'Đã đăng', scheduled: 'Hẹn giờ', draft: 'Nháp' };

const STATE_CHIP: Record<PostState, string> = {
  published: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  scheduled: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  draft: 'bg-slate-200 text-slate-600 dark:bg-navy-700 dark:text-slate-300',
};

const CATEGORY_ICON: Record<PostCategory, LucideIcon> = { 'tin-tuc': Newspaper, 'thong-bao': Megaphone, 'su-kien': CalendarDays };

export type { PostInput };
