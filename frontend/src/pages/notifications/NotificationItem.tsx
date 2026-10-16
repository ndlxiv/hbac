import type { AppNotification, NotificationKind } from '@hbac/contract';
import {
  AlarmClock, BadgeCheck, Ban, Bell, Check, CircleDollarSign, ClipboardCheck, FilePlus2, GitBranch, GraduationCap, Loader2, Megaphone,
  FolderPlus, HandCoins, MessageSquare, PencilLine, Send, SquareKanban, Tag, Undo2, UserCheck, XCircle, type LucideIcon,
} from 'lucide-react';
import { timeAgo } from '../../lib/time-ago';

/** Icon and tint per kind. Full class strings: Tailwind cannot see built ones. */
const LOOK: Record<NotificationKind, { icon: LucideIcon; tint: string }> = {
  BILL_NEW: { icon: FilePlus2, tint: 'bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300' },
  BILL_PENDING_APPROVAL: { icon: ClipboardCheck, tint: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' },
  BILL_APPROVED: { icon: BadgeCheck, tint: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' },
  BILL_REJECTED: { icon: XCircle, tint: 'bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300' },
  BILL_CHANGED: { icon: PencilLine, tint: 'bg-navy-100 text-navy-600 dark:bg-navy-700 dark:text-navy-200' },
  BILL_CANCELLED: { icon: Ban, tint: 'bg-slate-200 text-slate-600 dark:bg-navy-700 dark:text-slate-300' },
  PAYMENT_CLAIMED: { icon: CircleDollarSign, tint: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' },
  PAYMENT_APPROVED: { icon: BadgeCheck, tint: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' },
  PAYMENT_REJECTED: { icon: XCircle, tint: 'bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300' },
  PAYMENT_SETTLED: { icon: BadgeCheck, tint: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' },
  PAYMENT_UNSETTLED: { icon: Undo2, tint: 'bg-slate-200 text-slate-600 dark:bg-navy-700 dark:text-slate-300' },
  DEBT_REMINDER: { icon: AlarmClock, tint: 'bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300' },
  ANNOUNCEMENT: { icon: Megaphone, tint: 'bg-navy-100 text-navy-700 dark:bg-white/10 dark:text-white' },
  ROLE_GRANTED: { icon: Tag, tint: 'bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300' },
  ROLE_REVOKED: { icon: Tag, tint: 'bg-slate-200 text-slate-600 dark:bg-navy-700 dark:text-slate-300' },
  GEN_STARTED: { icon: GitBranch, tint: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' },
  MEMBER_LEFT: { icon: GraduationCap, tint: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' },
  MEMBER_RETURNED: { icon: UserCheck, tint: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' },
  TASK_ASSIGNED: { icon: SquareKanban, tint: 'bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300' },
  TASK_COMMENT: { icon: MessageSquare, tint: 'bg-navy-100 text-navy-600 dark:bg-navy-700 dark:text-navy-200' },
  TASK_SUBMITTED: { icon: Send, tint: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' },
  TASK_APPROVED: { icon: BadgeCheck, tint: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' },
  TASK_RETURNED: { icon: Undo2, tint: 'bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300' },
  PROJECT_ADDED: { icon: FolderPlus, tint: 'bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300' },
  REIMBURSE_TO_PAY: { icon: HandCoins, tint: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' },
  REIMBURSED: { icon: HandCoins, tint: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' },
  TASK_UPDATED: { icon: PencilLine, tint: 'bg-navy-100 text-navy-600 dark:bg-navy-700 dark:text-navy-200' },
  TASK_DUE: { icon: AlarmClock, tint: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' },
};

export function NotificationIcon({ kind }: { kind: NotificationKind }) {
  const look = LOOK[kind] ?? { icon: Bell, tint: 'bg-slate-200 text-slate-600 dark:bg-navy-700 dark:text-slate-300' };
  const Icon = look.icon;
  return (
    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${look.tint}`}>
      <Icon size={17} />
    </span>
  );
}

/** One row. Body is plain text: rendered as text, never as HTML. */
export function NotificationItem({
  n,
  onOpen,
  compact = false,
  onMarkRead,
  marking = false,
}: {
  n: AppNotification;
  onOpen: (n: AppNotification) => void;
  compact?: boolean;
  /** "Xác nhận đã đọc", only on an unread announcement whose sender asked for confirmation.
   *  Other notifications are read by opening them, or by "mark all as read". */
  onMarkRead?: (n: AppNotification) => void;
  marking?: boolean;
}) {
  const needsAck = n.requiresAck && !n.read;
  return (
    <div
      data-testid="notification"
      data-read={n.read ? '1' : '0'}
      className={`group flex flex-col gap-2 rounded-xl px-3 py-3 transition-colors sm:flex-row sm:items-start sm:gap-3 ${
        // Separate tiles with a gap, not dividers: a divider under rounded rows bends at the corners.
        n.read ? 'hover:bg-slate-50 dark:hover:bg-navy-700/40' : 'bg-brand-50/70 dark:bg-brand-500/10'
      }`}
    >
      <button
        onClick={() => onOpen(n)}
        className="flex min-w-0 flex-1 items-start gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400"
      >
        <NotificationIcon kind={n.kind} />
        <span className="min-w-0 flex-1">
          <span className={`block text-sm ${n.read ? 'font-medium text-slate-600 dark:text-slate-300' : 'font-bold text-slate-800 dark:text-white'}`}>
            {needsAck && (
              <span className="mr-1.5 inline-block whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 align-[1px] text-[11px] font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                Cần xác nhận
              </span>
            )}
            {n.title}
          </span>
          {n.body && (
            <span className={`mt-0.5 block whitespace-pre-line text-xs text-slate-500 dark:text-slate-400 ${compact ? 'line-clamp-2' : ''}`}>
              {n.body}
            </span>
          )}
          <span className="mt-1 block text-xs font-medium text-slate-500 dark:text-slate-400">{timeAgo(n.createdAt)}</span>
        </span>
        {!n.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-500"><span className="sr-only">Chưa đọc</span></span>}
      </button>
      {needsAck && onMarkRead && (
        <button
          onClick={() => onMarkRead(n)}
          disabled={marking}
          // Under the text on phones (aligned with it, past the icon), beside it from sm.
          className="ml-12 flex w-fit shrink-0 items-center gap-1 rounded-lg bg-amber-700 px-2.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-amber-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 disabled:opacity-60 sm:ml-0 sm:self-center"
        >
          {marking ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
          Xác nhận đã đọc
        </button>
      )}
    </div>
  );
}
