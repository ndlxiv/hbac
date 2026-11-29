import { COMMENT_EDIT_MINUTES, commentChangeProblem, friendlyError, type TaskActivity } from '@hbac/contract';
import { Loader2, Pencil, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MoreMenu, type MoreMenuItem } from '../../components/ui/MoreMenu';
import * as ui from '../../components/ui/styles';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useDeleteTaskComment, useEditTaskComment } from '../../services/queries';

/**
 * A comment's box (Plan DE B, 29/11/2026): its words, "đã sửa" once edited, and for its writer a ⋯ with Sửa (within
 * five minutes of sending, the menu dropping it when the time is up) and Xoá (any time, asked first). Edited where it
 * stands: Enter saves, Shift, Ctrl or Cmd with Enter starts a new line, Esc gives up without closing the dialog, and
 * Enter while a Vietnamese word is being composed never saves.
 */
export function CommentBox({ a, taskId, mine, archived }: { a: TaskActivity; taskId: number; mine: boolean; archived: boolean }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(a.body);
  const [now, setNow] = useState(() => Date.now());
  const edit = useEditTaskComment();
  const del = useDeleteTaskComment();
  const confirm = useConfirm();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const line = { kind: a.kind, mine, at: a.at };
  const canEdit = mine && commentChangeProblem('edit', line, archived, now) === null;
  const canDelete = mine && commentChangeProblem('delete', line, archived, now) === null;

  // While Sửa is offered, the clock moves so it goes when the five minutes are up.
  useEffect(() => {
    if (!canEdit) return;
    const left = Date.parse(a.at) + COMMENT_EDIT_MINUTES * 60_000 - Date.now();
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(0, left) + 500);
    return () => window.clearTimeout(timer);
  }, [canEdit, a.at]);

  const failed = (e: unknown) => {
    if (!handleAuthError(e)) toast.error(friendlyError(e));
  };
  const save = () => {
    const body = text.trim();
    if (!body || body === a.body) return setEditing(false);
    edit.mutate({ id: taskId, activityId: a.id, body }, { onSuccess: () => setEditing(false), onError: failed });
  };
  const remove = async () => {
    if (!(await confirm('Bình luận sẽ mất hẳn, không khôi phục được.', { title: 'Xoá bình luận này?', danger: true, confirmText: 'Xoá' }))) return;
    del.mutate({ id: taskId, activityId: a.id }, { onError: failed });
  };

  const box = 'whitespace-pre-wrap break-words rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700 dark:bg-navy-900/60 dark:text-slate-200';
  if (editing) {
    return (
      <div className="min-w-0 flex-1" data-testid="comment-editing">
        <textarea
          autoFocus
          value={text}
          rows={Math.min(6, Math.max(2, text.split('\n').length))}
          aria-label="Sửa bình luận"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              setText(a.body);
              setEditing(false);
            } else if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              save();
            }
          }}
          className={`${ui.field} resize-none`}
        />
        <div className="mt-1.5 flex justify-end gap-2">
          <button type="button" onClick={() => { setText(a.body); setEditing(false); }} className={ui.button.secondarySm}>Huỷ</button>
          <button type="button" onClick={save} disabled={edit.isPending || !text.trim()} className={ui.button.primarySm}>
            {edit.isPending && <Loader2 size={14} className="animate-spin" aria-hidden />} Lưu
          </button>
        </div>
      </div>
    );
  }
  const items: MoreMenuItem[] = [
    ...(canEdit ? [{ label: 'Sửa', icon: Pencil, hint: `Trong ${COMMENT_EDIT_MINUTES} phút sau khi gửi`, onClick: () => { setText(a.body); setEditing(true); } }] : []),
    ...(canDelete ? [{ label: 'Xoá', icon: Trash2, danger: true, disabled: del.isPending, onClick: () => void remove() }] : []),
  ];
  return (
    <div className="flex min-w-0 flex-1 items-start gap-1">
      <p className={`min-w-0 flex-1 ${box}`}>
        {a.body}
        {a.editedAt && <span className="ml-1.5 text-xs text-slate-500 dark:text-slate-400" data-testid="comment-edited">(đã sửa)</span>}
      </p>
      {items.length > 0 && <MoreMenu label="Thao tác với bình luận" items={items} />}
    </div>
  );
}
