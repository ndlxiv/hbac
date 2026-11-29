import { TASK_PRIORITY_LABEL, taskLinkKind, type TaskLink, type TaskLinkKind, type TaskPerson, type TaskPriority, type TaskStatus } from '@hbac/contract';
import {
  Clock, ClipboardList, FileSpreadsheet, FileText, Flag, FolderOpen, Link2, Presentation, type LucideIcon,
} from 'lucide-react';
import { Avatar } from '../../components/ui/Avatar';
import { useAvatarOf } from '../../services/queries';
import { dueLabel, shortDate, type DueState } from './task-board';

/** Small pieces shared by the board, the card and the task dialog. Full class strings: Tailwind cannot see built ones. */

export const STATUS_PILL: Record<TaskStatus, string> = {
  todo: 'bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-300',
  doing: 'bg-brand-100 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300',
  review: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  done: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
};

const LINK_LOOK: Record<TaskLinkKind, { icon: LucideIcon; label: string; tint: string }> = {
  sheet: { icon: FileSpreadsheet, label: 'Sheet', tint: 'text-emerald-700 dark:text-emerald-400' },
  doc: { icon: FileText, label: 'Doc', tint: 'text-brand-700 dark:text-brand-400' },
  slides: { icon: Presentation, label: 'Slides', tint: 'text-amber-700 dark:text-amber-400' },
  form: { icon: ClipboardList, label: 'Form', tint: 'text-teal-700 dark:text-teal-400' },
  drive: { icon: FolderOpen, label: 'Drive', tint: 'text-slate-600 dark:text-slate-300' },
  link: { icon: Link2, label: 'Link', tint: 'text-slate-500 dark:text-slate-400' },
};

function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** A link opened in a new tab, with its kind's icon. The title falls back to the kind and the site. */
export function TaskLinkRow({ link }: { link: TaskLink }) {
  const look = LINK_LOOK[taskLinkKind(link.url)];
  const Icon = look.icon;
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="task-link"
      className="flex items-center gap-3 rounded-xl border border-slate-100 px-3 py-2.5 transition-colors hover:border-brand-200 hover:bg-brand-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 dark:border-navy-700 dark:hover:border-brand-500/40 dark:hover:bg-navy-700/40"
    >
      <Icon size={18} className={`shrink-0 ${look.tint}`} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-slate-700 dark:text-slate-200">{link.title || look.label}</span>
        <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{link.title ? `${look.label}, ${host(link.url)}` : host(link.url)}</span>
      </span>
    </a>
  );
}

/** Overlapping faces (or initials), at most `max`, then "+n". */
export function Avatars({ people, max = 3 }: { people: TaskPerson[]; max?: number }) {
  const avatarOf = useAvatarOf();
  const shown = people.slice(0, max);
  const rest = people.length - shown.length;
  return (
    <span role="img" className="flex -space-x-1.5" aria-label={people.map((p) => p.fullName).join(', ')} title={people.map((p) => p.fullName).join(', ')}>
      {shown.map((p) => (
        <Avatar
          key={p.memberId}
          name={p.fullName}
          url={avatarOf(p.memberId)}
          className="h-6 w-6 text-xs ring-2 ring-white dark:ring-navy-800"
        />
      ))}
      {rest > 0 && (
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600 ring-2 ring-white dark:bg-navy-700 dark:text-slate-300 dark:ring-navy-800">
          +{rest}
        </span>
      )}
    </span>
  );
}

/** A task's people, or "Chưa giao" while nobody has it (Plan DE A2). */
export function Assignees({ people }: { people: TaskPerson[] }) {
  if (people.length === 0) return <span className="text-xs font-medium text-slate-500 dark:text-slate-400" data-testid="task-unassigned">Chưa giao</span>;
  return <Avatars people={people} />;
}

const DUE_TINT = {
  late: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
  soon: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  later: 'bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-300',
} as const;

/** A card's deadline, as drawn: a clock and "25/10", "Mai" or "Quá hạn 1 ngày". */
export function DueBadge({ date, state, today }: { date: string; state: DueState; today: string }) {
  const { text, tone } = state === null ? { text: shortDate(date), tone: 'later' as const } : dueLabel(date, today);
  return (
    <span data-testid="task-due" data-state={state ?? 'none'} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${DUE_TINT[tone]}`}>
      <Clock size={12} aria-hidden /> {text}
    </span>
  );
}

/** Each level's colour (Cao rose, Vừa amber, Thấp brand): the flag, its word, and the chosen button of the picker. */
export const PRIORITY_TONE: Record<TaskPriority, { text: string; flag: string; picked: string }> = {
  high: {
    text: 'text-rose-700 dark:text-rose-300',
    flag: 'fill-rose-500 text-rose-600 dark:fill-rose-400 dark:text-rose-400',
    picked: 'bg-rose-50 text-rose-700 shadow-sm ring-1 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30',
  },
  normal: {
    text: 'text-amber-700 dark:text-amber-300',
    flag: 'fill-amber-400 text-amber-600 dark:fill-amber-400 dark:text-amber-400',
    picked: 'bg-amber-50 text-amber-700 shadow-sm ring-1 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30',
  },
  low: {
    text: 'text-brand-700 dark:text-brand-300',
    flag: 'fill-brand-400 text-brand-600 dark:fill-brand-400 dark:text-brand-400',
    picked: 'bg-brand-50 text-brand-700 shadow-sm ring-1 ring-brand-200 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30',
  },
};

/** A task's priority on a card or a row: the flag in its colour and its word. */
export function PriorityTag({ priority }: { priority: TaskPriority }) {
  const tone = PRIORITY_TONE[priority];
  return (
    <span data-testid="task-priority" data-priority={priority} className={`inline-flex shrink-0 items-center gap-1 text-xs font-bold ${tone.text}`}>
      <Flag size={12} aria-hidden className={tone.flag} />
      <span><span className="sr-only">Ưu tiên </span>{TASK_PRIORITY_LABEL[priority]}</span>
    </span>
  );
}
