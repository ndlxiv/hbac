import { canCreateTask, canManageProject, TASK_STATUSES, TASK_STATUS_LABEL, type TaskCard, type TaskStatus } from '@hbac/contract';
import { Archive, ArchiveRestore, Eye, FolderPlus, History, Link2, Loader2, MessageSquare, Plus, Search, SquareKanban, Users, X } from 'lucide-react';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/auth';
import { useMediaQuery } from '../../hooks/use-media-query';
import { useKeepTasks, usePrefetchTasks, useProjectHistory, useTasks, useTasksLive } from '../../services/queries';
import { ProjectEditor, useProjectArchiver } from './ProjectEditor';
import { ProjectPicker } from './ProjectPicker';
import { archiveHint, dueState, filterCards, groupByStatus, projectMeta, vnToday, withHistory, type View } from './task-board';
import { Avatars, DueBadge, HighFlag, STATUS_DOT } from './TaskBits';
import { TaskDialog } from './TaskDialog';
import { TaskEditor } from './TaskEditor';
import { useTaskMover } from './use-task-mover';
import * as ui from '../../components/ui/styles';
import { Spinner } from '../../components/ui/Spinner';

/** Memoised: a drag, a column highlight or a refetch re-renders only the cards that changed. */
const Card = memo(function Card({ card, projectName, today, dragging, locked, onOpen, onWarm, onDragStart, onDragEnd }: {
  card: TaskCard;
  /** Shown in "Việc của tôi", where cards from several projects sit together. */
  projectName: string | null;
  today: string;
  dragging: boolean;
  /** In an archived project: opens, never drags. */
  locked: boolean;
  onOpen: (id: number) => void;
  /** Reads the task ahead (Plan AK 2): pointed at for a moment, pressed, or focused. */
  onWarm: (id: number) => void;
  onDragStart: (id: number) => void;
  onDragEnd: () => void;
}) {
  // A pointer passing over the board is not interest; resting on a card for 150 ms is.
  const rest = useRef(0);
  return (
    <button
      type="button"
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') rest.current = window.setTimeout(() => onWarm(card.id), 150);
      }}
      onPointerLeave={() => window.clearTimeout(rest.current)}
      onPointerDown={() => onWarm(card.id)}
      onFocus={() => onWarm(card.id)}
      draggable={!locked}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(card.id));
        onDragStart(card.id);
      }}
      onDragEnd={onDragEnd}
      onClick={() => onOpen(card.id)}
      data-testid="task-card"
      data-task-id={card.id}
      className={`block w-full rounded-xl border border-slate-100 bg-white p-3 text-left shadow-sm transition-colors hover:border-brand-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 dark:border-navy-700 dark:bg-navy-800 dark:hover:border-brand-500/40 ${
        dragging ? 'opacity-40' : ''
      }`}
    >
      {/* The project as a tag above the title (as drawn, Plan BD). */}
      {projectName && <span className="mb-1.5 inline-block max-w-full truncate rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-navy-700 dark:text-slate-300">{projectName}</span>}
      <span className="flex items-start gap-1.5">
        <HighFlag priority={card.priority} />
        <span className="line-clamp-2 min-w-0 flex-1 break-words text-sm font-semibold leading-snug text-slate-800 dark:text-slate-100">{card.title}</span>
      </span>
      <span className="mt-2.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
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

const chip = (on: boolean) =>
  `flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
    on ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-300 dark:hover:bg-navy-600'
  }`;

/**
 * Projects and their boards (Plans L, M). Opens on "Việc của tôi" (what is
 * assigned to me, across projects); a searchable dropdown switches to any project. Every current member reads every project; its members
 * work in it and its managers run it. Four columns with drag and drop from the
 * lg breakpoint; below it, one column at a time behind tabs. The project and
 * the open task live in the URL (?project=3&task=12), so notification links
 * land in the right place.
 */
export function TasksPage() {
  const { data: board, isPending } = useTasks();
  // The next visit shows this board (and the tasks opened) at once (Plan AK 1).
  useKeepTasks();
  // Changes by others arrive the moment they are made, over the app's one live channel (Plans AJ, AM).
  const live = useTasksLive();
  const cards = board?.cards;
  const projects = useMemo(() => board?.projects ?? [], [board]);
  const { member, can } = useAuth();
  const me = member?.memberId ?? '';
  const manageAll = can('tasks.manage');
  const { moveTo, canMove } = useTaskMover();
  const archiver = useProjectArchiver();
  // One layout in the DOM, not both: the board is ~4x the nodes of one tab.
  const wide = useMediaQuery('(min-width: 1024px)');
  const [params, setParams] = useSearchParams();
  const openId = Number(params.get('task')) || null;
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<TaskStatus>('todo');
  const [creatingTask, setCreatingTask] = useState(false);
  const [projectDialog, setProjectDialog] = useState<'new' | 'current' | null>(null);
  const [dragId, setDragId] = useState<number | null>(null);
  const [over, setOver] = useState<TaskStatus | null>(null);
  const today = vnToday();

  // What to show: the URL's choice, else the open task's project, else "Việc của tôi"
  // (what is assigned to me, the page's default, decided 27/09/2026).
  const param = params.get('project');
  const view: View = useMemo(() => {
    if (param === 'mine') return 'mine';
    const n = Number(param);
    if (n && projects.some((p) => p.id === n)) return n;
    const task = openId ? cards?.find((c) => c.id === openId) : undefined;
    if (task) return task.projectId;
    return 'mine';
  }, [param, projects, openId, cards]);

  const archivedIds = useMemo(() => new Set(projects.filter((p) => p.archivedAt).map((p) => p.id)), [projects]);
  // Unfinished tasks per project, and mine (archived projects aside), for the picker.
  const { openCount, myOpen } = useMemo(() => {
    const counts = new Map<number, number>();
    let mine = 0;
    for (const c of cards ?? []) {
      if (c.status === 'done') continue;
      counts.set(c.projectId, (counts.get(c.projectId) ?? 0) + 1);
      if (c.assignees.some((a) => a.memberId === me) && !archivedIds.has(c.projectId)) mine += 1;
    }
    return { openCount: counts, myOpen: mine };
  }, [cards, me, archivedIds]);
  const project = typeof view === 'number' ? (projects.find((p) => p.id === view) ?? null) : null;
  const myRole = project?.members.find((m) => m.memberId === me)?.role ?? null;
  const archived = Boolean(project?.archivedAt);
  // Archiving and reopening are the managers'; while archived nobody changes anything else.
  const canArchive = project !== null && canManageProject(myRole, manageAll);
  const canManage = canArchive && !archived;
  // Anyone in the project adds tasks (Plan AS); managers review them.
  const canAddTask = project !== null && canCreateTask(myRole, manageAll, archived);
  const readOnly = project !== null && myRole === null && !manageAll;
  const meta = project ? projectMeta(project) : '';
  const hint = project && canArchive ? archiveHint(project, today) : null;
  const names = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);

  // The board holds the work in progress (Plan AV). A project's older finished
  // tasks are read when asked for, 100 at a time; an archived project's when it is opened.
  const [askedHistory, setAskedHistory] = useState<ReadonlySet<number>>(() => new Set());
  const historyFor = project && (archived || askedHistory.has(project.id)) ? project.id : null;
  const history = useProjectHistory(historyFor, historyFor !== null);
  const historyCards = useMemo(() => history.data?.pages.flatMap((pg) => pg.cards) ?? [], [history.data]);
  const shown = useMemo(() => (historyFor !== null ? withHistory(cards ?? [], historyCards) : (cards ?? [])), [cards, historyCards, historyFor]);

  const groups = useMemo(
    () => groupByStatus(filterCards(shown, { view, q, meId: me, archived: archivedIds, oldDone: historyFor !== null })),
    [shown, view, q, me, archivedIds, historyFor],
  );

  const setParam = useCallback(
    (key: string, value: string | null, replace = false) =>
      setParams(
        (p) => {
          const next = new URLSearchParams(p);
          if (value === null) next.delete(key);
          else next.set(key, value);
          return next;
        },
        { replace },
      ),
    [setParams],
  );
  const open = useCallback((id: number) => setParam('task', String(id)), [setParam]);
  const prefetch = usePrefetchTasks();
  const close = () => setParam('task', null, true);
  const endDrag = useCallback(() => {
    setDragId(null);
    setOver(null);
  }, []);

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
      <Card
        card={c}
        projectName={view === 'mine' ? (names.get(c.projectId) ?? null) : null}
        today={today}
        dragging={dragId === c.id}
        locked={archivedIds.has(c.projectId)}
        onOpen={open}
        onWarm={prefetch.task}
        onDragStart={setDragId}
        onDragEnd={endDrag}
      />
    </li>
  );
  const empty = <li className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-600 dark:text-slate-400 dark:border-navy-700">Trống</li>;
  // Below Hoàn thành (an archived project: below the board): older work, on request (Plan AV).
  const olderWork = project && (
    <div data-testid="older-work" className="pt-2 text-center">
      {historyFor === null ? (
        <button
          type="button"
          onClick={() => setAskedHistory((ids) => new Set(ids).add(project.id))}
          className="-my-1 inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-xs font-bold text-brand-700 hover:bg-white/70 dark:text-brand-300 dark:hover:bg-navy-800"
        >
          <History size={14} /> Xem việc xong cũ hơn
        </button>
      ) : history.isFetching ? (
        <Loader2 size={16} className="mx-auto animate-spin text-brand-700 dark:text-brand-300" aria-label="Đang tải việc cũ" />
      ) : history.hasNextPage ? (
        <button
          type="button"
          onClick={() => void history.fetchNextPage()}
          className="-my-1 inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-xs font-bold text-brand-700 hover:bg-white/70 dark:text-brand-300 dark:hover:bg-navy-800"
        >
          <History size={14} /> Tải thêm việc cũ
        </button>
      ) : (
        <p className="py-1 text-xs text-slate-500 dark:text-slate-400">{historyCards.length ? 'Đã hiện hết việc cũ' : archived ? '' : 'Không có việc xong cũ hơn'}</p>
      )}
    </div>
  );

  const button =
    'flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400';

  return (
    // The whole width the app gives (up to 1536 px, Plan AQ): four columns of a
    // 1024 px page were 247 px wide on every screen.
    <div className="space-y-4">
      {/* One line at every width: the status words truncate rather than push the buttons down
          (a 3 px difference between its two wordings wrapped the row at 320 px, CLS 0.13). */}
      <div className="flex items-center justify-between gap-3">
        {/* The shell's header names the screen. Green: others' changes show the moment they
            are made; grey: reconnecting, the board refreshes by itself meanwhile. Said in words
            too, not by colour alone (WCAG 1.4.1). */}
        <p
          className="flex min-w-0 flex-1 items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400"
          aria-live="polite"
          title={live ? 'Thay đổi của người khác hiện ngay' : 'Đang kết nối lại; trong lúc đó bảng vẫn tự cập nhật'}
        >
          {/* There from the first frame, hidden while the board loads: arriving later, its width
              wrapped the row at 320 px (CLS 0.13). */}
          {(
            <span className={`contents ${isPending ? '[&>*]:invisible' : ''}`}>
              <span
                data-testid="tasks-live"
                data-live={live}
                aria-hidden
                className={`h-2 w-2 rounded-full ${live ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-navy-600'}`}
              />
              {/* Two words of about the same width: a longer one wrapped the row at 320 px and moved the board. */}
              <span className="truncate">{live ? 'Cập nhật tức thì' : 'Đang kết nối lại'}</span>
            </span>
          )}
        </p>
        <div className="flex shrink-0 items-center gap-2">
          {/* Its room is kept while the board loads: the button arriving wrapped the row at 320 px (CLS 0.13). */}
          {isPending ? <span aria-hidden className="h-9 w-9 shrink-0" /> : <TaskSearch value={q} onChange={setQ} />}
          {can('projects.create') && (
            <button onClick={() => setProjectDialog('new')} className={`${button} bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-200 dark:hover:bg-navy-600`}>
              <FolderPlus size={16} /> Dự án mới
            </button>
          )}
        </div>
      </div>

      {isPending && <Spinner />}

      {!isPending && (
        <>
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
            {/* At least 16rem for the name: on a phone the buttons wrap below it rather than cut it short. */}
            <div className="min-w-[min(100%,16rem)] flex-1">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <ProjectPicker
                  view={view}
                  projects={projects}
                  meId={me}
                  openCount={openCount}
                  myOpen={myOpen}
                  onChange={(v) => setParam('project', String(v))}
                />
                {(archived || readOnly) && (
                  <span data-testid="read-only" className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600 dark:bg-navy-700 dark:text-slate-300">
                    {archived ? <><Archive size={12} /> Đã lưu trữ</> : <><Eye size={12} /> Chỉ xem</>}
                  </span>
                )}
              </div>
              {meta && <p className="mt-0.5 text-xs font-semibold text-slate-500 dark:text-slate-400">{meta}</p>}
              {project?.description && <p className="mt-0.5 line-clamp-2 text-sm text-slate-500 dark:text-slate-400">{project.description}</p>}
            </div>
            {project && (
              <button
                onClick={() => setProjectDialog('current')}
                aria-label="Thành viên dự án"
                className={`${button} bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-200 dark:hover:bg-navy-600`}
              >
                <Users size={16} /> <Avatars people={project.members} max={3} />
              </button>
            )}
            {canAddTask && (
              <button onClick={() => setCreatingTask(true)} className={`${button} bg-brand-700 text-white hover:bg-brand-800`}>
                <Plus size={16} /> Tạo task
              </button>
            )}
            {project && archived && canArchive && (
              <button
                onClick={() => void archiver.run(project, false)}
                disabled={archiver.busy}
                className={`${button} bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-60 dark:bg-navy-700 dark:text-slate-200 dark:hover:bg-navy-600`}
              >
                <ArchiveRestore size={16} /> Mở lại
              </button>
            )}
          </div>

          {project && hint && (
            <div data-testid="archive-hint" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              <span className="min-w-0 flex-1">{hint} Lưu trữ để khỏi lẫn với việc đang làm.</span>
              <button
                onClick={() => void archiver.run(project, true)}
                disabled={archiver.busy}
                className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-amber-800 shadow-sm hover:bg-amber-100 disabled:opacity-60 dark:bg-navy-800 dark:text-amber-200 dark:hover:bg-navy-700"
              >
                <Archive size={14} /> Lưu trữ
              </button>
            </div>
          )}

          {projects.length === 0 && view !== 'mine' ? (
            <p className="rounded-2xl border border-dashed border-slate-200 py-14 text-center text-sm text-slate-500 dark:text-slate-400 dark:border-navy-700">Chưa có dự án nào</p>
          ) : (
            <>
              {/* Phones and tablets: one column at a time. */}
              {!wide && (
                <div>
                  <div role="tablist" aria-label="Cột" className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-3">
                    {TASK_STATUSES.map((s) => (
                      <button key={s} role="tab" aria-selected={tab === s} onClick={() => setTab(s)} className={chip(tab === s)}>
                        {TASK_STATUS_LABEL[s]} <span className="tabular-nums">{groups[s].length}</span>
                      </button>
                    ))}
                  </div>
                  <ul className="space-y-2" data-testid="task-list">
                    {groups[tab].length ? groups[tab].map(cardFor) : empty}
                  </ul>
                  {(archived || tab === 'done') && olderWork}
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
                      {/* Stays in view while a long column scrolls (the page scrolls inside <main>, under the app bar). */}
                      <h2 className="sticky top-0 z-10 -mx-1 flex items-center gap-2 rounded-xl bg-slate-100 px-2.5 pb-2.5 pt-2 text-xs font-bold uppercase tracking-wide text-slate-600 dark:bg-navy-900 dark:text-slate-400">
                        <span className={`h-2 w-2 rounded-full ${STATUS_DOT[s]}`} /> {TASK_STATUS_LABEL[s]}
                        <span className="ml-auto tabular-nums">{groups[s].length}</span>
                      </h2>
                      <ul className="flex-1 space-y-2">{groups[s].length ? groups[s].map(cardFor) : empty}</ul>
                      {s === 'done' && !archived && olderWork}
                    </section>
                  ))}
                </div>
              )}
              {wide && archived && olderWork}
            </>
          )}
        </>
      )}

      {openId !== null && <TaskDialog id={openId} onClose={close} />}
      {creatingTask && project && (
        <TaskEditor project={project} task={null} onClose={() => setCreatingTask(false)} onSaved={(t) => open(t.id)} />
      )}
      {projectDialog === 'new' && (
        <ProjectEditor project={null} canEdit onClose={() => setProjectDialog(null)} onSaved={(p) => setParam('project', String(p.id))} />
      )}
      {projectDialog === 'current' && project && (
        <ProjectEditor project={project} canEdit={canManage} canArchive={canArchive} onClose={() => setProjectDialog(null)} />
      )}
    </div>
  );
}

/** Task search as a small button; it opens into a field and stays open while it holds text. */
function TaskSearch({ value, onChange }: { value: string; onChange: (q: string) => void }) {
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const close = () => {
    onChange('');
    setOpen(false);
  };

  if (!open && !value)
    return (
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          requestAnimationFrame(() => input.current?.focus());
        }}
        aria-label="Tìm task"
        title="Tìm task"
        className="grid h-9 w-9 place-items-center rounded-xl bg-slate-100 text-slate-600 transition-colors hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 dark:bg-navy-700 dark:text-slate-300 dark:hover:bg-navy-600"
      >
        <Search size={16} />
      </button>
    );

  return (
    <label className="relative block">
      <span className="sr-only">Tìm task</span>
      <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
      <input
        ref={input}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && close()}
        onBlur={() => !value && setOpen(false)}
        placeholder="Tìm task"
        className={`${ui.fieldBox} h-9 w-44 pl-8 pr-8 sm:w-60`}
      />
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={close}
        aria-label="Xoá tìm kiếm"
        className="absolute right-1 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-navy-700 dark:hover:text-slate-200"
      >
        <X size={14} />
      </button>
    </label>
  );
}
