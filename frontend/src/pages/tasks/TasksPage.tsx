import { TASK_STATUSES, TASK_STATUS_LABEL, type TaskCard, type TaskStatus } from '@hbac/contract';
import { Link2, Loader2, MessageSquare, Plus, Search, SquareKanban } from 'lucide-react';
import { memo, useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/auth';
import { useMediaQuery } from '../../hooks/use-media-query';
import { useTasks } from '../../services/queries';
import { dueState, filterCards, groupByStatus, vnToday, type Scope } from './task-board';
import { Avatars, DueBadge, HighFlag, STATUS_DOT } from './TaskBits';
import { TaskDialog } from './TaskDialog';
import { TaskEditor } from './TaskEditor';
import { useTaskMover } from './use-task-mover';

const SCOPES: Array<{ key: Scope; label: string }> = [
  { key: 'all', label: 'Tất cả' },
  { key: 'mine', label: 'Của tôi' },
  { key: 'created', label: 'Tôi giao' },
];

/** Memoised: a drag, a column highlight or a refetch re-renders only the cards that changed. */
const Card = memo(function Card({ card, today, dragging, onOpen, onDragStart, onDragEnd }: {
  card: TaskCard;
  today: string;
  dragging: boolean;
  onOpen: (id: number) => void;
  onDragStart: (id: number) => void;
  onDragEnd: () => void;
}) {
  return (
    <button
      type="button"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(card.id));
        onDragStart(card.id);
      }}
      onDragEnd={onDragEnd}
      onClick={() => onOpen(card.id)}
      data-testid="task-card"
      data-task-id={card.id}
      className={`block w-full rounded-xl border border-slate-100 bg-white p-3 text-left shadow-sm transition-colors hover:border-brand-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 dark:border-navy-700 dark:bg-navy-800 dark:hover:border-brand-500/40 ${
        dragging ? 'opacity-40' : ''
      }`}
    >
      <span className="flex items-start gap-1.5">
        <HighFlag priority={card.priority} />
        <span className="line-clamp-2 min-w-0 flex-1 break-words text-sm font-semibold leading-snug text-slate-800 dark:text-slate-100">{card.title}</span>
      </span>
      <span className="mt-2.5 flex items-center gap-2 text-xs text-slate-400">
        {card.dueDate && <DueBadge date={card.dueDate} state={dueState(card, today)} />}
        {card.commentCount > 0 && (
          <span className="flex items-center gap-0.5 tabular-nums" aria-label={`${card.commentCount} bình luận`}>
            <MessageSquare size={12} /> {card.commentCount}
          </span>
        )}
        {card.linkCount > 0 && (
          <span className="flex items-center gap-0.5 tabular-nums" aria-label={`${card.linkCount} link`}>
            <Link2 size={12} /> {card.linkCount}
          </span>
        )}
        <span className="ml-auto">
          <Avatars people={card.assignees} />
        </span>
      </span>
    </button>
  );
});

/**
 * The club's task board. Four columns with drag and drop from the lg
 * breakpoint; below it, one column at a time behind tabs, and moves happen
 * from the task itself. The open task lives in the URL (?task=12), so a
 * notification's link opens it directly.
 */
export function TasksPage() {
  const { data: board, isPending } = useTasks();
  const cards = board?.cards;
  const { member, can } = useAuth();
  const { moveTo, canMove } = useTaskMover();
  // One layout in the DOM, not both: the board is ~4x the nodes of one tab.
  const wide = useMediaQuery('(min-width: 1024px)');
  const [params, setParams] = useSearchParams();
  const openId = Number(params.get('task')) || null;
  const [scope, setScope] = useState<Scope>('all');
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<TaskStatus>('todo');
  const [creating, setCreating] = useState(false);
  const [dragId, setDragId] = useState<number | null>(null);
  const [over, setOver] = useState<TaskStatus | null>(null);
  const today = vnToday();

  const groups = useMemo(
    () => groupByStatus(filterCards(cards ?? [], { scope, q, meId: member?.memberId ?? '' })),
    [cards, scope, q, member],
  );

  const open = useCallback(
    (id: number) =>
      setParams((p) => {
        const next = new URLSearchParams(p);
        next.set('task', String(id));
        return next;
      }),
    [setParams],
  );
  const endDrag = useCallback(() => {
    setDragId(null);
    setOver(null);
  }, []);
  const close = () =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        next.delete('task');
        return next;
      },
      { replace: true },
    );

  const dragged = dragId === null ? null : (cards?.find((c) => c.id === dragId) ?? null);
  // While dragging, only the columns the rules allow take the card (the others dim), like OpenProject's canDragInto.
  const accepts = (s: TaskStatus) => dragged !== null && dragged.status !== s && canMove(dragged, s);

  const drop = (to: TaskStatus) => {
    const card = dragged;
    setDragId(null);
    setOver(null);
    if (card && card.status !== to) void moveTo(card, to);
  };

  const cardFor = (c: TaskCard) => (
    <li key={c.id}>
      <Card card={c} today={today} dragging={dragId === c.id} onOpen={open} onDragStart={setDragId} onDragEnd={endDrag} />
    </li>
  );
  const empty = <li className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400 dark:border-navy-700">Trống</li>;

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800 dark:text-slate-100">
          <SquareKanban size={20} className="text-brand-600 dark:text-brand-400" /> Công việc
        </h2>
        {can('tasks.manage') && (
          <button
            onClick={() => setCreating(true)}
            className="flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
          >
            <Plus size={16} /> Tạo task
          </button>
        )}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="relative block flex-1">
          <span className="sr-only">Tìm task</span>
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm theo tên task hoặc người"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-700 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-600 dark:bg-navy-900 dark:text-slate-100"
          />
        </label>
        <div role="tablist" aria-label="Lọc task" className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-navy-900">
          {SCOPES.map((s) => (
            <button
              key={s.key}
              role="tab"
              aria-selected={scope === s.key}
              onClick={() => setScope(s.key)}
              className={`rounded-lg px-3 py-1.5 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                scope === s.key ? 'bg-white text-slate-800 shadow-sm dark:bg-navy-700 dark:text-white' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {isPending && <Loader2 size={22} className="mx-auto my-10 animate-spin text-brand-500" />}

      {!isPending && (
        <>
          {/* Phones and tablets: one column at a time. */}
          {!wide && (
            <div>
              <div role="tablist" aria-label="Cột" className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-3">
                {TASK_STATUSES.map((s) => (
                  <button
                    key={s}
                    role="tab"
                    aria-selected={tab === s}
                    onClick={() => setTab(s)}
                    className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                      tab === s ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-300 dark:hover:bg-navy-600'
                    }`}
                  >
                    {TASK_STATUS_LABEL[s]} <span className="tabular-nums">{groups[s].length}</span>
                  </button>
                ))}
              </div>
              <ul className="space-y-2" data-testid="task-list">
                {groups[tab].length ? groups[tab].map(cardFor) : empty}
              </ul>
            </div>
          )}

          {/* Laptops: the board. */}
          {wide && (
            <div className="grid grid-cols-4 gap-3">
              {TASK_STATUSES.map((s) => (
                <section
                  key={s}
                  data-testid={`column-${s}`}
                  aria-label={TASK_STATUS_LABEL[s]}
                  onDragOver={(e) => {
                    if (!accepts(s)) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (over !== s) setOver(s);
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    drop(s);
                  }}
                  data-accepts={dragged ? String(accepts(s)) : undefined}
                  className={`flex min-h-[16rem] flex-col rounded-2xl p-2.5 transition-[background-color,opacity] ${
                    over === s
                      ? 'bg-brand-50 ring-2 ring-brand-300 dark:bg-brand-500/10 dark:ring-brand-500/40'
                      : 'bg-slate-100/70 dark:bg-navy-900/50'
                  } ${dragged && dragged.status !== s && !accepts(s) ? 'opacity-40' : ''}`}
                >
                  <h3 className="flex items-center gap-2 px-1.5 pb-2.5 pt-1 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    <span className={`h-2 w-2 rounded-full ${STATUS_DOT[s]}`} /> {TASK_STATUS_LABEL[s]}
                    <span className="ml-auto tabular-nums">{groups[s].length}</span>
                  </h3>
                  <ul className="flex-1 space-y-2">{groups[s].length ? groups[s].map(cardFor) : empty}</ul>
                </section>
              ))}
            </div>
          )}
        </>
      )}

      {openId !== null && <TaskDialog id={openId} onClose={close} />}
      {creating && <TaskEditor task={null} onClose={() => setCreating(false)} onSaved={(t) => open(t.id)} />}
    </div>
  );
}
