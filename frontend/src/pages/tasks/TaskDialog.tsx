import {
  canEditTask, friendlyError, TASK_PRIORITY_LABEL, TASK_STATUS_LABEL, type TaskActivity, type TaskStatus,
} from '@hbac/contract';
import {
  Archive, ArrowRight, CalendarClock, Check, Eye, Flag, Loader2, Pencil, PencilLine, Play, Plus, RotateCcw, Send, Trash2, Undo2, X, type LucideIcon,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { vnClock } from '../../lib/format';
import { useCommentTask, useDeleteTask, useTask, useTasks } from '../../services/queries';
import { Avatar } from '../../components/ui/Avatar';
import { useAvatarOf } from '../../services/queries';
import type { HeldDetail } from '../../lib/task-changes';
import { dueState, vnToday } from './task-board';
import { Avatars, STATUS_PILL, TaskLinkRow } from './TaskBits';
import { TaskEditor } from './TaskEditor';
import { useTaskAccess, useTaskMover } from './use-task-mover';
import * as ui from '../../components/ui/styles';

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
  const slate = 'bg-slate-100 text-slate-500 dark:bg-navy-700 dark:text-slate-300';
  if (a.kind === 'created') return { icon: Plus, tint: slate, what: 'tạo task' };
  if (a.kind === 'edit') return { icon: PencilLine, tint: slate, what: a.body.charAt(0).toLowerCase() + a.body.slice(1) };
  if (a.toStatus === 'review') return { icon: Send, tint: 'bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300', what: 'nộp task' };
  if (a.toStatus === 'done') return { icon: Check, tint: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300', what: 'duyệt task' };
  if (a.fromStatus === 'review') return { icon: Undo2, tint: 'bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300', what: 'yêu cầu sửa' };
  if (a.fromStatus === 'done') return { icon: RotateCcw, tint: slate, what: 'mở lại task' };
  return {
    icon: ArrowRight,
    tint: 'bg-brand-100 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300',
    what: `chuyển sang ${TASK_STATUS_LABEL[a.toStatus ?? 'todo']}`,
  };
}

/**
 * One line of the timeline. Every line has the same shape: a 28px mark (an
 * avatar for a comment, an icon for an event), a header line, and an optional
 * body box, so names, text and boxes line up down the whole list.
 */
function ActivityLine({ a }: { a: TaskActivity }) {
  const avatarOf = useAvatarOf();
  const comment = a.kind === 'comment';
  const look = comment ? null : eventLook(a);
  const body = comment || (a.kind === 'status' && a.body) ? a.body : '';
  return (
    <li data-testid={comment ? 'task-comment' : 'task-event'} className="flex gap-3">
      {look ? (
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${look.tint}`}>
          <look.icon size={14} />
        </span>
      ) : (
        <Avatar name={a.by.fullName} url={avatarOf(a.by.memberId)} tint="bg-brand-600 text-white" />
      )}
      <div className="min-w-0 flex-1">
        <p className="flex min-h-7 flex-wrap items-center gap-x-1.5 text-sm text-slate-500 dark:text-slate-400">
          <span className="font-semibold text-slate-700 dark:text-slate-200">{a.by.fullName}</span>
          {look && <span>{look.what}</span>}
          <span className="text-xs tabular-nums text-slate-400">{vnClock(a.at)}</span>
        </p>
        {body && (
          <p
            className={`mt-1 whitespace-pre-wrap break-words rounded-xl px-3 py-2 text-sm text-slate-700 dark:text-slate-200 ${
              comment ? 'bg-slate-50 dark:bg-navy-900/60' : 'bg-amber-50 dark:bg-amber-500/10'
            }`}
          >
            {body}
          </p>
        )}
      </div>
    </li>
  );
}

/** A comment of mine on its way (Plan AJ 2.1): shown at once, confirmed by the server, or kept with a way to retry. */
type Pending = { key: number; body: string; failed: boolean };

function PendingLine({ c, onRetry, onDrop }: { c: Pending; onRetry: () => void; onDrop: () => void }) {
  const { member } = useAuth();
  const avatarOf = useAvatarOf();
  return (
    <li data-testid="task-comment-pending" data-failed={c.failed} className="flex gap-3">
      <Avatar name={member?.fullName ?? ''} url={avatarOf(member?.memberId ?? '')} tint="bg-brand-600 text-white" />
      <div className="min-w-0 flex-1">
        <p className="flex min-h-7 flex-wrap items-center gap-x-1.5 text-sm text-slate-500 dark:text-slate-400">
          <span className="font-semibold text-slate-700 dark:text-slate-200">{member?.fullName}</span>
          {c.failed ? (
            <>
              <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">Chưa gửi được</span>
              <button type="button" onClick={onRetry} className="-my-2 py-2 text-xs font-bold text-brand-600 hover:underline dark:text-brand-300">
                Gửi lại
              </button>
              <button type="button" onClick={onDrop} className="-my-2 py-2 text-xs font-semibold text-slate-400 hover:underline">
                Bỏ
              </button>
            </>
          ) : (
            <span className="text-xs text-slate-400">Đang gửi…</span>
          )}
        </p>
        <p
          className={`mt-1 whitespace-pre-wrap break-words rounded-xl px-3 py-2 text-sm text-slate-700 dark:text-slate-200 ${
            c.failed ? 'bg-rose-50 dark:bg-rose-500/10' : 'bg-slate-50 opacity-70 dark:bg-navy-900/60'
          }`}
        >
          {c.body}
        </p>
      </div>
    </li>
  );
}

/** A labelled value in the details panel: every field the same label, size and height. */
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold text-slate-400">{label}</dt>
      <dd className="mt-1 flex min-h-5 items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">{children}</dd>
    </div>
  );
}

const SECTION = 'mb-2 text-xs font-bold uppercase tracking-wide text-slate-400';

/** One task: details, links, the moves this member may make, and the timeline with a comment box. */
export function TaskDialog({ id, onClose }: { id: number; onClose: () => void }) {
  const { data, isPending, isError } = useTask(id);
  const { data: board } = useTasks();
  const project = board?.projects?.find((p) => p.id === data?.task.projectId) ?? null;
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !editing && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, editing]);

  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center sm:items-center sm:p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={data?.task.title ?? 'Task'}
        data-testid="task-dialog"
        // From lg a steady workspace: as tall as the screen allows and wider with it,
        // from 1024 px (lg) to 1248 px on a 1920 screen (Plan AQ 1b; 01/10/2026 a little
        // narrower than first built, which reached 1440 px).
        className="modal-in relative flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:bg-navy-800 lg:h-[min(92dvh,62rem)] lg:max-w-5xl xl:max-w-[68rem] 2xl:max-w-6xl min-[1800px]:max-w-[78rem]"
      >
        {isPending && <Loader2 size={22} className="mx-auto my-16 animate-spin text-brand-500" />}
        {(isError || data?.deleted) && (
          <div className="p-8 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">{data?.deleted ? 'Task đã bị xoá.' : 'Không tìm thấy task. Có thể task đã bị xoá.'}</p>
            <button onClick={onClose} className="mt-4 rounded-xl bg-slate-100 px-4 py-2 text-sm font-bold text-slate-600 dark:bg-navy-700 dark:text-slate-200">
              Đóng
            </button>
          </div>
        )}
        {data && !data.deleted && <Body detail={data} projectName={project?.name ?? ''} onClose={onClose} onEdit={() => setEditing(true)} />}
      </div>
      {editing && data && project && <TaskEditor project={project} task={data.task} onClose={() => setEditing(false)} />}
    </div>
  );
}

function Body({ detail, projectName, onClose, onEdit }: { detail: HeldDetail; projectName: string; onClose: () => void; onEdit: () => void }) {
  const t = detail.task;
  // Only the card is known yet: the rest is on its way (Plan AJ 2.4).
  const partial = Boolean(detail.partial);
  // Outside the task's project: everything reads, nothing is offered.
  const actor = useTaskAccess()(t);
  const { member } = useAuth();
  // Its reviewers, or its creator until it is submitted (Plan AS): the server's own rule.
  const mayEdit = canEditTask(actor, t.createdBy.memberId === member?.memberId, t.status);
  const { moveTo, canMove, busy } = useTaskMover();
  const comment = useCommentTask();
  const confirm = useConfirm();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const del = useDeleteTask({
    done: () => toast.success('Đã xoá task'),
    failed: (e) => {
      if (!handleAuthError(e)) toast.error(`Chưa xoá được: ${friendlyError(e)}`);
    },
  });
  const [text, setText] = useState('');
  const [pending, setPending] = useState<Pending[]>([]);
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

  // After sending, show the new comment: the timeline scrolls to its end.
  useEffect(() => {
    if (!sent.current) return;
    sent.current = false;
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' });
  }, [detail.activity.length, pending.length]);
  const [moving, setMoving] = useState<TaskStatus | null>(null);
  const actions = ACTIONS[t.status].filter((a) => canMove(t, a.to));
  const due = dueState(t, vnToday());

  const run = async (to: TaskStatus) => {
    setMoving(to);
    await moveTo(t, to);
    setMoving(null);
  };

  // Gone from the board at once (Plan AJ 2.2); a refusal brings the card back and says why.
  const remove = async () => {
    if (!(await confirm(`Xoá "${t.title}" cùng bình luận và lịch sử của nó?`, { title: 'Xoá task', danger: true, confirmText: 'Xoá' }))) return;
    onClose();
    del.mutate(t.id);
  };

  /**
   * Shows the comment at once and sends it (Plan AJ 2.1). Confirmed, it becomes
   * the timeline's own line; refused, it stays with Gửi lại, so nothing typed is lost.
   */
  const post = async (body: string) => {
    const key = nextKey.current++;
    sent.current = true;
    setPending((ps) => [...ps, { key, body, failed: false }]);
    try {
      await comment.mutateAsync({ id: t.id, body });
      setPending((ps) => ps.filter((p) => p.key !== key));
    } catch (e) {
      setPending((ps) => ps.map((p) => (p.key === key ? { ...p, failed: true } : p)));
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };
  const send = () => {
    const body = text.trim();
    if (!body) return;
    setText('');
    void post(body);
  };
  const retry = (c: Pending) => {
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

  return (
    <>
      <div className="flex items-start gap-3 border-b border-slate-100 p-5 pb-4 dark:border-navy-700">
        <div className="min-w-0 flex-1">
          <p className="flex min-w-0 flex-wrap items-center gap-2">
            <span data-testid="task-status" className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_PILL[t.status]}`}>
              {TASK_STATUS_LABEL[t.status]}
            </span>
            {projectName && <span className="truncate text-xs font-semibold text-slate-400">{projectName}</span>}
            {!actor.canComment && (
              <span data-testid="read-only" className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-500 dark:bg-navy-700 dark:text-slate-300">
                {actor.archived ? <><Archive size={12} /> Đã lưu trữ</> : <><Eye size={12} /> Chỉ xem</>}
              </span>
            )}
          </p>
          <h3 className="mt-1.5 break-words text-lg font-bold leading-snug text-slate-800 dark:text-slate-100">{t.title}</h3>
        </div>
        {mayEdit && (
          <>
            <button onClick={onEdit} disabled={partial} aria-label="Sửa task" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-navy-700">
              <Pencil size={17} />
            </button>
            <button onClick={() => void remove()} aria-label="Xoá task" className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10">
              <Trash2 size={17} />
            </button>
          </>
        )}
        <button onClick={onClose} aria-label="Đóng" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-700">
          <X size={18} />
        </button>
      </div>

      {/* One column on a phone; from lg two (Plan AQ): what the task is on the left,
          who, when, its moves and its timeline on the right. */}
      <div
        ref={scroller}
        className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem] lg:grid-rows-[auto_1fr] lg:gap-x-6 lg:gap-y-5 lg:space-y-0"
      >
        <div className="space-y-4 lg:col-start-2 lg:row-start-1">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl bg-slate-50 p-4 dark:bg-navy-900/50">
            <Field label="Người được giao">
              {/* Names go under the faces when the column is too narrow for both (phones). */}
              <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                {t.assignees.length > 0 && <Avatars people={t.assignees} />}
                <span className="break-words">{t.assignees.map((a) => a.fullName).join(', ')}</span>
              </span>
            </Field>
            <Field label="Người giao">
              <span className="min-w-0 truncate">{t.createdBy.fullName}</span>
            </Field>
            <Field label="Hạn chót">
              <CalendarClock size={15} className={`shrink-0 ${due === 'overdue' ? 'text-rose-500' : due === 'today' ? 'text-amber-500' : 'text-slate-400'}`} />
              <span
                data-testid="task-due"
                className={`tabular-nums ${due === 'overdue' ? 'text-rose-600 dark:text-rose-400' : due === 'today' ? 'text-amber-600 dark:text-amber-400' : ''}`}
              >
                {t.dueDate ? `${t.dueDate.split('-').reverse().join('/')}${due === 'overdue' ? ' · quá hạn' : due === 'today' ? ' · hôm nay' : ''}` : 'Không có'}
              </span>
            </Field>
            <Field label="Ưu tiên">
              <Flag size={15} className={`shrink-0 ${t.priority === 'high' ? 'fill-rose-500 text-rose-500' : 'text-slate-400'}`} />
              <span className={t.priority === 'high' ? 'text-rose-600 dark:text-rose-400' : ''}>{TASK_PRIORITY_LABEL[t.priority]}</span>
            </Field>
          </dl>
          {actions.length > 0 && (
            // On the right, the main action last (rightmost), as buttons at the end of
            // a dialog usually are; the order on screen is the order of Tab.
            <div data-testid="task-actions" className="flex flex-wrap justify-end gap-2">
              {[...actions].sort((a, b) => Number(Boolean(a.primary)) - Number(Boolean(b.primary))).map((a) => (
                <button
                  key={a.to}
                  onClick={() => void run(a.to)}
                  disabled={busy}
                  className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-60 sm:flex-none ${ a.primary ? 'bg-brand-600 text-white hover:bg-brand-700' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-200 dark:hover:bg-navy-600' }`}
                >
                  {moving === a.to ? <Loader2 size={16} className="animate-spin" /> : <a.icon size={16} />} {a.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-5 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          {partial && (
            <p data-testid="task-loading" className="flex items-center gap-2 text-sm text-slate-400">
              <Loader2 size={15} className="animate-spin" /> Đang tải mô tả và hoạt động…
            </p>
          )}

          {t.description && (
            <section>
              <h4 className={SECTION}>Mô tả</h4>
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700 dark:text-slate-200">{t.description}</p>
            </section>
          )}

          {t.links.length > 0 && (
            <section>
              <h4 className={SECTION}>Link</h4>
              <div className="grid gap-2 sm:grid-cols-2">
                {t.links.map((l, i) => (
                  <TaskLinkRow key={i} link={l} />
                ))}
              </div>
            </section>
          )}
          {/* A wide dialog with nothing on its left reads as broken: say so instead. */}
          {!partial && !t.description && t.links.length === 0 && (
            <p className="hidden text-sm text-slate-500 dark:text-slate-400 lg:block">Chưa có mô tả.</p>
          )}
        </div>


        <section className="lg:col-start-2 lg:row-start-2">
          <h4 className={SECTION}>Hoạt động</h4>
          <ul className="space-y-3">
            {detail.activity.map((a) => (
              <ActivityLine key={a.id} a={a} />
            ))}
            {pending.map((c) => (
              <PendingLine key={c.key} c={c} onRetry={() => retry(c)} onDrop={() => setPending((ps) => ps.filter((p) => p.key !== c.key))} />
            ))}
          </ul>
        </section>
      </div>

      {actor.canComment && (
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
              placeholder="Viết bình luận"
              className={`${ui.field} min-h-[44px] resize-none overflow-y-auto`}
            />
          </label>
          <button
            type="submit"
            disabled={!text.trim()}
            aria-label="Gửi bình luận"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-40"
          >
            <Send size={18} />
          </button>
        </form>
      )}
    </>
  );
}
