import {
  friendlyError, TASK_PRIORITY_LABEL, TASK_STATUS_LABEL, type TaskActivity, type TaskDetail, type TaskStatus,
} from '@hbac/contract';
import { Check, Loader2, Pencil, Play, RotateCcw, Send, Trash2, Undo2, X, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { vnClock } from '../../lib/format';
import { useCommentTask, useDeleteTask, useTask } from '../../services/queries';
import { dueState, initial, vnToday } from './task-board';
import { DueBadge, STATUS_PILL, TaskLinkRow } from './TaskBits';
import { TaskEditor } from './TaskEditor';
import { useTaskActor, useTaskMover } from './use-task-mover';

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

function ActivityLine({ a }: { a: TaskActivity }) {
  const when = <span className="text-xs tabular-nums text-slate-400">{vnClock(a.at)}</span>;
  if (a.kind === 'comment') {
    return (
      <li data-testid="task-comment" className="flex gap-2.5">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700 dark:bg-brand-500/20 dark:text-brand-200">
          {initial(a.by.fullName)}
        </span>
        <div className="min-w-0 flex-1 rounded-2xl rounded-tl-sm bg-slate-50 px-3 py-2 dark:bg-navy-900/60">
          <p className="flex flex-wrap items-baseline gap-x-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
            {a.by.fullName} {when}
          </p>
          <p className="whitespace-pre-wrap break-words text-sm text-slate-600 dark:text-slate-300">{a.body}</p>
        </div>
      </li>
    );
  }
  const what =
    a.kind === 'created'
      ? 'tạo task'
      : a.kind === 'edit'
        ? a.body
        : a.toStatus === 'review'
          ? 'nộp task'
          : a.toStatus === 'done'
            ? 'duyệt task'
            : a.fromStatus === 'review'
              ? 'yêu cầu sửa'
              : `chuyển ${TASK_STATUS_LABEL[a.fromStatus ?? 'todo']} → ${TASK_STATUS_LABEL[a.toStatus ?? 'todo']}`;
  return (
    <li data-testid="task-event" className="text-xs text-slate-500 dark:text-slate-400">
      <span className="font-semibold text-slate-600 dark:text-slate-300">{a.by.fullName}</span> {what} · {when}
      {a.kind === 'status' && a.body && (
        <span className="mt-1 block whitespace-pre-wrap break-words rounded-lg border-l-2 border-amber-400 bg-amber-50 px-2.5 py-1.5 text-sm text-slate-700 dark:bg-amber-500/10 dark:text-slate-200">
          {a.body}
        </span>
      )}
    </li>
  );
}

/** One task: details, links, the moves this member may make, and the timeline with a comment box. */
export function TaskDialog({ id, onClose }: { id: number; onClose: () => void }) {
  const { data, isPending, isError } = useTask(id);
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
        className="modal-in relative flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:bg-navy-800"
      >
        {isPending && <Loader2 size={22} className="mx-auto my-16 animate-spin text-brand-500" />}
        {isError && (
          <div className="p-8 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">Không tìm thấy task. Có thể task đã bị xoá.</p>
            <button onClick={onClose} className="mt-4 rounded-xl bg-slate-100 px-4 py-2 text-sm font-bold text-slate-600 dark:bg-navy-700 dark:text-slate-200">
              Đóng
            </button>
          </div>
        )}
        {data && <Body detail={data} onClose={onClose} onEdit={() => setEditing(true)} />}
      </div>
      {editing && data && <TaskEditor task={data.task} onClose={() => setEditing(false)} />}
    </div>
  );
}

function Body({ detail, onClose, onEdit }: { detail: TaskDetail; onClose: () => void; onEdit: () => void }) {
  const t = detail.task;
  const actor = useTaskActor()(t);
  const { moveTo, canMove, busy } = useTaskMover();
  const del = useDeleteTask();
  const comment = useCommentTask();
  const confirm = useConfirm();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const [text, setText] = useState('');
  const [moving, setMoving] = useState<TaskStatus | null>(null);
  const actions = ACTIONS[t.status].filter((a) => canMove(t, a.to));

  const run = async (to: TaskStatus) => {
    setMoving(to);
    await moveTo(t, to);
    setMoving(null);
  };

  const remove = async () => {
    if (!(await confirm(`Xoá "${t.title}" cùng bình luận và lịch sử của nó?`, { title: 'Xoá task', danger: true, confirmText: 'Xoá' }))) return;
    try {
      await del.mutateAsync(t.id);
      toast.success('Đã xoá task');
      onClose();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    try {
      await comment.mutateAsync({ id: t.id, body });
      setText('');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  const meta = 'text-xs font-semibold text-slate-400';

  return (
    <>
      <div className="flex items-start gap-3 border-b border-slate-100 p-5 pb-4 dark:border-navy-700">
        <div className="min-w-0 flex-1">
          <span data-testid="task-status" className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_PILL[t.status]}`}>
            {TASK_STATUS_LABEL[t.status]}
          </span>
          <h3 className="mt-1.5 break-words text-lg font-bold leading-snug text-slate-800 dark:text-slate-100">{t.title}</h3>
        </div>
        {actor.isReviewer && (
          <>
            <button onClick={onEdit} aria-label="Sửa task" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-navy-700">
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

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
          <div className="col-span-2">
            <dt className={meta}>Người được giao</dt>
            <dd className="mt-0.5 font-semibold text-slate-700 dark:text-slate-200">{t.assignees.map((a) => a.fullName).join(', ')}</dd>
          </div>
          <div>
            <dt className={meta}>Hạn chót</dt>
            <dd className="mt-1">{t.dueDate ? <DueBadge date={t.dueDate} state={dueState(t, vnToday())} /> : <span className="text-slate-400">Không</span>}</dd>
          </div>
          <div>
            <dt className={meta}>Ưu tiên</dt>
            <dd className={`mt-0.5 font-semibold ${t.priority === 'high' ? 'text-rose-600 dark:text-rose-400' : 'text-slate-700 dark:text-slate-200'}`}>
              {TASK_PRIORITY_LABEL[t.priority]}
            </dd>
          </div>
          <div className="col-span-2 sm:col-span-4">
            <dt className={meta}>Người giao</dt>
            <dd className="mt-0.5 text-slate-600 dark:text-slate-300">{t.createdBy.fullName}</dd>
          </div>
        </dl>

        {t.description && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700 dark:text-slate-200">{t.description}</p>}

        {t.links.length > 0 && (
          <div className="grid gap-2 sm:grid-cols-2">
            {t.links.map((l, i) => (
              <TaskLinkRow key={i} link={l} />
            ))}
          </div>
        )}

        {actions.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {actions.map((a) => (
              <button
                key={a.to}
                onClick={() => void run(a.to)}
                disabled={busy}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-60 sm:flex-none ${
                  a.primary
                    ? 'bg-brand-600 text-white hover:bg-brand-700'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-200 dark:hover:bg-navy-600'
                }`}
              >
                {moving === a.to ? <Loader2 size={16} className="animate-spin" /> : <a.icon size={16} />} {a.label}
              </button>
            ))}
          </div>
        )}

        <section>
          <h4 className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-400">Hoạt động</h4>
          <ul className="space-y-3">
            {detail.activity.map((a) => (
              <ActivityLine key={a.id} a={a} />
            ))}
          </ul>
        </section>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
        className="flex items-end gap-2 border-t border-slate-100 p-3 sm:p-4 dark:border-navy-700"
      >
        <label className="min-w-0 flex-1">
          <span className="sr-only">Bình luận</span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                void send();
              }
            }}
            rows={1}
            maxLength={2000}
            placeholder="Viết bình luận"
            className="max-h-32 min-h-[44px] w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-600 dark:bg-navy-900 dark:text-slate-100"
          />
        </label>
        <button
          type="submit"
          disabled={!text.trim() || comment.isPending}
          aria-label="Gửi bình luận"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-40"
        >
          {comment.isPending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
        </button>
      </form>
    </>
  );
}
