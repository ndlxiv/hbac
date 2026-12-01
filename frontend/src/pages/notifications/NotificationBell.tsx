import { Bell, CheckCheck, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { paths } from '../../routes/paths';
import { useMarkNotificationsRead, useNotificationPreview, usePendingCounts } from '../../services/queries';
import { NotificationItem } from './NotificationItem';
import { useOpenNotification } from './use-open-notification';

/**
 * Header bell: unread badge from the pending-counts poll (no extra request),
 * and a dropdown of the latest few that is only fetched while open.
 */
export function NotificationBell({ className = '' }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const { data: counts } = usePendingCounts();
  const unread = counts?.unreadNotifications ?? 0;
  const preview = useNotificationPreview(open);
  const markRead = useMarkNotificationsRead();
  const openNotification = useOpenNotification(() => setOpen(false));
  const ref = useRef<HTMLDivElement>(null);

  const button = useRef<HTMLButtonElement>(null);
  // Close on a press outside (pointerdown, as the account and ⋯ menus) and on Escape, which gives the
  // focus back to the bell (APG disclosure, Plan CF).
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const items = preview.data?.items ?? [];

  return (
    <div ref={ref} className="relative">
      <button
        ref={button}
        onClick={() => setOpen((o) => !o)}
        aria-label={unread > 0 ? `Thông báo, ${unread} chưa đọc` : 'Thông báo'}
        aria-expanded={open}
        className={`relative flex h-8 w-8 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 md:h-9 md:w-9 dark:focus-visible:ring-brand-400 ${className}`}
      >
        <Bell size={16} className="md:h-[18px] md:w-[18px]" />
        {unread > 0 && (
          // A dot, as drawn (Plan BF): how many is in the button's name and on the inbox's tab.
          <span data-testid="bell-badge" aria-hidden className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-rose-600 ring-2 ring-white md:right-1.5 md:top-1.5 md:h-2 md:w-2 dark:ring-navy-900" />
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Thông báo mới"
          className="modal-in fixed inset-x-3 top-16 z-50 flex max-h-[75vh] flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-xl dark:border-navy-700 dark:bg-navy-800 sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-navy-700">
            <p className="text-sm font-bold text-slate-800 dark:text-slate-100">Thông báo</p>
            {unread > 0 && (
              <button
                onClick={() => markRead.mutate('all')}
                disabled={markRead.isPending}
                className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 disabled:opacity-50 dark:text-brand-300 dark:hover:bg-brand-500/10"
              >
                <CheckCheck size={14} /> Đọc hết
              </button>
            )}
          </div>
          <div className="flex-1 space-y-1 overflow-y-auto p-1.5">
            {preview.isPending && <Loader2 size={20} className="mx-auto my-6 animate-spin text-brand-700 dark:text-brand-300" />}
            {!preview.isPending && items.length === 0 && (
              <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">Chưa có thông báo nào</p>
            )}
            {items.map((n) => (
              <NotificationItem key={n.id} n={n} onOpen={openNotification} compact />
            ))}
          </div>
          <Link
            to={paths.notifications}
            onClick={() => setOpen(false)}
            className="border-t border-slate-100 py-3 text-center text-xs font-bold text-brand-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 dark:border-navy-700 dark:text-brand-300 dark:hover:bg-navy-700"
          >
            Xem tất cả
          </Link>
        </div>
      )}
    </div>
  );
}
