import { friendlyError } from '@hbac/contract';
import { Bell, CheckCheck, Inbox, Loader2, Megaphone, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../contexts/auth';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import {
  useDeleteNotification, useMarkNotificationsRead, useNotificationFeed, usePendingCounts,
} from '../../services/queries';
import { AnnouncementsPanel } from './AnnouncementsPanel';
import { NotificationItem } from './NotificationItem';
import { useOpenNotification } from './use-open-notification';

type Tab = 'inbox' | 'sent';

const TAB =
  'flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60';

export function NotificationsPage() {
  const { can } = useAuth();
  const [tab, setTab] = useState<Tab>('inbox');
  const canSend = can('notifications.send');

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800 dark:text-slate-100">
          <Bell size={20} className="text-slate-600 dark:text-slate-300" /> Thông báo
        </h2>
        {canSend && (
          <div role="tablist" className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-navy-800">
            <button
              role="tab"
              aria-selected={tab === 'inbox'}
              onClick={() => setTab('inbox')}
              className={`${TAB} ${tab === 'inbox' ? 'bg-white text-brand-700 shadow-sm dark:bg-navy-700 dark:text-white' : 'text-slate-500 dark:text-slate-300'}`}
            >
              <Inbox size={15} /> Hộp thư
            </button>
            <button
              role="tab"
              aria-selected={tab === 'sent'}
              onClick={() => setTab('sent')}
              className={`${TAB} ${tab === 'sent' ? 'bg-white text-brand-700 shadow-sm dark:bg-navy-700 dark:text-white' : 'text-slate-500 dark:text-slate-300'}`}
            >
              <Megaphone size={15} /> Gửi thông báo
            </button>
          </div>
        )}
      </div>

      {tab === 'inbox' || !canSend ? <InboxList /> : <AnnouncementsPanel />}
    </div>
  );
}

function InboxList() {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const feed = useNotificationFeed(unreadOnly);
  const { data: counts } = usePendingCounts();
  const markRead = useMarkNotificationsRead();
  const del = useDeleteNotification();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const openNotification = useOpenNotification();
  const [deleteBusy, setDeleteBusy] = useState<number | null>(null);

  const items = feed.data?.pages.flatMap((p) => p.items) ?? [];
  const unread = counts?.unreadNotifications ?? feed.data?.pages[0]?.unread ?? 0;

  const remove = async (id: number) => {
    setDeleteBusy(id);
    try {
      await del.mutateAsync(id);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setDeleteBusy(null);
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
            className="h-4 w-4 rounded text-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/60"
          />
          Chỉ chưa đọc {unread > 0 && <span className="font-bold text-brand-600 dark:text-brand-300">({unread})</span>}
        </label>
        <button
          onClick={() => markRead.mutate('all')}
          disabled={unread === 0 || markRead.isPending}
          className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold text-brand-600 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-40 dark:text-brand-300 dark:hover:bg-brand-500/10"
        >
          <CheckCheck size={14} /> Đánh dấu đã đọc tất cả
        </button>
      </div>

      {feed.isPending && <Loader2 size={22} className="mx-auto my-8 animate-spin text-brand-500" />}
      {!feed.isPending && items.length === 0 && (
        <p className="rounded-xl border border-dashed border-slate-200 py-12 text-center text-sm text-slate-400 dark:border-navy-700">
          {unreadOnly ? 'Không có thông báo chưa đọc' : 'Chưa có thông báo nào'}
        </p>
      )}

      <div className="divide-y divide-slate-100 dark:divide-navy-700/60">
        {items.map((n) => (
          <NotificationItem
            key={n.id}
            n={n}
            onOpen={openNotification}
            trailing={
              <button
                onClick={() => void remove(n.id)}
                disabled={deleteBusy === n.id}
                aria-label={`Xoá thông báo: ${n.title}`}
                title="Xoá"
                className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
              >
                {deleteBusy === n.id ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
              </button>
            }
          />
        ))}
      </div>

      {feed.hasNextPage && (
        <button
          onClick={() => void feed.fetchNextPage()}
          disabled={feed.isFetchingNextPage}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-100 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-60 dark:bg-navy-700 dark:text-slate-200 dark:hover:bg-navy-600"
        >
          {feed.isFetchingNextPage && <Loader2 size={15} className="animate-spin" />} Xem thêm
        </button>
      )}
    </div>
  );
}
