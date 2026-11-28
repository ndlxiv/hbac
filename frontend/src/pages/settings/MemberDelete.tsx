import { friendlyError, type Member, type MemberDeletion } from '@hbac/contract';
import { AlertTriangle, Loader2, Trash2, X } from 'lucide-react';
import { useEffect, useId, useState, type FormEvent } from 'react';
import { getApi } from '../../api';
import { Modal } from '../../components/ui/Modal';
import * as ui from '../../components/ui/styles';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';

/**
 * Deleting a member for good (19/11/2026, administrators only). It first asks the server what keeps the member's
 * name: if anything does, it says what and offers what fits (rời CLB, which keeps the history). Otherwise it lists
 * what goes with them and asks for their email typed back, the focus on that field, Esc or Huỷ to step back.
 */
export function DeleteMemberDialog({ member, onClose, onDeleted, onLeave }: { member: Member; onClose: () => void; onDeleted: () => void; onLeave: () => void }) {
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const id = useId();
  const [check, setCheck] = useState<MemberDeletion | null>(null);
  const [failed, setFailed] = useState('');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    getApi().checkMemberDeletion(member.memberId).then(
      (c) => live && setCheck(c),
      (e) => live && !handleAuthError(e) && setFailed(friendlyError(e)),
    );
    return () => {
      live = false;
    };
  }, [member.memberId]); // eslint-disable-line react-hooks/exhaustive-deps -- read once per member opened

  const matches = check !== null && typed.trim().toLowerCase() === check.email.trim().toLowerCase();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!matches) return;
    setBusy(true);
    setFailed('');
    try {
      await getApi().deleteMember(member.memberId, typed.trim());
      toast.success(`Đã xoá hẳn ${member.fullName}`);
      onDeleted();
      onClose();
    } catch (err) {
      if (!handleAuthError(err)) setFailed(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} size="confirm" labelledBy={`${id}-title`} closedBy={busy ? 'none' : 'closerequest'} testId="member-delete">
      <form onSubmit={(e) => void submit(e)} className="space-y-4 p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 id={`${id}-title`} className="flex items-center gap-2 text-lg font-bold text-slate-800 dark:text-slate-100">
            <Trash2 size={18} aria-hidden className="text-rose-700 dark:text-rose-300" /> Xoá hẳn {member.fullName}
          </h2>
          <button type="button" onClick={onClose} aria-label="Đóng" className={`${ui.iconButton} -mr-2 -mt-1`}>
            <X size={18} aria-hidden />
          </button>
        </div>

        {!check && !failed && (
          <p className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300" role="status">
            <Loader2 size={16} className="animate-spin" aria-hidden /> Đang kiểm tra dữ liệu của thành viên…
          </p>
        )}

        {check && !check.canDelete && (
          <div className="space-y-3" data-testid="member-delete-blocked">
            <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
              <AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0" />
              <span>
                {check.refused ?? 'Không xoá hẳn được: hệ thống còn giữ các mục gắn tên người này.'}
              </span>
            </p>
            {check.blockers.length > 0 && (
              <>
                <ul className="list-disc space-y-0.5 pl-5 text-sm text-slate-700 dark:text-slate-200">
                  {check.blockers.map((b) => <li key={b.what}>{b.count} {b.what}</li>)}
                </ul>
                <p className="text-sm text-slate-600 dark:text-slate-300">Nếu người này đã rời CLB, chuyển thành cựu thành viên: lịch sử được giữ, họ không còn vai trò. Nếu cần chặn đăng nhập, khoá tài khoản.</p>
              </>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={onClose} data-autofocus className={ui.button.secondary}>Đóng</button>
              {check.blockers.length > 0 && member.status === 'active' && (
                <button type="button" onClick={() => { onClose(); onLeave(); }} className={ui.button.primary}>Chuyển thành cựu thành viên</button>
              )}
            </div>
          </div>
        )}

        {check?.canDelete && (
          <div className="space-y-3">
            <p className="text-sm text-slate-700 dark:text-slate-200">
              Tài khoản <strong>{check.email}</strong> sẽ bị xoá vĩnh viễn, không khôi phục được.
              {check.removes.length > 0 ? ' Cùng với:' : ''}
            </p>
            {check.removes.length > 0 && (
              <ul className="list-disc space-y-0.5 pl-5 text-sm text-slate-700 dark:text-slate-200" data-testid="member-delete-removes">
                {check.removes.map((r) => <li key={r.what}>{r.count} {r.what}</li>)}
              </ul>
            )}
            <div>
              <label htmlFor={`${id}-email`} className={ui.label}>Gõ lại email để xác nhận</label>
              <input
                id={`${id}-email`}
                type="email"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                data-autofocus
                placeholder={check.email}
                className={ui.field}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={onClose} className={ui.button.secondary}>Huỷ</button>
              <button type="submit" disabled={!matches || busy} className={ui.button.danger}>
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} aria-hidden />} Xoá hẳn
              </button>
            </div>
          </div>
        )}

        {failed && <p role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-300">{failed}</p>}
      </form>
    </Modal>
  );
}
