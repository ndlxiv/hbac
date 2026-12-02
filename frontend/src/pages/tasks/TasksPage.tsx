import { EmptyState, ErrorState } from '../../components/ui/StatePanel';
import { DataTable } from '../../components/ui/DataTable';
import { canCreateTask, canManageProject, TASK_STATUSES, TASK_STATUS_LABEL, type TaskCard, type TaskStatus } from '@hbac/contract';
import { friendlyError } from '@hbac/contract';
import { Archive, ArchiveRestore, Eye, History, Loader2, MessageSquare, Paperclip, Plus, Search, Users, SquareKanban, List } from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/auth';
import { useMediaQuery } from '../../hooks/use-media-query';
import { useKeepTasks, usePrefetchTasks, useProjectHistory, usePublicLink, useTasks, useTasksLive } from '../../services/queries';
import { findByRef } from '../../lib/public-link';
import { readKeptTaskRefs } from '../../lib/task-store';
import { ProjectEditor, useProjectArchiver } from './ProjectEditor';
import { ProjectPicker } from './ProjectPicker';
import { archiveHint, dueState, filterCards, groupByStatus, NO_FILTER, projectMeta, refineCards, vnToday, withHistory, type CardFilter, type View } from './task-board';
import { Avatars, DueBadge, PriorityTag, STATUS_PILL, Assignees } from './TaskBits';
import { TaskDialog } from './TaskDialog';
import { TaskEditor } from './TaskEditor';
import { useTaskMover } from './use-task-mover';
import * as ui from '../../components/ui/styles';
import { FilterPopover } from '../../components/ui/FilterBar';
import { Spinner } from '../../components/ui/Spinner';
import { Tabs } from '../../components/ui/Tabs';
import { useToast } from '../../contexts/toast';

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
      className={`block w-full rounded-xl border border-slate-100 bg-white p-3 text-left transition-colors hover:border-brand-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 dark:border-navy-700 dark:bg-navy-800 dark:hover:border-brand-500/40 ${
        dragging ? 'opacity-40' : ''
      }`}
    >
      {/* The project as a tag above the title (as drawn, Plan BD). */}
      {projectName && <span className="mb-1.5 inline-block max-w-full truncate rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-navy-700 dark:text-slate-300">{projectName}</span>}
      <span className="line-clamp-2 block min-w-0 break-words text-sm font-semibold leading-snug text-slate-800 dark:text-slate-100">{card.title}</span>
      <span className="mt-2.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
        <PriorityTag priority={card.priority} />
        {card.dueDate && <DueBadge date={card.dueDate} state={dueState(card, today)} today={today} />}
        {card.commentCount > 0 && (
          <span className="flex items-center gap-0.5 tabular-nums" aria-label={`${card.commentCount} bình luận`}>
            <MessageSquare size={12} /> {card.commentCount}
          </span>
        )}
        {card.linkCount > 0 && (
          <span className="flex items-center gap-0.5 tabular-nums" aria-label={`${card.linkCount} link`}>
            <Paperclip size={12} /> {card.linkCount}
          </span>
        )}
        <span className="ml-auto">
          <Assignees people={card.assignees} />
        </span>
      </span>
    </button>
  );
});

const TASK_DOT: Record<TaskStatus, string> = {
  todo: 'bg-slate-400 dark:bg-slate-500',
  doing: 'bg-brand-500 dark:bg-brand-400',
  review: 'bg-amber-500 dark:bg-amber-400',
  done: 'bg-emerald-500 dark:bg-emerald-400',
};

const TASK_SHORT: Record<TaskStatus, string> = {
  todo: 'Cần làm',
  doing: 'Đang làm',
  review: 'Chờ duyệt',
  done: 'Xong',
};

/**
 * Projects and their boards (Plans L, M). Opens on "Việc của tôi" (what is
 * assigned to me, across projects); a searchable dropdown switches to any project. Every current member reads every project; its members
 * work in it and its managers run it. Four columns with drag and drop from the
 * lg breakpoint; below it, one column at a time behind tabs. The project and
 * the open task live in the URL (?project=3&task=12), so notification links
 * land in the right place.
 */
export function TasksPage() {
  const { data: board, isPending, isError, refetch } = useTasks();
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
  const taskRef = params.get('task');
  // A task the page already holds opens at once, with no request (Plan CK, as Plan AK): a card on the board,
  // one just clicked (an older finished one is not on the board), one kept on this device. Only a task held
  // nowhere, as from a mail before the board has loaded, is asked of the server.
  const clicked = useRef(new Map<string, number>());
  const localTask = useMemo(
    () => findByRef(taskRef, [...(cards ?? []), ...[...clicked.current].map(([publicId, id]) => ({ id, publicId })), ...(taskRef ? readKeptTaskRefs(me) : [])]),
    [taskRef, cards, me],
  );
  const taskLink = usePublicLink('tasks', taskRef, !localTask);
  const taskTarget = localTask ?? taskLink.data ?? null;
  const openId = taskTarget?.id ?? null;
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<TaskStatus>('todo');
  // A new task, from Thêm việc (the column it was asked in: the task then moves there).
  const [creating, setCreating] = useState<TaskStatus | null>(null);
  const [filter, setFilter] = useState<CardFilter>(NO_FILTER);
  const toast = useToast();
  const layout = params.get('layout') === 'list' ? 'list' : 'board';
  const [projectDialog, setProjectDialog] = useState<'new' | 'current' | null>(null);
  const [dragId, setDragId] = useState<number | null>(null);
  const [over, setOver] = useState<TaskStatus | null>(null);
  const today = vnToday();

  // What to show: the URL's choice, else the open task's project, else "Việc của tôi"
  // (what is assigned to me, the page's default, decided 27/09/2026).
  const param = params.get('project');
  // Every project a member may see is on the board, so a project link is found there and never asked of the
  // server (Plan CK); one that is not there falls back to "Việc của tôi", as before UUIDs.
  const projectTarget = useMemo(() => (param === 'mine' ? null : findByRef(param, projects)), [param, projects]);
  // An old numeric link, or a UUID typed in capitals, takes the canonical address without a step in the history.
  useEffect(() => {
    const next = new URLSearchParams(params);
    let changed = false;
    if (taskRef && taskTarget && taskRef !== taskTarget.publicId) { next.set('task', taskTarget.publicId); changed = true; }
    if (param && projectTarget && param !== projectTarget.publicId) { next.set('project', projectTarget.publicId); changed = true; }
    if (changed) setParams(next, { replace: true });
  }, [params, setParams, taskRef, taskTarget, param, projectTarget]);
  const view: View = useMemo(() => {
    if (param === 'mine') return 'mine';
    if (projectTarget) return projectTarget.id;
    const task = openId ? cards?.find((c) => c.id === openId) : undefined;
    if (task) return task.projectId;
    return 'mine';
  }, [param, projectTarget, openId, cards]);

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
  // From "Việc của tôi", a task goes into a project one may add to (Plan BF): the editor asks which.
  const addable = useMemo(
    () => projects.filter((p) => canCreateTask(p.members.find((m) => m.memberId === me)?.role ?? null, manageAll, Boolean(p.archivedAt))),
    [projects, me, manageAll],
  );
  const canAddHere = view === 'mine' ? addable.length > 0 : canAddTask;
  const addTask = (status: TaskStatus = 'todo') => {
    if (isPending) return;
    if (!canAddHere) {
      toast.info(view === 'mine' ? 'Bạn chưa ở dự án nào để thêm việc.' : archived ? 'Dự án đã lưu trữ, không thêm việc được.' : 'Bạn chỉ xem dự án này; người trong dự án mới thêm việc được.');
      return;
    }
    setCreating(status);
  };

  useEffect(() => {
    if (params.get('new') !== '1' || isPending) return;
    if (canAddHere) setCreating('todo');
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete('new');
      return next;
    }, { replace: true });
  }, [params, isPending, canAddHere, setParams]);

  // The board holds the work in progress (Plan AV). A project's older finished
  // tasks are read when asked for, 100 at a time; an archived project's when it is opened.
  const [askedHistory, setAskedHistory] = useState<ReadonlySet<number>>(() => new Set());
  const historyFor = project && (archived || askedHistory.has(project.id)) ? project.id : null;
  const history = useProjectHistory(historyFor, historyFor !== null);
  const historyCards = useMemo(() => history.data?.pages.flatMap((pg) => pg.cards) ?? [], [history.data]);
  const shown = useMemo(() => (historyFor !== null ? withHistory(cards ?? [], historyCards) : (cards ?? [])), [cards, historyCards, historyFor]);

  const groups = useMemo(
    () => groupByStatus(refineCards(filterCards(shown, { view, q, meId: me, archived: archivedIds, oldDone: historyFor !== null }), filter, me, today)),
    [shown, view, q, me, archivedIds, historyFor, filter, today],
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
  const open = useCallback((id: number, publicId?: string) => {
    const ref = publicId ?? shown.find((c) => c.id === id)?.publicId;
    if (!ref) return;
    clicked.current.set(ref.toLowerCase(), id);
    setParam('task', ref);
  }, [setParam, shown]);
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
  const addAtFoot = (s: TaskStatus) =>
    canAddHere && !archived ? (
      <button type="button" onClick={() => addTask(s)} className="mt-2 flex min-h-9 w-full items-center gap-1.5 rounded-lg px-2 text-sm font-bold text-brand-700 hover:bg-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:text-brand-300 dark:hover:bg-navy-800 dark:focus-visible:ring-brand-400">
        <Plus size={15} aria-hidden /> Thêm việc
      </button>
    ) : null;

  return (
    // The whole width the app gives (up to 1536 px, Plan AQ): four columns of a
    // 1024 px page were 247 px wide on every screen.
    <div className="space-y-3 sm:space-y-4">
      {/* As drawn (Plan BF): which board, whether it is live, then the search, Lọc and Thêm việc,
          on one row from sm. Everything stands from the first frame (CLS). */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <div className="flex min-w-0 basis-full items-center gap-2 sm:flex-1 sm:basis-auto sm:gap-3">
          <div className="min-w-0 flex-1 sm:w-[300px] sm:flex-none">
            <ProjectPicker
              view={view}
              projects={projects}
              meId={me}
              openCount={openCount}
              myOpen={myOpen}
              disabled={isPending}
              onChange={(v) => setParam('project', typeof v === 'number' ? projects.find((p) => p.id === v)?.publicId ?? null : v)}
              onNewProject={can('projects.create') ? () => setProjectDialog('new') : undefined}
            />
          </div>
          {/* Green: others' changes show the moment they are made; grey: reconnecting, the board
              refreshes by itself meanwhile. The words are for screen readers and the tooltip only
              (the user dropped the visible text, 27/10/2026), so it is not by colour alone (WCAG 1.4.1). */}
          <p
            className={`hidden shrink-0 items-center gap-2 text-xs font-semibold sm:flex ${live ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'} ${isPending ? 'invisible' : ''}`}
            aria-live="polite"
            title={live ? 'Thay đổi của người khác hiện ngay' : 'Đang kết nối lại; trong lúc đó bảng vẫn tự cập nhật'}
          >
            <span data-testid="tasks-live" data-live={live} aria-hidden className={`h-2 w-2 rounded-full ${live ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-navy-600'}`} />
            <span className="sr-only">{live ? 'Đang cập nhật trực tiếp' : 'Đang kết nối lại'}</span>
          </p>
          {/* On a phone how it is shown sits here, not on a row of its own over the list (Plan BZ). */}
          <div role="group" aria-label="Cách xem" className="flex shrink-0 gap-0.5 rounded-xl bg-slate-100 p-0.5 sm:hidden dark:bg-navy-800">
            {([['board', 'Bảng', SquareKanban], ['list', 'Danh sách', List]] as const).map(([k, label, Icon]) => (
              <button
                key={k}
                type="button"
                aria-label={label}
                aria-pressed={layout === k}
                onClick={() => setParam('layout', k === 'list' ? 'list' : null, true)}
                className={`grid h-9 w-9 place-items-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${layout === k ? 'bg-white text-brand-700 shadow-sm dark:bg-navy-700 dark:text-brand-200' : 'text-slate-600 dark:text-slate-300'}`}
              >
                <Icon size={16} aria-hidden />
              </button>
            ))}
          </div>
        </div>
        <div className="hidden w-full items-center gap-2 sm:flex sm:w-auto">
          <label className="relative block min-w-0 flex-1 sm:w-60 sm:flex-none">
            <span className="sr-only">Tìm việc</span>
            <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setQ('')} placeholder="Tìm việc…" className={`${ui.field} h-11 py-0 pl-9 sm:h-9`} />
          </label>
          <FilterMenu value={filter} onChange={setFilter} mineOption={view !== 'mine'} />
          <button type="button" onClick={() => addTask()} aria-label="Thêm việc" className={`${ui.button.primarySm} shrink-0 whitespace-nowrap`} data-testid="task-add">
            <Plus size={15} aria-hidden /> Thêm việc
          </button>
        </div>
      </div>

      <Tabs
        label="Cách xem"
        items={[
          { key: 'board', label: 'Bảng' },
          { key: 'list', label: 'Danh sách' },
        ]}
        value={layout}
        onChange={(k) => setParam('layout', k === 'list' ? 'list' : null, true)}
        className="!hidden sm:!flex sm:!w-full"
      />

      {isPending && <Spinner />}

      {isError && !board && <ErrorState detail="Chưa tải được dự án và công việc." retry={() => void refetch()} />}
      {board && projects.length === 0 && (
        <EmptyState title="Chưa có dự án" detail="Nhờ trưởng ban thêm bạn vào dự án khi dự án được tạo."
          action={can('projects.create') && <button type="button" className={ui.button.primary} onClick={() => setProjectDialog('new')}>Tạo dự án</button>} />
      )}
      {board && projects.length > 0 && (
        <>
          {project && (
            // A project's own line: what it is, its people, whether one only reads it.
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
              {(archived || readOnly) && (
                <span data-testid="read-only" className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600 dark:bg-navy-700 dark:text-slate-300">
                  {archived ? <><Archive size={12} /> Đã lưu trữ</> : <><Eye size={12} /> Chỉ xem</>}
                </span>
              )}
              {meta && <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{meta}</span>}
              {project.eventPublicId && can('events.manage') && (
                <Link to={`/events/${project.eventPublicId}`} className="text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">Sự kiện: {project.eventTitle}</Link>
              )}
              {project.description && <span className="line-clamp-1 min-w-0 flex-1 text-slate-600 dark:text-slate-300">{project.description}</span>}
              <span className="ml-auto flex items-center gap-2">
                <button
                  onClick={() => setProjectDialog('current')}
                  aria-label="Thành viên dự án"
                  className={`${button} bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-200 dark:hover:bg-navy-600`}
                >
                  <Users size={16} /> <Avatars people={project.members} max={3} />
                </button>
                {archived && canArchive && (
                  <button
                    onClick={() => void archiver.run(project, false)}
                    disabled={archiver.busy}
                    className={`${button} bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-60 dark:bg-navy-700 dark:text-slate-200 dark:hover:bg-navy-600`}
                  >
                    <ArchiveRestore size={16} /> Mở lại
                  </button>
                )}
              </span>
            </div>
          )}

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

          {view === 'mine' && addable.length === 0 && !TASK_STATUSES.some((status) => groups[status].length) ? (
            <EmptyState title="Bạn chưa có việc được giao"
              action={projects[0] && <button type="button" className={ui.button.secondarySm} onClick={() => setParam('project', projects[0]!.publicId)}>Xem dự án của CLB</button>} />
          ) : layout === 'list' ? (
            <TaskTable groups={groups} names={view === 'mine' ? names : null} today={today} onOpen={open} onWarm={prefetch.task} />
          ) : (
            <>
              {/* Phones and tablets: one column at a time, compact dot tabs without numbers so all 4 fit cleanly. */}
              {!wide && (
                <div>
                  <div role="tablist" aria-label="Cột" className="mb-2.5 grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-navy-800">
                    {TASK_STATUSES.map((s) => (
                      <button
                        key={s}
                        role="tab"
                        aria-selected={tab === s}
                        onClick={() => setTab(s)}
                        className={`flex min-h-8 items-center justify-center gap-1 rounded-lg px-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
                          tab === s
                            ? 'bg-white text-brand-700 shadow-sm dark:bg-navy-700 dark:text-brand-200'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${TASK_DOT[s]}`} />
                        <span className="truncate">{TASK_SHORT[s]}</span>
                      </button>
                    ))}
                  </div>
                  <ul className="space-y-2" data-testid="task-list">
                    {groups[tab].length ? groups[tab].map(cardFor) : empty}
                  </ul>
                  {addAtFoot(tab)}
                  {(archived || tab === 'done') && olderWork}
                </div>
              )}

              {/* Laptops: the board. */}
              {wide && (
                <div className="grid grid-cols-4 items-start gap-4">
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
                      className={`flex flex-col self-start rounded-2xl p-2.5 transition-[background-color,opacity] ${
                        over === s
                          ? 'bg-brand-50 ring-2 ring-brand-300 dark:bg-brand-500/10 dark:ring-brand-500/40'
                          : 'bg-slate-100/70 dark:bg-navy-900/50'
                      } ${dragged && dragged.status !== s && !accepts(s) ? 'opacity-40' : ''}`}
                    >
                      {/* Stays in view while a long column scrolls (the page scrolls inside <main>, under the app bar). */}
                      <h2 className="sticky top-0 z-10 -mx-1 flex items-center gap-2 rounded-xl bg-slate-100 px-2.5 pb-2.5 pt-2 text-sm font-semibold text-slate-700 dark:bg-navy-900 dark:text-slate-300">
                        {TASK_STATUS_LABEL[s]}
                        <span className="ml-auto rounded-md bg-white px-2 py-0.5 tabular-nums text-slate-600 dark:bg-navy-800 dark:text-slate-300">{groups[s].length}</span>
                      </h2>
                      <ul className="space-y-2">{groups[s].length ? groups[s].map(cardFor) : empty}</ul>
                      {addAtFoot(s)}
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

      {(openId !== null || taskLink.gone || taskLink.failed) && (
        <TaskDialog id={openId} failure={taskLink.failed ? { message: friendlyError(taskLink.error), retry: () => void taskLink.refetch() } : null} onClose={close} />
      )}
      {creating && (
        <TaskEditor
          project={project}
          choices={project ? undefined : addable}
          task={null}
          onClose={() => setCreating(null)}
          onSaved={(t) => {
            // Asked in another column: the new task goes there, by the same rules as a drag.
            if (creating !== 'todo') void moveTo(t, creating);
            else open(t.id, t.publicId);
          }}
        />
      )}
      {projectDialog === 'new' && (
        <ProjectEditor project={null} canEdit onClose={() => setProjectDialog(null)} onSaved={(p) => setParam('project', p.publicId)} />
      )}
      {projectDialog === 'current' && project && (
        <ProjectEditor project={project} canEdit={canManage} canArchive={canArchive} onClose={() => setProjectDialog(null)} />
      )}
    </div>
  );
}

const TASK_FILTER_LABELS: Array<{ key: keyof CardFilter; label: string; projectOnly?: true }> = [
  { key: 'mine', label: 'Việc giao cho tôi', projectOnly: true },
  { key: 'unassigned', label: 'Chưa giao cho ai', projectOnly: true },
  { key: 'high', label: 'Ưu tiên cao' },
  { key: 'dueSoon', label: 'Hạn trong 7 ngày hoặc quá hạn' },
];

/** Lọc (Plan DM): shared FilterPopover (native popover on sm+, BottomSheet on phones). */
function FilterMenu({ value, onChange, mineOption }: { value: CardFilter; onChange: (f: CardFilter) => void; mineOption: boolean }) {
  const items = TASK_FILTER_LABELS.filter((it) => !it.projectOnly || mineOption);
  const n = items.filter((it) => value[it.key]).length;
  return (
    <FilterPopover
      label="Lọc công việc"
      count={n}
      onClear={() => onChange(NO_FILTER)}
      widthClass="w-64"
      testId="tasks-filter-button"
    >
      <div className="space-y-1">
        {items.map((it) => (
          <label key={it.key} className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-navy-700">
            <input type="checkbox" checked={value[it.key]} onChange={(e) => onChange({ ...value, [it.key]: e.target.checked })} />
            <span>{it.label}</span>
          </label>
        ))}
      </div>
    </FilterPopover>
  );
}

/** Danh sách (Plan BF): every task of the board in one table, column by column; a row opens it. */
function TaskTable({ groups, names, today, onOpen, onWarm }: {
  groups: Record<TaskStatus, TaskCard[]>;
  /** Project names, for "Việc của tôi" where tasks of several projects sit together. */
  names: Map<number, string> | null;
  today: string;
  onOpen: (id: number) => void;
  onWarm: (id: number) => void;
}) {
  const rows = TASK_STATUSES.flatMap((s) => groups[s]);
  if (rows.length === 0) return <p className="rounded-2xl border border-dashed border-slate-200 py-14 text-center text-sm text-slate-500 dark:border-navy-700 dark:text-slate-400">Không có việc nào</p>;
  const title = (c: (typeof rows)[number]) => (
    <>
      <button type="button" onClick={() => onOpen(c.id)} onFocus={() => onWarm(c.id)} onPointerEnter={() => onWarm(c.id)} className="text-left font-semibold text-slate-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:text-slate-100 dark:focus-visible:ring-brand-400">
                  {c.title}
                </button>
      <span className="ml-2 align-middle"><PriorityTag priority={c.priority} /></span>
    </>
  );
  const status = (c: (typeof rows)[number]) => <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-bold ${STATUS_PILL[c.status]}`}>{TASK_STATUS_LABEL[c.status]}</span>;
  return (
    <div className={`${ui.card} !p-0 overflow-hidden`}>
      <DataTable
        label="Danh sách việc"
        testId="task-table"
        rows={rows}
        rowKey={(c) => c.id}
        sticky={false}
        // Below lg one line a task, wrapping: its title, then where it stands, when it is due and who.
        cards={{
          below: 'lg',
          render: (c) => (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3 hover:bg-slate-50 dark:hover:bg-navy-700/40">
              <div className="w-full">{title(c)}</div>
              {names && <span className="text-xs text-slate-500 dark:text-slate-400">{names.get(c.projectId)}</span>}
              {status(c)}
              {c.dueDate && <DueBadge date={c.dueDate} state={dueState(c, today)} today={today} />}
              <span className="ml-auto"><Assignees people={c.assignees} /></span>
            </div>
          ),
        }}
        columns={[
          { key: 'title', header: 'Việc', className: 'py-3', cell: (c) => title(c) },
          names && { key: 'project', header: 'Dự án', className: 'py-3 text-slate-500 dark:text-slate-400', cell: (c: (typeof rows)[number]) => names.get(c.projectId) },
          { key: 'status', header: 'Trạng thái', className: 'py-3', cell: (c) => status(c) },
          { key: 'due', header: 'Hạn', className: 'py-3', cell: (c) => (c.dueDate ? <DueBadge date={c.dueDate} state={dueState(c, today)} today={today} /> : <span className="text-slate-500">–</span>) },
          { key: 'who', header: 'Người làm', className: 'py-3', cell: (c) => <Assignees people={c.assignees} /> },
        ]}
      />
    </div>
  );
}
