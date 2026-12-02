import { EmptyState, ErrorState } from '../../components/ui/StatePanel';
import { friendlyError } from '@hbac/contract';
import { Check, CheckCheck, Inbox, Library, Loader2, Mail, Megaphone, Search, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/auth';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useSelection } from '../../hooks/use-selection';
import { allIn, someIn } from '../../lib/selection';
import {
  useMarkNotificationsRead, useLinkedNotification, useNotificationFeed, usePendingCounts,
} from '../../services/queries';
import { withAccountDialog } from '../settings/account-dialog';
import { AnnouncementsPanel } from './AnnouncementsPanel';
import { NotificationItem } from './NotificationItem';
import { useOpenNotification } from './use-open-notification';
import { SelectionHeader } from '../../components/ui/SelectionHeader';
import { SelectToggle } from '../../components/ui/SelectToggle';
import { Spinner } from '../../components/ui/Spinner';
import * as ui from '../../components/ui/styles';
import { Tabs, type TabItem } from '../../components/ui/Tabs';
import { FilterPills } from '../../components/ui/FilterPills';
import { AppliedFilter, FilterButton } from '../../components/ui/PhoneFilter';
import { HUB_BAR, HUB_BODY, HUB_FRAME, HUB_HEAD, HUB_LIST, HubNav, NEUTRAL_TINT } from '../../components/ui/HubNav';
import { fold } from '../members/directory-filter';

type Tab = 'inbox' | 'sent';
/** Hộp thư's filter (Plan CU), in the address (?filter=unread|ack). */
type InboxFilter = 'all' | 'unread' | 'ack';

/**
 * Everything members are told, in one place (Plan CU, 28/11/2026: a hub like Tài liệu, Bài viết and Gửi mail): the
 * parts down the left from lg (Hộp thư for everyone, Gửi thông báo for notifications.send; Tự động went to Cài đặt →
 * Thông báo tự động with Plan DN) and, on Hộp thư, its filters; tabs below lg. The part and the filter are in the
 * address (?tab=sent, ?filter=unread), so a link can point at them.
 */
export function NotificationsPage() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const { data: counts } = usePendingCounts();
  const tabs: Array<TabItem<Tab>> = [
    { key: 'inbox', label: 'Hộp thư', count: counts?.unreadNotifications || undefined, alert: true },
    ...(can('notifications.send') ? [{ key: 'sent' as Tab, label: 'Gửi thông báo', short: 'Gửi' }] : []),
  ];
  const asked = params.get('tab') as Tab | 'auto' | null;
  // Tự động is Cài đặt → Thông báo tự động since Plan DN; its old address (in mail and links) opens it there.
  if (asked === 'auto' && can('settings.manage')) {
    return <Navigate replace to={{ pathname: '/notifications', search: withAccountDialog('', 'automation') }} state={{ acct: 1 }} />;
  }
  const tab: Tab = tabs.some((t) => t.key === asked) ? (asked as Tab) : 'inbox';
  const f = params.get('filter');
  const filter: InboxFilter = f === 'unread' || f === 'ack' ? f : 'all';
  const setTab = (k: Tab) => setParams(k === 'inbox' ? {} : { tab: k }, { replace: true });
  const setFilter = (k: InboxFilter) => setParams(k === 'all' ? {} : { filter: k }, { replace: true });

  return (
    <div className={`${HUB_FRAME} max-lg:!rounded-none max-lg:!border-0`} data-testid="notifications-page">
      <HubNav
        label="Thông báo"
        groups={[
          {
            heading: 'Mục',
            value: tab,
            onChange: (k) => setTab(k as Tab),
            items: tabs.map((t) => ({ key: t.key, label: t.label, count: t.count, icon: TAB_LOOK[t.key].icon, tint: TAB_LOOK[t.key].tint })),
          },
          ...(tab === 'inbox'
            ? [{
                heading: 'Lọc',
                value: filter as string,
                onChange: (k: string) => setFilter(k as InboxFilter),
                items: INBOX_FILTERS.map((x) => ({ key: x.key as string, label: x.label, count: x.key === 'unread' ? counts?.unreadNotifications ?? undefined : undefined, icon: x.icon, tint: x.tint })),
              }]
            : []),
        ]}
      />

      <div className={HUB_BODY}>
        {/* Below lg, where the column is not: the parts as tabs. */}
        {tabs.length > 1 && (
          <div className="pt-3 lg:hidden">
            <Tabs label="Thông báo" items={tabs} value={tab} stretch={tabs.length === 3} className="sm:!inline-flex sm:!w-auto" onChange={setTab} />
          </div>
        )}

        {tab === 'sent' ? (
          <div className="pt-3 lg:pt-0"><AnnouncementsPanel /></div>
        ) : (
          <InboxList filter={filter} onFilter={setFilter} />
        )}
      </div>
    </div>
  );
}

/** Each part's and filter's icon and tile in the hub's column (Plan CU), as the Nội dung hubs have theirs. */
const TAB_LOOK: Record<Tab, { icon: LucideIcon; tint: string }> = {
  inbox: { icon: Inbox, tint: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300' },
  sent: { icon: Megaphone, tint: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
};
const INBOX_FILTERS: Array<{ key: InboxFilter; label: string; icon: LucideIcon; tint: string }> = [
  { key: 'all', label: 'Tất cả', icon: Library, tint: NEUTRAL_TINT },
  { key: 'unread', label: 'Chưa đọc', icon: Mail, tint: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300' },
  { key: 'ack', label: 'Cần xác nhận', icon: CheckCheck, tint: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
];

function InboxList({ filter, onFilter }: { filter: InboxFilter; onFilter: (f: InboxFilter) => void }) {
  // Chưa đọc and Cần xác nhận both read the unread feed; Cần xác nhận keeps those asking to be confirmed.
  const feed = useNotificationFeed(filter !== 'all');
  const [params] = useSearchParams();
  const notice = params.get('notice');
  const id = notice && /^[1-9]\d*$/.test(notice) && Number.isSafeInteger(Number(notice) + 1) ? Number(notice) : null;
  const linked = useLinkedNotification(id);
  const [q, setQ] = useState('');
  const { data: counts } = usePendingCounts();
  const markRead = useMarkNotificationsRead();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const openNotification = useOpenNotification();
  const [markBusy, setMarkBusy] = useState<number | null>(null);
  // Chọn (Plan BW): the unread ones that are read by marking them (an announcement asking to be confirmed is not).
  const selection = useSelection<number>();

  const loaded = feed.data?.pages.flatMap((p) => p.items) ?? [];
  if (linked.data) {
    const item = loaded.find((n) => n.id === linked.data?.id) ?? linked.data;
    const previous = loaded.findIndex((n) => n.id === item.id);
    if (previous >= 0) loaded.splice(previous, 1);
    loaded.unshift(item);
  }
  // The search folds accents and reads the title and the text of what is loaded (28/11/2026).
  const needle = fold(q.trim());
  const items = loaded.filter((n) => (filter !== 'ack' || (n.requiresAck && !n.read)) && (!needle || fold(`${n.title} ${n.body}`).includes(needle)));
  const filtering = filter !== 'all' || needle !== '';
  const markable = items.filter((n) => !n.read && !n.requiresAck).map((n) => n.id);
  const markableKey = markable.join(',');
  useEffect(() => {
    selection.keepOnly(markableKey ? markableKey.split(',').map(Number) : []);
  }, [markableKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const unread = counts?.unreadNotifications ?? feed.data?.pages[0]?.unread ?? 0;

  const markOne = async (id: number) => {
    setMarkBusy(id);
    try {
      await markRead.mutateAsync([id]);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setMarkBusy(null);
    }
  };

  // Announcements that ask for confirmation are left unread on purpose.
  const markAll = async () => {
    try {
      const { unread: left } = await markRead.mutateAsync('all');
      if (left > 0) toast.info(`Còn ${left} thông báo cần bạn xác nhận đã đọc`);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  const markChosen = async () => {
    try {
      await markRead.mutateAsync([...selection.selected]);
      selection.exit();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  const filterItems = INBOX_FILTERS.map((x) => ({ key: x.key, label: x.label, count: x.key === 'unread' ? unread : undefined }));
  return (
    <>
      {/* The search and Đánh dấu đã đọc tất cả stay on top while the list scrolls (28/11/2026). */}
      <div className={HUB_BAR}>
        <div className="relative min-w-0 flex-1 sm:max-w-xl">
          <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
          <input type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm thông báo" aria-label="Tìm thông báo" className={`${ui.field} pl-9`} />
        </div>
        <FilterButton allKey={'all' as const} label="Lọc thông báo" items={filterItems} value={filter} onChange={onFilter} />
        <button
          type="button"
          onClick={() => void markAll()}
          disabled={unread === 0 || markRead.isPending}
          aria-label="Đánh dấu đã đọc tất cả"
          title="Đánh dấu đã đọc tất cả"
          // On a phone only the tick (Plan DP): with its words the search was squeezed to "Tìm th" at 360 px.
          className={`${ui.button.secondarySm} ml-auto w-11 shrink-0 !px-0 sm:w-auto sm:!px-3`}
        >
          <Check size={16} aria-hidden /> <span className="hidden sm:inline">Đánh dấu đã đọc tất cả</span>
        </button>
      </div>
      <div className="lg:hidden"><FilterPills className="hidden sm:flex" label="Lọc thông báo" items={filterItems} value={filter} onChange={onFilter} /></div>
      <AppliedFilter allKey={'all' as const} items={filterItems} value={filter} onChange={onFilter} />

    <section aria-label="Hộp thư" className={HUB_LIST}>
      {selection.active ? (
        <SelectionHeader
          className="!top-[4.25rem] border-b border-slate-100 px-3.5 py-2 sm:px-5 dark:border-navy-700"
          count={selection.count}
          noun="thông báo"
          total={markable.length}
          checked={allIn(selection.selected, markable)}
          some={someIn(selection.selected, markable)}
          onToggleAll={() => selection.toggleEvery(markable)}
          busy={markRead.isPending}
          hint="Chọn thông báo chưa đọc"
          onCancel={selection.exit}
          primary={{ label: `Đánh dấu đã đọc ${selection.count}`, short: 'Đã đọc', icon: Check, onClick: () => void markChosen() }}
        />
      ) : (
        <div className={HUB_HEAD}>
          <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
            {filtering ? `${items.length} thông báo` : unread > 0 ? `Hộp thư, ${unread} chưa đọc` : 'Hộp thư'}
          </h2>
          {markable.length > 0 && <SelectToggle quiet active={false} onEnter={selection.enter} onExit={selection.exit} label="Chọn nhiều thông báo để đánh dấu đã đọc" />}
        </div>
      )}

      {id !== null && linked.isError && <ErrorState detail="Chưa tải được thông báo từ liên kết." retry={() => void linked.refetch()} />}
      {id !== null && linked.isSuccess && !linked.data && <p className="p-4 text-sm">Thông báo không còn trong hộp thư của bạn.</p>}
      {(feed.isPending || (id !== null && linked.isPending)) && <Spinner />}
      {feed.isError && items.length === 0 && <ErrorState detail="Chưa tải được hộp thư thông báo." retry={() => void feed.refetch()} />}
      {!feed.isPending && !feed.isError && items.length === 0 && (
        <EmptyState title={needle ? 'Không có thông báo nào khớp' : filter === 'unread' ? 'Không có thông báo chưa đọc' : filter === 'ack' ? 'Không có thông báo cần xác nhận' : 'Chưa có thông báo nào'}
          action={filtering && <button type="button" className={ui.button.secondarySm} onClick={() => { setQ(''); onFilter('all'); }}>Xem tất cả</button>} />
      )}

      <div className="divide-y divide-slate-100 dark:divide-navy-700">
        {items.map((n) => (
          <NotificationItem
            key={n.id}
            n={n}
            onOpen={openNotification}
            onMarkRead={(x) => void markOne(x.id)}
            marking={markBusy === n.id}
            select={selection.active ? { open: markable.includes(n.id), checked: selection.has(n.id), onToggle: () => selection.toggle(n.id) } : undefined}
          />
        ))}
      </div>

      {feed.hasNextPage && (
        <div className="border-t border-slate-100 p-3 text-center dark:border-navy-700">
          <button onClick={() => void feed.fetchNextPage()} disabled={feed.isFetchingNextPage} className={ui.button.secondarySm}>
            {feed.isFetchingNextPage && <Loader2 size={15} className="animate-spin" aria-hidden />} Xem thêm
          </button>
        </div>
      )}
    </section>
    </>
  );
}
