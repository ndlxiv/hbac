import { EmptyState, ErrorState } from '../../components/ui/StatePanel';
import { LendDialog } from '../../components/LendDialog';
import { useAuth } from '../../contexts/auth';
import { POST_CATEGORY_LABELS, TEMP_GRANT_PERMISSION, friendlyError, type AdminPost, type PostCategory, type PostInput } from '@hbac/contract';
import { CalendarDays, CheckCircle2, Clock, ExternalLink, Eye, EyeOff, Images, Library, Megaphone, UserPlus, Newspaper, PenLine, Pencil, Search, Trash2, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { paths } from '../../routes/paths';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useAllPosts, useDeletePost, useSetPostStatus, useUpdatePost, useTempGrants } from '../../services/queries';
import { MediaLibrary } from './MediaLibrary';
import * as ui from '../../components/ui/styles';
import { FilterPopover } from '../../components/ui/FilterBar';
import { dropVariants, srcSetFor } from '../../lib/image-variants';
import { MoreMenu } from '../../components/ui/MoreMenu';
import { Select } from '../../components/ui/Select';
import { SelectBox } from '../../components/ui/SelectBox';
import { SelectionHeader } from '../../components/ui/SelectionHeader';
import { SelectToggle } from '../../components/ui/SelectToggle';
import { HUB_BAR, HUB_BODY, HUB_CARD, HUB_FRAME, HUB_HEAD, HUB_LIST, HUB_ROW_HOVER, HubNav, NEUTRAL_TINT } from '../../components/ui/HubNav';
import { POST_CATEGORIES, POST_STATES, categoryParam, filterPosts, postCounts, postState, readPostFilters, shortDate, splitPending, type PostCategoryFilter, type PostState } from './posts-list';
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
  // Every current member reads the list (Plan DG B); writing, publishing and the library stay with posts.manage.
  const { can } = useAuth();
  const writer = can('posts.manage');
  const canLend = can(TEMP_GRANT_PERMISSION.post);
  const [lending, setLending] = useState(false);
  // One article lent for a while (Plan DG C): Viết bài mới until it is written; the rest stays posts.manage's.
  const lent = useTempGrants().data?.mine.find((g) => g.kind === 'post' && g.state === 'open' && g.objectId === null);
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
  // Unfiltered, what is not public yet stands first as cards; filtered or choosing, everything is in the list.
  const filtering = category !== 'all' || state !== 'all' || q.trim() !== '';
  const { pending, rest } = filtering || selection.active ? { pending: [] as AdminPost[], rest: shown } : splitPending(shown);
  // Pages (Plan BK) in place of "Xem thêm": a new category, state or search starts at page 1.
  const paged = usePaged(rest, { id: 'posts', rowEstimate: wide ? 81 : 90, resetKey: `${category}|${state}|${q}|${selection.active}` });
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
  const categoryItems = [
    { key: 'all' as const, label: 'Tất cả', count: isPending ? undefined : counts.byCategory.all },
    ...POST_CATEGORIES.map((c) => ({ key: c, label: POST_CATEGORY_LABELS[c], count: isPending ? undefined : counts.byCategory[c] })),
  ];

  const writeNew = () => navigate(paths.postNew);
  const edit = (p: AdminPost) => navigate(`/posts/${p.publicId}/edit`);

  // A hub like Tài liệu (Plan CQ 2): the kinds and the states down the left from lg, what is not public yet first as
  // cards while nothing is filtered (as Tài liệu shows what is pinned), then every article one per line.
  return (
    <div className={HUB_FRAME} data-testid="posts-admin">
      <HubNav
        label="Lọc bài viết"
        groups={[
          {
            heading: 'Loại bài',
            value: category,
            onChange: (k) => setFilter('category', categoryParam(k as PostCategoryFilter)),
            items: categoryItems.map((it) => ({ ...it, icon: it.key === 'all' ? Library : CATEGORY_LOOK[it.key].icon, tint: it.key === 'all' ? NEUTRAL_TINT : CATEGORY_LOOK[it.key].tint })),
          },
          {
            heading: 'Trạng thái',
            value: state,
            onChange: (k) => setFilter('status', k),
            items: stateFilter.items.map((it) => ({ key: it.key, label: it.key === 'all' ? 'Tất cả' : it.label, count: it.count, icon: it.key === 'all' ? Library : STATE_LOOK[it.key].icon, tint: it.key === 'all' ? NEUTRAL_TINT : STATE_LOOK[it.key].tint })),
          },
        ]}
      />

      <div className={HUB_BODY}>
        {/* The search and the buttons stay on top while the list scrolls (28/11/2026). */}
        <div className={HUB_BAR}>
          <div className="relative min-w-0 flex-1 sm:max-w-xl">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
            <input value={q} onChange={(e) => setFilter('q', e.target.value)} placeholder="Tìm bài viết" aria-label="Tìm bài viết" enterKeyHint="search" className={`${ui.field} pl-9`} />
          </div>
          <FilterPopover
            label="Lọc bài viết"
            count={(category !== 'all' ? 1 : 0) + (state !== 'all' ? 1 : 0)}
            onClear={() => setParams((current) => {
              const next = new URLSearchParams(current);
              next.delete('category');
              next.delete('status');
              return next;
            }, { replace: true })}
            className="lg:hidden"
            testId="posts-filter-button"
          >
            <div>
              <label htmlFor="posts-filter-category" className={ui.label}>Loại bài</label>
              <Select
                id="posts-filter-category"
                value={category}
                onChange={(e) => setFilter('category', categoryParam(e.target.value as PostCategoryFilter))}
                className={`${ui.field} pr-9`}
              >
                {categoryItems.map((it) => (
                  <option key={it.key} value={it.key}>{it.label}</option>
                ))}
              </Select>
            </div>
            <div>
              <label htmlFor="posts-filter-state" className={ui.label}>Trạng thái</label>
              <Select
                id="posts-filter-state"
                value={state}
                onChange={(e) => setFilter('status', e.target.value)}
                className={`${ui.field} pr-9`}
              >
                {stateFilter.items.map((it) => (
                  <option key={it.key} value={it.key}>{it.label}</option>
                ))}
              </Select>
            </div>
          </FilterPopover>
          {!writer && lent && (
            <button type="button" onClick={writeNew} className={`${ui.button.primary} ml-auto`} data-testid="post-lent-new">
              <Pencil size={16} aria-hidden /> Viết bài mới
            </button>
          )}
          {(writer || canLend) && <div className="ml-auto flex shrink-0 items-center gap-2">
            {canLend && (
              <button type="button" onClick={() => setLending(true)} className={`${ui.button.secondary} hidden md:inline-flex`} data-testid="lend-open-button">
                <UserPlus size={16} aria-hidden /> Cấp tạm
              </button>
            )}
            {writer && <button type="button" onClick={() => setShowLibrary(true)} className={`${ui.button.secondary} hidden md:inline-flex`}>
              <Images size={16} aria-hidden /> Thư viện ảnh
            </button>}
            {/* On a phone the bar's "+" writes one (Plan BY), and the library and Cấp tạm are in the ⋯. */}
            {writer && <button type="button" onClick={writeNew} className={`${ui.button.primary} hidden md:inline-flex`}>
              <Pencil size={16} aria-hidden /> Viết bài mới
            </button>}
            <div className="md:hidden">
              <MoreMenu label="Thao tác khác với bài viết" items={[
                ...(writer ? [{ label: 'Thư viện ảnh', icon: Images, onClick: () => setShowLibrary(true) }] : []),
                ...(canLend ? [{ label: 'Cấp tạm', icon: UserPlus, onClick: () => setLending(true) }] : []),
              ]} />
            </div>
          </div>}
        </div>

        {isPending ? (
          <div className="space-y-2" aria-busy="true">
            {[...Array(3)].map((_, i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-navy-700" />)}
          </div>
        ) : isError && !posts ? (
          <ErrorState detail="Chưa tải được danh sách bài viết." retry={() => void refetch()} />
        ) : list.length === 0 ? (
          <EmptyState title="Chưa có bài viết nào." action={writer ? <button type="button" className={ui.button.primary} onClick={writeNew}>Viết bài đầu tiên</button> : undefined} />
        ) : shown.length === 0 ? (
          <EmptyState title="Không có bài nào khớp" detail="Thử bỏ bộ lọc hoặc dùng từ khoá khác."
            action={<button type="button" onClick={() => setParams({}, { replace: true })} className={ui.button.secondarySm}>Bỏ lọc</button>} />
        ) : (
          <>
            {pending.length > 0 && (
              <section aria-labelledby="posts-pending" className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h2 id="posts-pending" className="flex items-center gap-1.5 text-sm font-bold text-slate-800 dark:text-slate-100">
                    <Clock size={14} aria-hidden className="text-amber-700 dark:text-amber-300" /> Đang chờ đăng
                  </h2>
                  {/* Every article is a card: Chọn stands here, and choosing lays them all out as rows. */}
                  {writer && rest.length === 0 && <SelectToggle quiet active={false} onEnter={selection.enter} onExit={selection.exit} label="Chọn nhiều bài để xử lý cùng lúc" />}
                </div>
                <ul className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3" data-testid="posts-pending">
                  {pending.map((p) => {
                    const st = postState(p);
                    return (
                      <li key={p.id}>
                        <Link to={`/posts/${p.publicId}/edit`} className={HUB_CARD}>
                          <span className="flex items-center gap-2.5">
                            <Cover post={p} className="h-9 w-14" />
                            <span className="min-w-0 flex-1 truncate font-bold text-slate-900 group-hover:text-brand-700 dark:text-slate-100 dark:group-hover:text-brand-300">{p.title}</span>
                          </span>
                          {p.excerpt && <span className="line-clamp-2 text-sm text-slate-600 dark:text-slate-300">{p.excerpt}</span>}
                          <span className="mt-auto flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                            <StateChip post={p} /> {POST_CATEGORY_LABELS[p.category]}{st === 'draft' && p.authorName ? `, ${p.authorName}` : ''}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {/* Every article already in the cards above: no empty list under them. */}
            {(rest.length > 0 || selection.active) && (
            <section aria-label="Danh sách bài viết">
              {/* The list's head; while choosing, the bar of Chọn takes its place in the same height (Plan BW). */}
              <div className={HUB_LIST}>
                {selection.active ? (
                  <SelectionHeader
                    className="!top-[4.25rem] border-b border-slate-100 px-4 py-2 sm:px-5 dark:border-navy-700"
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
                      ...POST_CATEGORIES.map((c) => ({ label: `Chuyển ${selection.count} bài sang ${POST_CATEGORY_LABELS[c]}`, icon: CATEGORY_LOOK[c].icon, onClick: () => void runChosen((rows) => bulk.moveMany(rows, c)) })),
                      { label: `Xoá ${selection.count} bài`, icon: Trash2, danger: true, onClick: () => void runChosen(bulk.deleteMany) },
                    ]}
                  />
                ) : (
                  <div className={HUB_HEAD}>
                    <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      {filtering ? `${shown.length} bài` : pending.length ? 'Bài khác' : 'Tất cả bài viết'}
                    </h2>
                    {writer && <SelectToggle quiet active={false} onEnter={selection.enter} onExit={selection.exit} label="Chọn nhiều bài để xử lý cùng lúc" />}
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
                        className={`relative flex items-center gap-3 px-4 py-3 transition-colors first:border-t first:border-t-transparent sm:gap-4 sm:px-5 cursor-pointer ${selection.active ? '' : HUB_ROW_HOVER} ${selection.has(p.id) ? 'bg-brand-50 dark:bg-brand-500/10' : ''}`}
                      >
                        {/* While choosing the row has no picture to give its place: the tick opens a slot of its own. */}
                        {selection.active && <SelectBox compact checked={selection.has(p.id)} onChange={() => selection.toggle(p.id)} label={`Chọn bài: ${p.title}`} />}
                        <Cover post={p} className="hidden h-12 w-20 sm:block" />
                        <div className="min-w-0 flex-1">
                          {selection.active ? (
                            <span className="block truncate text-sm font-bold text-slate-800 dark:text-slate-100">{p.title}</span>
                          ) : (
                            // The whole row opens the article (as a document's row does): the title's press area is stretched over it
                            // (after:inset-0), so it stays one button for the keyboard; the ⋯ sits above it.
                            <button type="button" onClick={() => (writer ? edit(p) : published && window.open(`/news/${p.slug}`, '_blank', 'noopener'))} disabled={!writer && !published} className="block max-w-full truncate text-left text-sm font-bold disabled:cursor-default text-slate-800 after:absolute after:inset-0 after:content-[''] hover:text-brand-700 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-brand-600 dark:text-slate-100 dark:hover:text-brand-300 dark:focus-visible:after:ring-brand-400">
                              {p.title}
                            </button>
                          )}
                          {p.excerpt && <p className="hidden truncate text-sm text-slate-600 sm:block dark:text-slate-300">{p.excerpt}</p>}
                          {/* Narrower than 2xl the columns are one line under the title, so the title keeps its room. */}
                          <p className={`flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs 2xl:hidden dark:text-slate-400 ${selection.has(p.id) ? 'text-slate-600' : 'text-slate-500'}`}>
                            <StateChip post={p} /> {POST_CATEGORY_LABELS[p.category]}{published && p.publishedAt ? `, ${shortDate(p.publishedAt)}` : ''}
                          </p>
                        </div>
                        <span className="hidden w-24 shrink-0 text-sm text-slate-600 2xl:block dark:text-slate-300">{POST_CATEGORY_LABELS[p.category]}</span>
                        <span className="hidden w-32 shrink-0 2xl:block"><StateChip post={p} /></span>
                        <span className="hidden w-24 shrink-0 text-right text-xs tabular-nums text-slate-500 2xl:block dark:text-slate-400">{published && p.publishedAt ? shortDate(p.publishedAt) : ''}</span>
                        {!selection.active && (writer || published) && (
                          <div className="relative z-[1]">
                          <MoreMenu
                            label={`Thao tác với bài "${p.title}"`}
                            items={!writer ? (published ? [{ label: 'Xem bài', icon: ExternalLink, onClick: () => window.open(`/news/${p.slug}`, '_blank', 'noopener') }] : []) : [
                              { label: 'Sửa', icon: Pencil, onClick: () => edit(p) },
                              { label: published ? 'Gỡ xuống nháp' : 'Đăng bài', icon: published ? EyeOff : Eye, disabled: busy, onClick: () => void togglePublish(p) },
                              ...(published ? [{ label: 'Xem bài', icon: ExternalLink, onClick: () => window.open(`/news/${p.slug}`, '_blank', 'noopener') }] : []),
                              ...POST_CATEGORIES.filter((c) => c !== p.category).map((c) => ({
                                label: `Chuyển sang ${POST_CATEGORY_LABELS[c]}`,
                                icon: CATEGORY_LOOK[c].icon,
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
            </section>
            )}
          </>
        )}
      </div>

      {lending && <LendDialog kind="post" onClose={() => setLending(false)} />}
      {showLibrary && <MediaLibrary onClose={() => setShowLibrary(false)} />}
    </div>
  );
}

/** The cover, small (a resized copy, never the upload itself); a soft brand tile when there is none. */
function Cover({ post, className }: { post: AdminPost; className: string }) {
  return (
    <span aria-hidden className={`${className} shrink-0 overflow-hidden rounded-lg bg-gradient-to-br from-brand-100 to-brand-300 dark:from-navy-700 dark:to-brand-900`}>
      {post.coverUrl && (
        <img src={post.coverUrl} srcSet={srcSetFor(post.coverUrl, [96, 192], 192)} sizes="96px" alt="" loading="lazy" decoding="async" onError={(e) => dropVariants(e.currentTarget, String(post.coverUrl))} className="h-full w-full object-cover" />
      )}
    </span>
  );
}

/** The state in words, "Hẹn 03/10 09:00" for a scheduled one. */
function StateChip({ post }: { post: AdminPost }) {
  const st = postState(post);
  return (
    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-bold ${STATE_CHIP[st]}`}>
      {st === 'scheduled' && post.scheduledAt ? `Hẹn ${post.scheduledAt.slice(8, 10)}/${post.scheduledAt.slice(5, 7)} ${post.scheduledAt.slice(11, 16)}` : STATE_LABEL[st]}
    </span>
  );
}

const STATE_LABEL: Record<PostState, string> = { published: 'Đã đăng', scheduled: 'Hẹn giờ', draft: 'Nháp' };

const STATE_CHIP: Record<PostState, string> = {
  published: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  scheduled: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  draft: 'bg-slate-200 text-slate-600 dark:bg-navy-700 dark:text-slate-300',
};

/** Each kind's icon and tile, as Tài liệu's groups have theirs (`CATEGORY_LOOK`). */
const CATEGORY_LOOK: Record<PostCategory, { icon: LucideIcon; tint: string }> = {
  'tin-tuc': { icon: Newspaper, tint: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300' },
  'thong-bao': { icon: Megaphone, tint: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  'su-kien': { icon: CalendarDays, tint: 'bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300' },
};

const STATE_LOOK: Record<PostState, { icon: LucideIcon; tint: string }> = {
  published: { icon: CheckCircle2, tint: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  scheduled: { icon: Clock, tint: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  draft: { icon: PenLine, tint: NEUTRAL_TINT },
};

export type { PostInput };
