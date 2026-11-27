import { EmptyState, ErrorState } from '../../components/ui/StatePanel';
import { POST_CATEGORY_LABELS, friendlyError, type AdminPost, type PostCategory, type PostInput } from '@hbac/contract';
import { CalendarDays, ExternalLink, Eye, EyeOff, FileText, Images, Megaphone, Newspaper, Pencil, Search, Trash2, type LucideIcon } from 'lucide-react';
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
import { SelectBox } from '../../components/ui/SelectBox';
import { SelectionHeader } from '../../components/ui/SelectionHeader';
import { SelectToggle } from '../../components/ui/SelectToggle';
import { AppliedFilter, FilterButton } from '../../components/ui/PhoneFilter';
import { PageHeader } from '../../components/ui/PageHeader';
import { Tabs } from '../../components/ui/Tabs';
import { POST_CATEGORIES, POST_STATES, categoryParam, filterPosts, postCounts, postState, readPostFilters, shortDate, type PostState } from './posts-list';
import { useMediaQuery } from '../../hooks/use-media-query';
import { useSelection } from '../../hooks/use-selection';
import { allIn, someIn } from '../../lib/selection';
import { useBulkPosts } from './use-bulk-posts';
import { PageBar } from '../../components/ui/PageBar';
import { usePaged } from '../../hooks/use-paged';

export function PostsAdmin() {
  const { data: posts, isPending, isError, refetch } = useAllPosts();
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
  // Chọn (Plan BW): several articles at once, whatever their state.
  const selection = useSelection<number>();
  const bulk = useBulkPosts();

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
  const counts = postCounts(list, category, state);
  const shown = filterPosts(list, category, state, q);
  // Pages (Plan BK) in place of "Xem thêm": a new category, state or search starts at page 1.
  const paged = usePaged(shown, { id: 'posts', rowEstimate: wide ? 81 : 90, resetKey: `${category}|${state}|${q}` });
  // What is chosen is on the page shown; a new page, filter or a deleted article lets the others go.
  const pageIds = paged.rows.map((p) => p.id);
  const pageKey = pageIds.join(',');
  useEffect(() => {
    selection.keepOnly(pageKey ? pageKey.split(',').map(Number) : []);
  }, [pageKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const chosen = paged.rows.filter((p) => selection.has(p.id));
  const runChosen = async (job: (picked: typeof chosen) => Promise<boolean>) => {
    if (await job(chosen)) selection.exit();
  };

  const stateFilter = {
    label: 'Lọc theo trạng thái',
    value: state,
    onChange: (k: typeof state) => setFilter('status', k),
    items: (['all', ...POST_STATES] as const).map((k) => ({ key: k, label: k === 'all' ? 'Mọi trạng thái' : STATE_LABEL[k], short: k === 'all' ? 'Tất cả' : undefined, count: isPending ? undefined : counts.byState[k] })),
  };

  return (
    <div className={`${ui.page.manage} ${ui.stack}`} data-testid="posts-admin">
      <PageHeader
        icon={FileText}
        title="Bài viết"
        className="hidden md:flex"
        description="Tin tức, thông báo và sự kiện trên trang công khai của CLB."
        actions={
          <>
            <button type="button" onClick={() => setShowLibrary(true)} className={ui.button.secondary}>
              <Images size={16} /> Thư viện ảnh
            </button>
            {/* On a phone the bar's "+" writes one (Plan BY). */}
            <button type="button" onClick={() => navigate(paths.postNew)} className={`${ui.button.primary} hidden md:inline-flex`}>
              <Pencil size={16} aria-hidden /> Viết bài mới
            </button>
          </>
        }
      />

      {/* The bars stand from the first frame, counts filled in when the list arrives: the list no longer drops under them (CLS 0.1). */}
      {(isPending || list.length > 0) && (
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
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
          {/* On a phone the title row is gone, so the list stands first (Plan BY); the library is one press away here. */}
          <div className="md:hidden">
            <MoreMenu label="Thao tác khác với bài viết" items={[{ label: 'Thư viện ảnh', icon: Images, onClick: () => setShowLibrary(true) }]} />
          </div>
        </div>
      )}

      {isPending ? (
        <div className="space-y-2">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-slate-200 dark:bg-navy-800" />
          ))}
        </div>
      ) : isError && !posts ? (
        <ErrorState detail="Chưa tải được danh sách bài viết." retry={() => void refetch()} />
      ) : list.length === 0 ? (
        <EmptyState title="Chưa có bài viết nào." detail="Soạn bản nháp để lưu nội dung trước khi đăng lên trang tin."
          action={<button type="button" className={ui.button.primary} onClick={() => navigate(paths.postNew)}>Viết bài đầu tiên</button>} />
      ) : shown.length === 0 ? (
        <div className={`${ui.card} !p-0 overflow-hidden`}>
          {/* The state pills and the search in the list's head (as drawn, Plan BD). */}
          <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:px-5 lg:flex-row lg:items-center dark:border-navy-700">
            <FilterPills className="hidden sm:flex" {...stateFilter} />
            <div className="flex items-center gap-2 lg:ml-auto">
              <div className="relative min-w-0 flex-1 lg:w-72 lg:flex-none">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
                <input value={q} onChange={(e) => setFilter('q', e.target.value)} placeholder="Tìm bài viết" aria-label="Tìm bài viết" className={`${ui.field} pl-9`} />
              </div>
              <FilterButton allKey={'all' as const} {...stateFilter} />
            </div>
            <AppliedFilter allKey={'all' as const} items={stateFilter.items} value={stateFilter.value} onChange={stateFilter.onChange} />
          </div>
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">Không có bài nào khớp.</p>
            <button type="button" onClick={() => setParams({}, { replace: true })} className={ui.button.secondarySm}>Bỏ lọc</button>
          </div>
        </div>
      ) : (
        <div className={`${ui.card} !p-0 overflow-clip`}>
          {/* The state pills and the search in the list's head (as drawn, Plan BD); while choosing, the bar of Chọn takes its place. */}
          {selection.active ? (
            <SelectionHeader
              className="border-b border-slate-100 px-3 py-2 sm:px-4 dark:border-navy-700"
              count={selection.count}
              noun="bài"
              total={pageIds.length}
              checked={allIn(selection.selected, pageIds)}
              some={someIn(selection.selected, pageIds)}
              onToggleAll={() => selection.toggleEvery(pageIds)}
              busy={bulk.busy}
              hint="Chọn bài cần xử lý"
              onCancel={selection.exit}
              moreLabel="Thao tác"
              more={[
                { label: `Gỡ ${selection.count} bài xuống nháp`, icon: EyeOff, onClick: () => void runChosen(bulk.unpublishMany) },
                ...POST_CATEGORIES.map((c) => ({ label: `Chuyển ${selection.count} bài sang ${POST_CATEGORY_LABELS[c]}`, icon: CATEGORY_ICON[c], onClick: () => void runChosen((rows) => bulk.moveMany(rows, c)) })),
                { label: `Xoá ${selection.count} bài`, icon: Trash2, danger: true, onClick: () => void runChosen(bulk.deleteMany) },
              ]}
            />
          ) : (
          <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:px-5 lg:flex-row lg:items-center dark:border-navy-700">
            <FilterPills className="hidden sm:flex" {...stateFilter} />
            <div className="flex items-center gap-2 lg:ml-auto">
              <div className="relative min-w-0 flex-1 lg:w-72 lg:flex-none">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
                <input value={q} onChange={(e) => setFilter('q', e.target.value)} placeholder="Tìm bài viết" aria-label="Tìm bài viết" className={`${ui.field} pl-9`} />
              </div>
              <FilterButton allKey={'all' as const} {...stateFilter} />
              <SelectToggle quiet active={false} onEnter={selection.enter} onExit={selection.exit} label="Chọn nhiều bài để xử lý cùng lúc" />
            </div>
            <AppliedFilter allKey={'all' as const} items={stateFilter.items} value={stateFilter.value} onChange={stateFilter.onChange} />
          </div>
          )}
          {/* The first row carries an unseen top line like the others, so a page's height is rows times the first row's (Plan BK). */}
          <ul ref={paged.listRef} style={paged.minHeight ? { minHeight: paged.minHeight } : undefined} className="divide-y divide-slate-100 dark:divide-navy-700" data-testid="posts-list">
            {paged.rows.map((p) => {
              const st = postState(p);
              const published = st === 'published';
              const busy = busyId === p.id;
              return (
                <li
                  key={p.id}
                  data-testid="post-row"
                  onClick={selection.active ? () => selection.toggle(p.id) : undefined}
                  className={`flex items-center gap-4 px-4 py-3 sm:px-5 first:border-t first:border-t-transparent ${selection.active ? 'cursor-pointer' : ''} ${selection.has(p.id) ? 'bg-brand-50 dark:bg-brand-500/10' : ''}`}
                >
                  {/* While choosing the row has no picture to give its place: the tick opens a slot of its own. */}
                  {selection.active && <SelectBox compact checked={selection.has(p.id)} onChange={() => selection.toggle(p.id)} label={`Chọn bài: ${p.title}`} />}
                  {/* The cover, small (a resized copy, never the upload itself), from sm (as drawn). */}
                  <span aria-hidden className="hidden h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-gradient-to-br from-brand-100 to-brand-300 sm:block dark:from-navy-700 dark:to-brand-900">
                    {p.coverUrl && (
                      <img src={p.coverUrl} srcSet={srcSetFor(p.coverUrl, [96, 192], 192)} sizes="96px" alt="" loading="lazy" decoding="async" onError={(e) => dropVariants(e.currentTarget, String(p.coverUrl))} className="h-full w-full object-cover" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {/* As drawn (Plan BF): the state as a chip in words, the category as a grey tag. */}
                      <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${STATE_CHIP[st]}`}>
                        {st === 'scheduled' && p.scheduledAt ? `Hẹn ${p.scheduledAt.slice(8, 10)}/${p.scheduledAt.slice(5, 7)} ${p.scheduledAt.slice(11, 16)}` : STATE_LABEL[st]}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-navy-700 dark:text-slate-300">
                        {POST_CATEGORY_LABELS[p.category]}
                      </span>
                    </div>
                    {selection.active ? (
                      <span className="mt-1 block min-h-6 max-w-full text-left text-sm font-bold text-slate-800 line-clamp-2 sm:truncate dark:text-slate-100">{p.title}</span>
                    ) : (
                      <button type="button" onClick={() => navigate(`/posts/${p.publicId}/edit`)} className="mt-1 block min-h-6 max-w-full text-left text-sm font-bold text-slate-800 line-clamp-2 hover:text-brand-700 sm:truncate dark:text-slate-100 dark:hover:text-brand-300">
                        {p.title}
                      </button>
                    )}
                    <p className={`truncate text-xs dark:text-slate-400 ${selection.has(p.id) ? 'text-slate-600' : 'text-slate-500'}`}>
                      {published && p.publishedAt ? `Đăng ${shortDate(p.publishedAt)}, ` : st === 'scheduled' ? 'Hẹn đăng, ' : 'Chưa đăng, '}{p.authorName ? `${p.authorName}, ` : ''}<span className="font-mono">/news/{p.slug}</span>
                    </p>
                  </div>

                  {!selection.active && (
                  <div className="flex shrink-0 items-center gap-1.5">
                    {/* A phone keeps the title's room: publishing and editing are in the ⋯ menu there. */}
                    <button type="button" onClick={() => navigate(`/posts/${p.publicId}/edit`)} title="Sửa" aria-label="Sửa" className={`${ui.iconButton} hidden sm:grid`}>
                      <Pencil size={16} />
                    </button>
                    <MoreMenu
                      label={`Thao tác với bài "${p.title}"`}
                      items={[
                        ...(wide ? [] : [{ label: 'Sửa', icon: Pencil, onClick: () => navigate(`/posts/${p.publicId}/edit`) }]),
                        { label: published ? 'Gỡ xuống nháp' : 'Đăng bài', icon: published ? EyeOff : Eye, disabled: busy, onClick: () => void togglePublish(p) },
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
                  )}
                </li>
              );
            })}
          </ul>
          <PageBar paged={paged} noun="bài" />
        </div>
      )}

      {showLibrary && <MediaLibrary onClose={() => setShowLibrary(false)} />}
    </div>
  );
}

const STATE_LABEL: Record<PostState, string> = { published: 'Đã đăng', scheduled: 'Hẹn giờ', draft: 'Nháp' };

const STATE_CHIP: Record<PostState, string> = {
  published: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  scheduled: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  draft: 'bg-slate-200 text-slate-600 dark:bg-navy-700 dark:text-slate-300',
};

const CATEGORY_ICON: Record<PostCategory, LucideIcon> = { 'tin-tuc': Newspaper, 'thong-bao': Megaphone, 'su-kien': CalendarDays };

export type { PostInput };
