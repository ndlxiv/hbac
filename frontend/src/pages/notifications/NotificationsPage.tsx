import { EmptyState, ErrorState } from '../../components/ui/StatePanel';
import { friendlyError } from '@hbac/contract';
import { Check, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/auth';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useSelection } from '../../hooks/use-selection';
import { allIn, someIn } from '../../lib/selection';
import {
  useAppData, useMarkNotificationsRead, useNotificationFeed, usePendingCounts,
} from '../../services/queries';
import { SchedulesPanel } from '../settings/SchedulesPanel';
import { MailKindsPanel } from '../settings/MailKindsPanel';
import { AnnouncementsPanel } from './AnnouncementsPanel';
import { NotificationItem } from './NotificationItem';
import { useOpenNotification } from './use-open-notification';
import { SelectionHeader } from '../../components/ui/SelectionHeader';
import { SelectToggle } from '../../components/ui/SelectToggle';
import { Spinner } from '../../components/ui/Spinner';
import * as ui from '../../components/ui/styles';
import { Tabs, type TabItem } from '../../components/ui/Tabs';

type Tab = 'inbox' | 'sent' | 'auto';

/**
 * Everything members are told, in one place: the inbox (everyone), the
 * announcements one sends (notifications.send), and the automatic reminders
 * (settings.manage; moved here from Cài đặt, Plan Y). The tab is in the URL
 * (?tab=auto) so a link can point at it.
 */
export function NotificationsPage() {
  const { can } = useAuth();
  const { data: appData } = useAppData();
  const [params, setParams] = useSearchParams();
  const { data: counts } = usePendingCounts();
  const tabs: Array<TabItem<Tab>> = [
    { key: 'inbox', label: 'Hộp thư', count: counts?.unreadNotifications || undefined, alert: true },
    ...(can('notifications.send') ? [{ key: 'sent' as Tab, label: 'Gửi thông báo', short: 'Gửi' }] : []),
    ...(can('settings.manage') ? [{ key: 'auto' as Tab, label: 'Tự động' }] : []),
  ];
  const asked = params.get('tab') as Tab | null;
  const tab: Tab = tabs.some((t) => t.key === asked) ? asked! : 'inbox';

  return (
    // One width for all three tabs (27/10/2026), so the tab bar and the cards do not jump when
    // switching; it was the list's width for two and the table's for writing.
    <div className={`${ui.page.manage} space-y-4`}>
      {tabs.length > 1 && (
        <Tabs label="Thông báo" items={tabs} value={tab} stretch={tabs.length === 3} className="sm:!inline-flex sm:!w-auto" onChange={(k) => setParams(k === 'inbox' ? {} : { tab: k }, { replace: true })} />
      )}

      {tab === 'sent' ? (
        <AnnouncementsPanel />
      ) : tab === 'auto' ? (
        appData?.settings ? (
          <div className="space-y-4">
            <SchedulesPanel settings={appData.settings} />
            <MailKindsPanel settings={appData.settings} />
          </div>
        ) : (
          <Spinner />
        )
      ) : (
        <InboxList />
      )}
    </div>
  );
}

function InboxList() {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const feed = useNotificationFeed(unreadOnly);
  const { data: counts } = usePendingCounts();
  const markRead = useMarkNotificationsRead();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const openNotification = useOpenNotification();
  const [markBusy, setMarkBusy] = useState<number | null>(null);
  // Chọn (Plan BW): the unread ones that are read by marking them (an announcement asking to be confirmed is not).
  const selection = useSelection<number>();

  const items = feed.data?.pages.flatMap((p) => p.items) ?? [];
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

  return (
    <section aria-label="Hộp thư" className={`${ui.card} !p-0 overflow-clip`}>
      {selection.active ? (
        <SelectionHeader
          className="border-b border-slate-100 px-3 py-2 sm:px-4 dark:border-navy-700"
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
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3.5 py-2 sm:px-5 sm:py-2.5 dark:border-navy-700">
        <label className="flex cursor-pointer items-center gap-2 py-1.5 text-sm text-slate-600 dark:text-slate-300">
          <input
            type="checkbox"
            checked={unreadOnly}
            onChange={(e) => setUnreadOnly(e.target.checked)}
          />
          <span className="font-semibold">Chỉ chưa đọc{unread > 0 && ` (${unread})`}</span>
        </label>
        <div className="flex items-center gap-1">
        {markable.length > 0 && <SelectToggle quiet active={false} onEnter={selection.enter} onExit={selection.exit} label="Chọn nhiều thông báo để đánh dấu đã đọc" />}
        <button
          onClick={() => void markAll()}
          disabled={unread === 0 || markRead.isPending}
          className="-mr-2 flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-bold text-brand-700 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 sm:min-h-9 dark:focus-visible:ring-brand-400 disabled:opacity-40 dark:text-brand-300 dark:hover:bg-brand-500/10"
        >
          <Check size={15} aria-hidden className="hidden sm:block" /> <span className="sm:hidden">Đọc hết</span><span className="hidden sm:inline">Đánh dấu đã đọc tất cả</span>
        </button>
        </div>
      </div>
      )}

      {feed.isPending && <Spinner />}
      {feed.isError && items.length === 0 && <ErrorState detail="Chưa tải được hộp thư thông báo." retry={() => void feed.refetch()} />}
      {!feed.isPending && !feed.isError && items.length === 0 && (
        <EmptyState title={unreadOnly ? 'Không có thông báo chưa đọc' : 'Chưa có thông báo nào'}
          detail={unreadOnly ? 'Bạn có thể xem lại những thông báo đã đọc.' : 'Khi có thay đổi liên quan đến bạn, thông báo sẽ xuất hiện ở đây.'}
          action={unreadOnly ? <button type="button" className={ui.button.secondarySm} onClick={() => setUnreadOnly(false)}>Xem tất cả</button>
            : <Link to="/portal" className={ui.button.secondarySm}>Xem việc của bạn</Link>} />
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
  );
}
