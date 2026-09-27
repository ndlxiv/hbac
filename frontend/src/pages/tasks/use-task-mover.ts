import { friendlyError, TASK_STATUS_LABEL, taskMoveProblem, type TaskActor, type TaskCard, type TaskStatus } from '@hbac/contract';
import { useConfirm } from '../../contexts/confirm';
import { useAuth } from '../../contexts/auth';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useMoveTask } from '../../services/queries';

type Movable = Pick<TaskCard, 'id' | 'title' | 'status' | 'assignees' | 'createdBy'>;

/** How the signed-in member relates to a task: the same test the server makes. */
export function useTaskActor(): (t: Pick<TaskCard, 'assignees' | 'createdBy'>) => TaskActor {
  const { member, can } = useAuth();
  const me = member?.memberId ?? '';
  return (t) => ({
    isAssignee: t.assignees.some((a) => a.memberId === me),
    isReviewer: t.createdBy.memberId === me || can('tasks.manage'),
  });
}

/**
 * Moving a task, from a drag or a button: the same rule the server applies
 * (checked first so a refused drop explains itself), a note asked for when
 * submitting (optional) or sending back (required), then the move.
 */
export function useTaskMover() {
  const move = useMoveTask();
  const actorOf = useTaskActor();
  const confirm = useConfirm();
  const toast = useToast();
  const handleAuthError = useAuthGuard();

  const canMove = (t: Movable, to: TaskStatus) => taskMoveProblem(t.status, to, actorOf(t), 'note') === null;

  const moveTo = async (t: Movable, to: TaskStatus): Promise<boolean> => {
    const problem = taskMoveProblem(t.status, to, actorOf(t), 'note');
    if (problem) {
      if (t.status !== to) toast.error(problem);
      return false;
    }
    let note: string | undefined;
    if (to === 'review') {
      const r = await confirm(`Nộp "${t.title}" cho ${t.createdBy.fullName} duyệt?`, {
        title: 'Nộp task',
        confirmText: 'Nộp',
        withInput: true,
        inputLabel: 'Ghi chú (không bắt buộc)',
        inputPlaceholder: 'Đã xong phần…',
      });
      if (r === null) return false;
      note = String(r);
    } else if (t.status === 'review' && to !== 'done') {
      const r = await confirm(`Trả "${t.title}" về cột ${TASK_STATUS_LABEL[to]}?`, {
        title: 'Yêu cầu sửa',
        confirmText: 'Trả lại',
        withInput: true,
        inputLabel: 'Cần sửa gì',
        inputRequired: true,
      });
      if (r === null) return false;
      note = String(r);
    }
    try {
      await move.mutateAsync({ id: t.id, move: { from: t.status, to, note } });
      toast.success(
        to === 'review' ? 'Đã nộp, chờ duyệt' : to === 'done' ? 'Đã duyệt task' : t.status === 'review' ? 'Đã trả lại task' : `Đã chuyển sang ${TASK_STATUS_LABEL[to]}`,
      );
      return true;
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
      return false;
    }
  };

  return { moveTo, canMove, busy: move.isPending };
}
