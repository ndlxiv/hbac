import type { AppNotification, NotificationKind } from '@hbac/contract';
import {
  AlarmClock, BadgeCheck, Ban, Bell, Eye, CircleDollarSign, ClipboardCheck, FilePlus2, GitBranch, GraduationCap, Loader2, MailWarning, Reply, Megaphone,
  FolderPlus, HandCoins, CalendarPlus, CalendarClock, CalendarX, Trash2, Users, Newspaper, MailCheck, MessageSquare, PencilLine, Send, SquareKanban, Tag, Undo2, UserCheck, XCircle, type LucideIcon,
} from 'lucide-react';
import { SelectBox } from '../../components/ui/SelectBox';
import { timeAgo } from '../../lib/time-ago';

/** Icon and tint per kind. Full class strings: Tailwind cannot see built ones. */
const LOOK: Record<NotificationKind, { icon: LucideIcon; tint: string }> = {
  BILL_NEW: { icon: FilePlus2, tint: 'bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300' },
  BILL_PENDING_APPROVAL: { icon: ClipboardCheck, tint: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' },
  BILL_APPROVED: { icon: BadgeCheck, tint: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' },
  BILL_REJECTED: { icon: XCircle, tint: 'bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300' },
  BILL_CHANGED: { icon: PencilLine, tint: 'bg-navy-100 text-navy-600 dark:bg-navy-700 dark:text-navy-200' },
  BILL_CANCELLED: { icon: Ban, tint: 'bg-slate-200 text-slate-600 dark:bg-navy-700 dark:text-slate-300' },
  BILL_MAIL_FAILED: { icon: MailWarning, tint: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' },
  MAIL_REPLY: { icon: Reply, tint: 'bg-brand-100 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300' },
  CAMPAIGN_NOT_STARTED: { icon: MailWarning, tint: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' },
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
  BILL_SELF_APPROVED: { icon: Eye, tint: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' },
  SETTLED_ON_BEHALF: { icon: BadgeCheck, tint: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' },
  UNREIMBURSED: { icon: Undo2, tint: 'bg-slate-200 text-slate-600 dark:bg-navy-700 dark:text-slate-300' },
  TASK_UPDATED: { icon: PencilLine, tint: 'bg-navy-100 text-navy-600 dark:bg-navy-700 dark:text-navy-200' },
  EVENT_NEW: { icon: CalendarPlus, tint: 'bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300' },
  EVENT_CHANGED: { icon: CalendarClock, tint: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' },
  EVENT_REMINDER: { icon: AlarmClock, tint: 'bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300' },
  EVENT_CANCELLED: { icon: CalendarX, tint: 'bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300' },
  ATTENDANCE_CHANGED: { icon: UserCheck, tint: 'bg-navy-100 text-navy-600 dark:bg-navy-700 dark:text-navy-200' },
  BILL_DELETED: { icon: Trash2, tint: 'bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300' },
  TEAM_MOVED: { icon: Users, tint: 'bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300' },
  DOC_UPDATED: { icon: Newspaper, tint: 'bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300' },
  POST_PUBLISHED: { icon: Newspaper, tint: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' },
  CAMPAIGN_DONE: { icon: MailCheck, tint: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' },
  MAIL_FORM_ISSUE: { icon: MailWarning, tint: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' },
  CAMPAIGN_PAUSED: { icon: MailWarning, tint: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' },
  CAMPAIGN_PENDING: { icon: MailWarning, tint: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' },
  CAMPAIGN_APPROVED: { icon: MailCheck, tint: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' },
  CAMPAIGN_REJECTED: { icon: MailWarning, tint: 'bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300' },
  CAMPAIGN_SELF_SENT: { icon: MailCheck, tint: 'bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300' },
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
  select,
}: {
  n: AppNotification;
  onOpen: (n: AppNotification) => void;
  compact?: boolean;
  /** "Xác nhận đã đọc", only on an unread announcement whose sender asked for confirmation.
   *  Other notifications are read by opening them, or by "mark all as read". */
  onMarkRead?: (n: AppNotification) => void;
  marking?: boolean;
  /** While choosing (Plan BW): the tick takes the icon's place on a row that can be chosen, and the row is
   *  ticked, not opened. `open` is false for a row nothing can be done to this way. */
  select?: { open: boolean; checked: boolean; onToggle: () => void };
}) {
  const asks = n.requiresAck;
  const needsAck = asks && !n.read;
  const when = timeAgo(n.createdAt);
  const content = (
    <>
      {select?.open ? (
        <span className="grid h-9 w-9 shrink-0 place-items-center">
          <SelectBox compact checked={select.checked} onChange={select.onToggle} label={`Chọn thông báo: ${n.title}`} />
        </span>
      ) : (
        <NotificationIcon kind={n.kind} />
      )}
      <span className="min-w-0 flex-1">
        <span className={`block text-sm ${n.read ? 'font-medium text-slate-700 dark:text-slate-200' : 'font-bold text-slate-800 dark:text-white'}`}>
          {needsAck && (
            <span className="mr-1.5 inline-block whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 align-[1px] text-xs font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
              Cần xác nhận
            </span>
          )}
          {n.title}
        </span>
        {n.body && (
          <span className={`mt-0.5 block whitespace-pre-line text-slate-600 dark:text-slate-300 ${compact ? 'line-clamp-2 text-xs' : 'text-sm'}`}>
            {n.body}
          </span>
        )}
        {(compact || (asks && n.read) || (select && needsAck)) && (
          <span className="mt-1 flex flex-wrap items-center gap-x-3 text-xs font-medium text-slate-500 dark:text-slate-400">
            {compact && <span>{when}</span>}
            {asks && n.read && (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                <BadgeCheck size={13} aria-hidden />
                Đã xác nhận{n.readAt ? ` ${timeAgo(n.readAt).toLowerCase()}` : ''}
              </span>
            )}
            {/* In the bell the text is cut to two lines: confirming happens on the page, after the whole of it. */}
            {needsAck && compact && <span className="font-semibold text-amber-700 dark:text-amber-300">Mở để đọc và xác nhận</span>}
            {needsAck && select && <span className="font-semibold text-slate-600 dark:text-slate-300">Đọc hết rồi xác nhận riêng, không chọn cùng</span>}
          </span>
        )}
      </span>
      {/* On the page, as drawn (Plan BF): when, at the right, then the unread dot. */}
      {!compact && <span className="shrink-0 whitespace-nowrap pt-0.5 text-xs text-slate-600 dark:text-slate-400">{when}</span>}
      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? '' : 'bg-brand-500'}`}>{!n.read && <span className="sr-only">Chưa đọc</span>}</span>
    </>
  );
  return (
    <div
      data-testid="notification"
      data-read={n.read ? '1' : '0'}
      className={`group flex flex-col gap-2 transition-colors ${compact ? 'rounded-xl px-3 py-3' : 'px-3.5 py-3 sm:px-5 sm:py-3.5'} ${
        select?.checked ? 'bg-brand-100/60 dark:bg-brand-500/15' : n.read ? 'hover:bg-slate-50 dark:hover:bg-navy-700/40' : compact ? 'bg-brand-50/70 dark:bg-brand-500/10' : 'bg-brand-50 dark:bg-brand-500/10'
      }`}
    >
      {select ? (
        // While choosing the tick is the one control (a button holding a checkbox is not valid); the row still takes a click.
        <div onClick={select.open ? select.onToggle : undefined} className={`flex min-w-0 flex-1 items-start gap-3 text-left ${select.open ? 'cursor-pointer' : ''}`}>
          {content}
        </div>
      ) : (
        <button
          onClick={() => onOpen(n)}
          className="flex min-w-0 flex-1 items-start gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400"
        >
          {content}
        </button>
      )}
      {/* Under the whole text, never beside the title: read first, then confirm. Past the icon, aligned with the text. */}
      {needsAck && !compact && onMarkRead && !select && (
        <div className="pl-12">
          <button
            type="button"
            onClick={() => onMarkRead(n)}
            disabled={marking}
            aria-label={`Xác nhận đã đọc: ${n.title}`}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-amber-100 px-3.5 text-sm font-bold text-amber-800 transition-colors hover:bg-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 disabled:opacity-60 sm:min-h-9 dark:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-amber-500/25"
          >
            {marking && <Loader2 size={15} className="animate-spin" aria-hidden />}
            Xác nhận đã đọc
          </button>
        </div>
      )}
    </div>
  );
}
