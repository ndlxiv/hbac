import { friendlyError } from '@hbac/contract';
import { Bell, CheckCheck, Clock, Inbox, Loader2, Megaphone } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/auth';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import {
  useAppData, useMarkNotificationsRead, useNotificationFeed, usePendingCounts,
} from '../../services/queries';
import { SchedulesPanel } from '../settings/SchedulesPanel';
import { AnnouncementsPanel } from './AnnouncementsPanel';
import { NotificationItem } from './NotificationItem';
import { useOpenNotification } from './use-open-notification';
import { Spinner } from '../../components/ui/Spinner';
import * as ui from '../../components/ui/styles';
import { PageHeader } from '../../components/ui/PageHeader';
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
  const tabs: Array<TabItem<Tab>> = [
    { key: 'inbox', label: 'Hộp thư', icon: Inbox },
    ...(can('notifications.send') ? [{ key: 'sent' as Tab, label: 'Gửi thông báo', short: 'Gửi', icon: Megaphone }] : []),
    ...(can('settings.manage') ? [{ key: 'auto' as Tab, label: 'Tự động', icon: Clock }] : []),
  ];
  const asked = params.get('tab') as Tab | null;
  const tab: Tab = tabs.some((t) => t.key === asked) ? asked! : 'inbox';

  return (
    <div className={`${ui.page.manage} space-y-4`}>
      {/* The tabs at the left, where the eye starts (as drawn, Plan BD). */}
      <PageHeader icon={Bell} title="Thông báo">
        {tabs.length > 1 && (
          <Tabs label="Thông báo" items={tabs} value={tab} onChange={(k) => setParams(k === 'inbox' ? {} : { tab: k }, { replace: true })} />
        )}
      </PageHeader>

      {tab === 'sent' ? (
        <AnnouncementsPanel />
      ) : tab === 'auto' ? (
        appData?.settings ? <SchedulesPanel settings={appData.settings} /> : <Spinner />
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

  const items = feed.data?.pages.flatMap((p) => p.items) ?? [];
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

  return (
    <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-3 shadow-sm dark:border-navy-700 dark:bg-navy-800 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <label className="flex cursor-pointer items-center gap-2 py-1.5 text-sm text-slate-600 dark:text-slate-300">
          <input
            type="checkbox"
            checked={unreadOnly}
            onChange={(e) => setUnreadOnly(e.target.checked)}
          />
          Chỉ chưa đọc {unread > 0 && <span className="font-bold text-brand-700 dark:text-brand-300">({unread})</span>}
        </label>
        <button
          onClick={() => void markAll()}
          disabled={unread === 0 || markRead.isPending}
          className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold text-brand-700 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 disabled:opacity-40 dark:text-brand-300 dark:hover:bg-brand-500/10"
        >
          <CheckCheck size={14} /> Đánh dấu đã đọc tất cả
        </button>
      </div>

      {feed.isPending && <Spinner />}
      {!feed.isPending && items.length === 0 && (
        <p className="rounded-xl border border-dashed border-slate-200 py-12 text-center text-sm text-slate-500 dark:text-slate-400 dark:border-navy-700">
          {unreadOnly ? 'Không có thông báo chưa đọc' : 'Chưa có thông báo nào'}
        </p>
      )}

      <div className="space-y-1">
        {items.map((n) => (
          <NotificationItem
            key={n.id}
            n={n}
            onOpen={openNotification}
            onMarkRead={(x) => void markOne(x.id)}
            marking={markBusy === n.id}
          />
        ))}
      </div>

      {feed.hasNextPage && (
        <button
          onClick={() => void feed.fetchNextPage()}
          disabled={feed.isFetchingNextPage}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-100 min-h-11 py-2 text-sm font-bold text-slate-600 hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 disabled:opacity-60 dark:bg-navy-700 dark:text-slate-200 dark:hover:bg-navy-600"
        >
          {feed.isFetchingNextPage && <Loader2 size={15} className="animate-spin" />} Xem thêm
        </button>
      )}
    </div>
  );
}
