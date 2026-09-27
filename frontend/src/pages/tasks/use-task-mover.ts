import {
  friendlyError, TASK_STATUS_LABEL, taskAccess, taskMoveProblem, type TaskAccess, type TaskCard, type TaskStatus,
} from '@hbac/contract';
import { useCallback, useMemo } from 'react';
import { useConfirm } from '../../contexts/confirm';
import { useAuth } from '../../contexts/auth';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useMoveTask, useTasks } from '../../services/queries';

type Movable = Pick<TaskCard, 'id' | 'title' | 'status' | 'assignees' | 'createdBy' | 'projectId'>;

const READ_ONLY = 'Bạn không thuộc dự án này nên chỉ xem được.';
const ARCHIVED = 'Dự án đã lưu trữ nên chỉ xem được.';

/** What the signed-in member may do on a task, from their role in its project: the server's own rule. */
export function useTaskAccess(): (t: Pick<TaskCard, 'assignees' | 'projectId'>) => TaskAccess & { archived: boolean } {
  const { member, can } = useAuth();
  const { data } = useTasks();
  const me = member?.memberId ?? '';
  const manageAll = can('tasks.manage');
  const projects = useMemo(
    () => new Map((data?.projects ?? []).map((p) => [p.id, { role: p.members.find((m) => m.memberId === me)?.role ?? null, archived: Boolean(p.archivedAt) }])),
    [data, me],
  );
  return useCallback(
    (t) => {
      const archived = projects.get(t.projectId)?.archived ?? false;
      return { ...taskAccess(projects.get(t.projectId)?.role ?? null, manageAll, t.assignees.some((a) => a.memberId === me), archived), archived };
    },
    [projects, manageAll, me],
  );
}

/**
 * Moving a task, from a drag or a button: the same rule the server applies
 * (checked first so a refused drop explains itself), a note asked for when
 * submitting (optional) or sending back (required), then the move.
 */
export function useTaskMover() {
  const move = useMoveTask();
  const accessOf = useTaskAccess();
  const confirm = useConfirm();
  const toast = useToast();
  const handleAuthError = useAuthGuard();

  const problemOf = (t: Movable, to: TaskStatus) => {
    const access = accessOf(t);
    if (access.archived) return ARCHIVED;
    return access.canComment ? taskMoveProblem(t.status, to, access, 'note') : READ_ONLY;
  };
  const canMove = (t: Movable, to: TaskStatus) => problemOf(t, to) === null;

  const moveTo = async (t: Movable, to: TaskStatus): Promise<boolean> => {
    const problem = problemOf(t, to);
    if (problem) {
      if (t.status !== to) toast.error(problem);
      return false;
    }
    let note: string | undefined;
    if (to === 'review') {
      const r = await confirm(`Nộp "${t.title}" để quản lý dự án duyệt?`, {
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
