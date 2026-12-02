import {
  canEditTask, claimProblem, friendlyError, TASK_PRIORITY_LABEL, TASK_STATUS_LABEL, type Project, type TaskActivity, type TaskStatus,
} from '@hbac/contract';
import type { LinkFailure } from '../../lib/public-link';
import {
  Archive, ArrowRight, CalendarClock, Check, Clock3, Eye, Flag, Loader2, PencilLine, Play, Plus, RotateCcw, Send, Trash2, Undo2, UserPlus, X, type LucideIcon,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAuth } from '../../contexts/auth';
import { CommentBox } from './CommentBox';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useMediaQuery } from '../../hooks/use-media-query';
import { vnClock } from '../../lib/format';
import { useClaimTask, useCommentTask, useDeleteTask, useTask, useTasks } from '../../services/queries';
import { Avatar } from '../../components/ui/Avatar';
import { useAvatarOf } from '../../services/queries';
import type { HeldDetail } from '../../lib/task-changes';
import { activityTime, draftKey, groupActivity, readDraft, unconfirmed, writeDraft, type PendingComment } from './task-activity';
import { dueState, vnToday } from './task-board';
import { Avatars, PRIORITY_TONE, STATUS_PILL } from './TaskBits';
import { AssigneesField, DescriptionField, DueField, LinksField, PriorityField, TitleField, useTaskPatch } from './TaskInline';
import { useTaskAccess, useTaskMover } from './use-task-mover';
import { MoreMenu } from '../../components/ui/MoreMenu';
import { MemberLink } from '../../components/MemberLink';
import * as ui from '../../components/ui/styles';
import { Modal } from '../../components/ui/Modal';

/** The moves offered as buttons, per column, before the rules filter them for this member. */
const ACTIONS: Record<TaskStatus, Array<{ to: TaskStatus; label: string; icon: LucideIcon; primary?: boolean }>> = {
  todo: [
    { to: 'doing', label: 'Bắt đầu làm', icon: Play, primary: true },
    { to: 'review', label: 'Nộp', icon: Send },
  ],
  doing: [
    { to: 'review', label: 'Nộp', icon: Send, primary: true },
    { to: 'todo', label: 'Về Cần làm', icon: Undo2 },
  ],
  review: [
    { to: 'done', label: 'Duyệt', icon: Check, primary: true },
    { to: 'doing', label: 'Yêu cầu sửa', icon: Undo2 },
  ],
  done: [{ to: 'doing', label: 'Mở lại', icon: RotateCcw }],
};

/** The icon and tint of a timeline event, in the same 28px column as a commenter's avatar. */
function eventLook(a: TaskActivity): { icon: LucideIcon; tint: string; what: string } {
  const slate = 'bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-300';
  if (a.kind === 'created') return { icon: Plus, tint: slate, what: 'tạo việc' };
  if (a.kind === 'edit') return { icon: PencilLine, tint: slate, what: a.body.charAt(0).toLowerCase() + a.body.slice(1) };
  if (a.toStatus === 'review') return { icon: Send, tint: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300', what: 'nộp việc' };
  if (a.toStatus === 'done') return { icon: Check, tint: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300', what: 'duyệt việc' };
  if (a.fromStatus === 'review') return { icon: Undo2, tint: 'bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300', what: 'yêu cầu sửa' };
  if (a.fromStatus === 'done') return { icon: RotateCcw, tint: slate, what: 'mở lại việc' };
  return {
    icon: ArrowRight,
    tint: 'bg-brand-100 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300',
    what: `chuyển sang ${TASK_STATUS_LABEL[a.toStatus ?? 'todo']}`,
  };
}

/**
 * One line of the timeline. Every line has the same shape: a 28px mark (an
 * avatar for a comment, an icon for an event), a header line, and an optional
 * body box, so names, text and boxes line up down the whole list.
 */
function ActivityLine({ a, continued, own }: { a: TaskActivity; continued: boolean; own: { taskId: number; me: string; archived: boolean } }) {
  const avatarOf = useAvatarOf();
  const comment = a.kind === 'comment';
  const look = comment ? null : eventLook(a);
  const body = comment || (a.kind === 'status' && a.body) ? a.body : '';
  // A comment right after the same person's last one: only its text (Plan AT 3).
  if (continued) {
    return (
      <li data-testid="task-comment" data-continued="1" className="-mt-2 flex gap-3 pr-4" title={activityTime(a.at)}>
        <span className="w-7 shrink-0" />
        <CommentBox a={a} taskId={own.taskId} mine={a.by.memberId === own.me} archived={own.archived} />
      </li>
    );
  }
  return (
    <li data-testid={comment ? 'task-comment' : 'task-event'} className={`flex gap-3 ${comment ? 'pr-4' : ''}`}>
      {look ? (
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${look.tint}`}>
          <look.icon size={14} />
        </span>
      ) : (
        <Avatar name={a.by.fullName} url={avatarOf(a.by.memberId)} tint="bg-brand-700 text-white" />
      )}
      <div className="min-w-0 flex-1">
        <p className="flex min-h-7 flex-wrap items-center gap-x-1.5 text-sm text-slate-500 dark:text-slate-400">
          <MemberLink memberId={a.by.memberId} className="font-semibold text-slate-700 dark:text-slate-200">{a.by.fullName}</MemberLink>
          {look && <span>{look.what}</span>}
          <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400" title={vnClock(a.at)}>{activityTime(a.at)}</span>
        </p>
        {comment ? (
          <div className="mt-1 flex">
            <CommentBox a={a} taskId={own.taskId} mine={a.by.memberId === own.me} archived={own.archived} />
          </div>
        ) : (
          body && <p className="mt-1 whitespace-pre-wrap break-words rounded-xl bg-amber-50 px-3 py-2 text-sm text-slate-700 dark:bg-amber-500/10 dark:text-slate-200">{body}</p>
        )}
      </div>
    </li>
  );
}

/**
 * A comment of mine on its way (Plan AJ 2.1), drawn exactly as its confirmed line
 * will be (same grouping, same box), so the swap is invisible; only a small clock
 * outside the box says it is still being sent. Refused, it turns red with a way to retry.
 */
function PendingLine({ c, continued, onRetry, onDrop }: { c: PendingComment; continued: boolean; onRetry: () => void; onDrop: () => void }) {
  const { member } = useAuth();
  const avatarOf = useAvatarOf();
  const box = (
    <div className="relative">
      <p
        className={`whitespace-pre-wrap break-words rounded-xl px-3 py-2 text-sm text-slate-700 dark:text-slate-200 ${
          c.failed ? 'bg-rose-50 dark:bg-rose-500/10' : 'bg-slate-50 dark:bg-navy-900/60'
        }`}
      >
        {c.body}
      </p>
      {!c.failed && (
        <Clock3 size={12} aria-label="Đang gửi" className="absolute -right-4 bottom-1 text-slate-500 dark:text-slate-400" />
      )}
    </div>
  );
  const failedLine = c.failed && (
    <p className="mt-1 flex items-center gap-2 text-xs">
      <span className="font-semibold text-rose-600 dark:text-rose-400">Chưa gửi được</span>
      <button type="button" onClick={onRetry} className="-my-2 py-2 font-bold text-brand-700 hover:underline dark:text-brand-300">
        Gửi lại
      </button>
      <button type="button" onClick={onDrop} className="-my-2 py-2 font-semibold text-slate-500 hover:underline dark:text-slate-400">
        Bỏ
      </button>
    </p>
  );
  if (continued) {
    return (
      <li data-testid="task-comment-pending" data-failed={c.failed} data-continued="1" className="-mt-2 flex gap-3">
        <span className="w-7 shrink-0" />
        <div className="min-w-0 flex-1 pr-4">
          {box}
          {failedLine}
        </div>
      </li>
    );
  }
  return (
    <li data-testid="task-comment-pending" data-failed={c.failed} className="flex gap-3">
      <Avatar name={member?.fullName ?? ''} url={avatarOf(member?.memberId ?? '')} tint="bg-brand-700 text-white" />
      <div className="min-w-0 flex-1 pr-4">
        <p className="flex min-h-7 flex-wrap items-center gap-x-1.5 text-sm text-slate-500 dark:text-slate-400">
          <span className="font-semibold text-slate-700 dark:text-slate-200">{member?.fullName}</span>
        </p>
        <div className="mt-1">{box}</div>
        {failedLine}
      </div>
    </li>
  );
}

/** A labelled value in the side panel: label on the left, value on the right, every row the same height. */
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-9 grid-cols-[7rem_minmax(0,1fr)] items-start gap-3 py-1">
      <dt className="pt-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="flex min-h-8 min-w-0 items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">{children}</dd>
    </div>
  );
}


/** The tab's own storage, or null where the browser refuses it (private mode, blocked site data). */
const session = (): Storage | null => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

const SECTION = 'mb-2 text-xs font-semibold text-slate-500 dark:text-slate-400';

/** One task: details, links, the moves this member may make, and the timeline with a comment box. */
export function TaskDialog({ id, failure = null, onClose }: { id: number | null; failure?: LinkFailure | null; onClose: () => void }) {
  const { data, isPending: reading, isError: failed } = useTask(id);
  // id null: a link that named no task this member can find (deleted, mistyped, Plan CK). The dialog opens
  // and says so, as it does when the task itself answers 404; a query that never runs is not waited for.
  const isPending = id !== null && reading;
  const isError = id === null || failed;
  const { data: board } = useTasks();
  const project = board?.projects?.find((p) => p.id === data?.task.projectId) ?? null;


  return (
    // The work size (Plan CY 2, after Plan CW): a phone's whole screen, a fixed height from lg, so the task arriving
    // does not move it.
    <Modal open onClose={onClose} size="work" label={data?.task.title ?? 'Công việc'} testId="task-dialog">
        {isPending && <Loader2 size={22} className="mx-auto my-16 animate-spin text-brand-700 dark:text-brand-300" />}
        {id === null && failure ? (
          // The link could not be looked up (a network blip, a 5xx), which says nothing about the task: try again.
          <div className="p-8 text-center" role="alert" data-testid="task-link-failed">
            <p className="text-sm text-slate-500 dark:text-slate-400">Chưa mở được việc này: {failure.message}</p>
            <div className="mt-4 flex justify-center gap-2">
              <button type="button" onClick={failure.retry} className="rounded-xl bg-brand-700 px-4 py-2 text-sm font-bold text-white">
                Thử lại
              </button>
              <button type="button" onClick={onClose} className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-bold text-slate-600 dark:bg-navy-700 dark:text-slate-200">
                Đóng
              </button>
            </div>
          </div>
        ) : (isError || data?.deleted) && (
          <div className="p-8 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">{data?.deleted ? 'Việc đã bị xoá.' : 'Không tìm thấy việc. Có thể việc đã bị xoá.'}</p>
            <button onClick={onClose} className="mt-4 rounded-xl bg-slate-100 px-4 py-2 text-sm font-bold text-slate-600 dark:bg-navy-700 dark:text-slate-200">
              Đóng
            </button>
          </div>
        )}
        {data && !data.deleted && <Body detail={data} project={project} onClose={onClose} />}
    </Modal>
  );
}

function Body({ detail, project, onClose }: { detail: HeldDetail; project: Project | null; onClose: () => void }) {
  const projectName = project?.name ?? '';
  const t = detail.task;
  // Only the card is known yet: the rest is on its way (Plan AJ 2.4).
  const partial = Boolean(detail.partial);
  // Outside the task's project: everything reads, nothing is offered.
  const actor = useTaskAccess()(t);
  const { member } = useAuth();
  // Its reviewers, or its creator until it is submitted (Plan AS): the server's own rule.
  const mayEdit = canEditTask(actor, t.createdBy.memberId === member?.memberId, t.status);
  // Fields are edited where they are shown (Plan AT 2), once the whole task is here.
  const editable = mayEdit && !partial;
  const { patch, saving } = useTaskPatch(t);
  const inline = { task: t, editable, patch, saving };
  const { moveTo, canMove, busy } = useTaskMover();
  const comment = useCommentTask();
  // Nhận việc (Plan DE A): someone in the project takes a task nobody has yet.
  const claim = useClaimTask();
  const mayClaim =
    !partial &&
    Boolean(member) &&
    claimProblem({ inProject: Boolean(project?.members.some((m) => m.memberId === member?.memberId)), assignees: t.assignees.length, status: t.status, archived: Boolean(project?.archivedAt) }) === null;
  const confirm = useConfirm();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const del = useDeleteTask({
    done: () => toast.success('Đã xoá việc'),
    failed: (e) => {
      if (!handleAuthError(e)) toast.error(`Chưa xoá được: ${friendlyError(e)}`);
    },
  });
  // What was being typed comes back when the task is opened again (Plan AT 3).
  const draft = draftKey(member?.memberId ?? '', t.id);
  const [text, setTextState] = useState(() => readDraft(session(), draft));
  const setText = (v: string) => {
    setTextState(v);
    writeDraft(session(), draft, v);
  };
  const [pending, setPending] = useState<PendingComment[]>([]);
  const box = useRef<HTMLTextAreaElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const sent = useRef(false);
  const nextKey = useRef(0);

  // The box grows with what is typed, up to about eight lines, then scrolls.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [text]);

  const [moving, setMoving] = useState<TaskStatus | null>(null);
  const actions = ACTIONS[t.status].filter((a) => canMove(t, a.to));
  // One layout in the DOM, the one that fits (as the board does).
  const wide = useMediaQuery('(min-width: 1024px)');
  // Mine on their way, until their confirmed lines are in: dropped in the very
  // render that draws those lines, then forgotten (Plan AT 3, no flicker).
  const me = member?.memberId ?? '';
  const waiting = unconfirmed(detail.activity, pending, me);
  useEffect(() => {
    if (waiting.length !== pending.length) setPending(waiting);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the lengths say when a comment was confirmed; the arrays are new each render
  }, [waiting.length, pending.length]);
  const [tab, setTab] = useState<'details' | 'activity'>('details');
  const comments = detail.activity.filter((a) => a.kind === 'comment').length + waiting.length;
  /**
   * The conversation follows its newest line, as a chat does: on opening, when
   * the full task arrives after the one remembered, when someone writes, when I
   * send. Only while the reader is at its end (within 80 px): scrolled up to read
   * older lines, it stays put, except after one's own message.
   */
  const stick = useRef(true);
  const followEnd = () => {
    const el = scroller.current;
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };
  const lines = detail.activity.length + waiting.length;
  useLayoutEffect(() => {
    const el = scroller.current;
    if (partial || !el || (!wide && tab !== 'activity')) return;
    if (!stick.current && !sent.current) return;
    sent.current = false;
    stick.current = true;
    const toEnd = () => (el.scrollTop = el.scrollHeight);
    toEnd();
    // Once more after the frame: faces and wrapped lines settle the height late.
    const f = requestAnimationFrame(() => requestAnimationFrame(toEnd));
    return () => cancelAnimationFrame(f);
  }, [partial, wide, tab, lines]);
  // Whatever settles later (a line wrapping once its font arrives, a description, a
  // picture, the box getting shorter) keeps the end in view while the reader is there, instead of leaving the
  // newest line half hidden (seen on staging 02/10/2026: 16 px short, one opening in two).
  useEffect(() => {
    const el = scroller.current;
    if (partial || !el || (!wide && tab !== 'activity') || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (stick.current) el.scrollTop = el.scrollHeight;
    });
    // The box itself too: the comment field growing under it makes it shorter.
    ro.observe(el);
    for (const child of Array.from(el.children)) ro.observe(child);
    return () => ro.disconnect();
  }, [partial, wide, tab, lines]);
  const due = dueState(t, vnToday());

  const run = async (to: TaskStatus) => {
    setMoving(to);
    await moveTo(t, to);
    setMoving(null);
  };

  // Gone from the board at once (Plan AJ 2.2); a refusal brings the card back and says why.
  const remove = async () => {
    if (!(await confirm(`Xoá "${t.title}" cùng bình luận và lịch sử của nó?`, { title: 'Xoá việc', danger: true, confirmText: 'Xoá' }))) return;
    onClose();
    del.mutate(t.id);
  };

  /**
   * Shows the comment at once and sends it (Plan AJ 2.1). Confirmed, it becomes
   * the timeline's own line; refused, it stays with Gửi lại, so nothing typed is lost.
   */
  const post = async (body: string) => {
    const key = nextKey.current++;
    const after = detail.activity.reduce((m, a) => Math.max(m, a.id), 0);
    sent.current = true;
    setPending((ps) => [...ps, { key, body, failed: false, after }]);
    try {
      await comment.mutateAsync({ id: t.id, body });
    } catch (e) {
      setPending((ps) => ps.map((p) => (p.key === key ? { ...p, failed: true } : p)));
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };
  const send = () => {
    const body = text.trim();
    if (!body) return;
    setText('');
    setTab('activity');
    void post(body);
  };
  const retry = (c: PendingComment) => {
    setPending((ps) => ps.filter((p) => p.key !== c.key));
    void post(c.body);
  };

  /** Enter sends; Ctrl+Enter or Cmd+Enter (and Shift+Enter) start a new line. Never mid-word while an IME (Telex, VNI) is composing. */
  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.shiftKey) return;
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      const el = e.currentTarget;
      el.setRangeText('\n', el.selectionStart, el.selectionEnd, 'end');
      setText(el.value);
      return;
    }
    send();
  };

  const header = (
    <div className="flex items-start gap-2 border-b border-slate-100 py-4 pl-5 pr-3 dark:border-navy-700 lg:pl-6">
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 flex-wrap items-center gap-2">
          {projectName && <span className="truncate text-xs font-semibold text-slate-500 dark:text-slate-400">{projectName}</span>}
          {!actor.canComment && (
            <span data-testid="read-only" className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600 dark:bg-navy-700 dark:text-slate-300">
              {actor.archived ? <><Archive size={12} /> Đã lưu trữ</> : <><Eye size={12} /> Chỉ xem</>}
            </span>
          )}
        </p>
        <TitleField {...inline} />
      </div>
      {mayEdit && (
        <MoreMenu items={[{ label: 'Xoá việc', icon: Trash2, onClick: () => void remove(), danger: true }]} />
      )}
      <button onClick={onClose} aria-label="Đóng" className="rounded-lg p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-700">
        <X size={18} />
      </button>
    </div>
  );

  // The main move first: the next step reads before the others. On a phone they
  // stay in reach at the bottom of the details (Plan AT 4).
  const moves = actions.length > 0 && (
    <div data-testid="task-actions" className={wide ? 'mt-3 grid gap-2' : 'sticky -bottom-5 z-10 -mx-5 -mb-5 grid grid-cols-2 gap-2 border-t border-slate-100 bg-white/95 px-5 py-3 backdrop-blur dark:border-navy-700 dark:bg-navy-800/95'}>
      {actions.map((a) => (
        <button
          key={a.to}
          onClick={() => void run(a.to)}
          disabled={busy}
          className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 disabled:opacity-60 ${
            a.primary ? 'bg-brand-700 text-white hover:bg-brand-800' : 'bg-slate-200/70 text-slate-700 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-200 dark:hover:bg-navy-600'
          }`}
        >
          {moving === a.to ? <Loader2 size={16} className="animate-spin" /> : <a.icon size={16} />} {a.label}
        </button>
      ))}
    </div>
  );

  /** Where the task stands and what this member may do next, then who and when (Plan AT 1). */
  const side = (
    <div className="space-y-5">
      <section>
        <h3 className={SECTION}>Trạng thái</h3>
        <span data-testid="task-status" className={`inline-block rounded-lg px-3 py-1 text-sm font-bold ${STATUS_PILL[t.status]}`}>
          {TASK_STATUS_LABEL[t.status]}
        </span>
        {wide && moves}
      </section>
      <section>
        <h3 className={SECTION}>Chi tiết</h3>
        <dl className="divide-y divide-slate-100 dark:divide-navy-700/60">
          <Field label="Người được giao">
            <AssigneesField {...inline} project={project}>
              <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                {t.assignees.length > 0 ? <Avatars people={t.assignees} /> : <span className="text-slate-500 dark:text-slate-400" data-testid="task-unassigned">Chưa giao</span>}
                {/* Inside the field's own edit button a name cannot be a link; read-only, each opens the profile (Plan CX). */}
                {editable ? (
                  <span className="break-words">{t.assignees.map((a) => a.fullName).join(', ')}</span>
                ) : (
                  <span className="break-words">
                    {t.assignees.map((a, i) => (
                      <span key={a.memberId}>{i > 0 && ', '}<MemberLink memberId={a.memberId}>{a.fullName}</MemberLink></span>
                    ))}
                  </span>
                )}
              </span>
            </AssigneesField>
            {mayClaim && (
              <button
                type="button"
                disabled={claim.isPending}
                onClick={() => claim.mutate(t.id, { onSuccess: () => toast.success('Đã nhận việc'), onError: (e) => { if (!handleAuthError(e)) toast.error(friendlyError(e)); } })}
                className={`${ui.button.secondarySm} mt-2`}
                data-testid="task-claim"
              >
                {claim.isPending ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <UserPlus size={15} aria-hidden />} Nhận việc
              </button>
            )}
          </Field>
          <Field label="Hạn chót">
            <DueField {...inline}>
              <CalendarClock size={15} className={`shrink-0 ${due === 'overdue' ? 'text-rose-600' : due === 'today' ? 'text-amber-500' : 'text-slate-500 dark:text-slate-400'}`} />
              <span
                data-testid="task-due"
                className={`tabular-nums ${due === 'overdue' ? 'text-rose-600 dark:text-rose-400' : due === 'today' ? 'text-amber-700 dark:text-amber-400' : ''}`}
              >
                {t.dueDate ? `${t.dueDate.split('-').reverse().join('/')}${t.dueTime ? ` ${t.dueTime}` : ''}${due === 'overdue' ? ' (quá hạn)' : due === 'today' ? ' (hôm nay)' : ''}` : 'Không có'}
              </span>
            </DueField>
          </Field>
          <Field label="Ưu tiên">
            <PriorityField {...inline}>
              <Flag size={15} className={`shrink-0 ${PRIORITY_TONE[t.priority].flag}`} />
              <span className={PRIORITY_TONE[t.priority].text}>{TASK_PRIORITY_LABEL[t.priority]}</span>
            </PriorityField>
          </Field>
          <Field label="Người giao">
            <MemberLink memberId={t.createdBy.memberId} className="min-w-0 truncate">{t.createdBy.fullName}</MemberLink>
          </Field>
          {!partial && (
            <Field label="Tạo lúc">
              <span className="font-medium tabular-nums text-slate-500 dark:text-slate-400" title={vnClock(t.createdAt)}>{activityTime(t.createdAt)}</span>
            </Field>
          )}
        </dl>
      </section>
    </div>
  );

  const about = (
    <>
      {partial && (
        <p data-testid="task-loading" className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          <Loader2 size={15} className="animate-spin" /> Đang tải mô tả và hoạt động…
        </p>
      )}
      {!partial && (
        <section>
          <h3 className={SECTION}>Mô tả {saving === 'description' && <Loader2 size={13} className="ml-1 inline animate-spin text-brand-700 dark:text-brand-300" />}</h3>
          <DescriptionField {...inline} />
        </section>
      )}
      {!partial && <LinksField {...inline} />}
    </>
  );

  const activity = (
    <section>
      <h3 className={SECTION}>Hoạt động</h3>
      <ul className="space-y-3">
        {groupActivity(detail.activity).map(({ a, continued }) => (
          <ActivityLine key={a.id} a={a} continued={continued} own={{ taskId: t.id, me: me ?? '', archived: Boolean(project?.archivedAt) }} />
        ))}
        {waiting.map((c, i) => {
          // Joined to the line above when that is mine too: a comment, confirmed or on its way.
          const last = detail.activity[detail.activity.length - 1];
          const continued = i > 0 || (last?.kind === 'comment' && last.by.memberId === me);
          return <PendingLine key={c.key} c={c} continued={continued} onRetry={() => retry(c)} onDrop={() => setPending((ps) => ps.filter((p) => p.key !== c.key))} />;
        })}
      </ul>
    </section>
  );

  const composer = actor.canComment && (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
      className="flex items-end gap-2 border-t border-slate-100 p-3 sm:p-4 dark:border-navy-700"
    >
      <label className="min-w-0 flex-1">
        <span className="sr-only">Bình luận</span>
        <textarea
          ref={box}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKey}
          rows={1}
          maxLength={2000}
          enterKeyHint="send"
          placeholder="Viết bình luận, Enter để gửi"
          className={`${ui.field} min-h-[44px] resize-none overflow-y-auto`}
        />
      </label>
      <button
        type="submit"
        disabled={!text.trim()}
        aria-label="Gửi bình luận"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-700 text-white hover:bg-brand-800 disabled:opacity-40"
      >
        <Send size={18} />
      </button>
    </form>
  );

  return (
    <>
      {header}
      {wide ? (
        // Like Jira or OpenProject (Plan AT 1): the task and its conversation on the
        // left, the comment box right under it; where it stands and who on the right.
        <div className="flex min-h-0 flex-1">
          <div className="flex min-w-0 flex-1 flex-col">
            <div ref={scroller} onScroll={followEnd} className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
              {about}
              {activity}
            </div>
            {composer}
          </div>
          <aside className="w-80 shrink-0 overflow-y-auto rounded-br-3xl border-l border-slate-100 bg-slate-50/70 p-5 dark:border-navy-700 dark:bg-navy-900/40 xl:w-[22rem]">
            {side}
          </aside>
        </div>
      ) : (
        // A phone: the details or the conversation, one at a time (Plan AT 4).
        <>
          <div role="tablist" aria-label="Phần của việc" className="flex shrink-0 gap-1 border-b border-slate-100 px-3 dark:border-navy-700">
            {(['details', 'activity'] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => {
                  // Opening the conversation shows its end.
                  if (k === 'activity') stick.current = true;
                  setTab(k);
                }}
                className={`-mb-px min-h-11 border-b-2 px-3 text-sm font-bold transition-colors ${
                  tab === k ? 'border-brand-600 text-brand-700 dark:border-brand-400 dark:text-brand-300' : 'border-transparent text-slate-500 dark:text-slate-400'
                }`}
              >
                {k === 'details' ? 'Chi tiết' : `Hoạt động${comments ? ` (${comments})` : ''}`}
              </button>
            ))}
          </div>
          <div ref={scroller} onScroll={tab === 'activity' ? followEnd : undefined} role="tabpanel" className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
            {tab === 'details' ? (
              <>
                {side}
                {about}
                {moves}
              </>
            ) : (
              activity
            )}
          </div>
          {composer}
        </>
      )}
    </>
  );
}
