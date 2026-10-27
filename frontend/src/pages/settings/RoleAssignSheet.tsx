import { friendlyError, type Member } from '@hbac/contract';
import { Loader2, ShieldCheck, Tag } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../contexts/auth';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useRoles, useSetMemberRoles } from '../../services/queries';
import { grantBlockedReason } from './role-grant';
import { useModal } from '../../hooks/use-modal';

/**
 * Pick the roles one member holds.
 *
 * A role the caller could not grant is shown but locked, with the reason. Its
 * checkbox keeps its current state: the server refuses revoking such a role
 * as firmly as granting it.
 */
export function RoleAssignSheet({ member, onClose }: { member: Member; onClose: () => void }) {
  const dialogRef = useModal<HTMLDivElement>(onClose);
  const { member: me } = useAuth();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const { data: roles, isPending } = useRoles();
  const setRoles = useSetMemberRoles();

  const [selected, setSelected] = useState<Set<number>>(() => new Set(member.roles.map((r) => r.id)));
  const mine = me?.permissions ?? [];

  const toggle = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const save = async () => {
    try {
      await setRoles.mutateAsync({ memberId: member.memberId, roleIds: [...selected] });
      toast.success('Đã cập nhật vai trò');
      onClose();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm" onClick={onClose} />
      <div
        ref={dialogRef} role="dialog" aria-modal="true"
        aria-label={`Vai trò của ${member.fullName}`}
        className="modal-in relative flex max-h-[85vh] w-full max-w-md flex-col rounded-t-3xl bg-white shadow-2xl dark:bg-navy-800 sm:rounded-3xl"
      >
        <div className="border-b border-slate-100 px-5 py-4 dark:border-navy-700">
          <p className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100">
            <Tag size={16} className="text-brand-700 dark:text-brand-400" /> Vai trò của {member.fullName}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Không chọn vai trò nào = thành viên thường: vẫn tạo khoản, thanh toán và duyệt khoản mình ứng tiền.
          </p>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto p-4">
          {isPending && <Loader2 size={20} className="mx-auto animate-spin text-brand-700 dark:text-brand-300" />}
          {roles?.map((r) => {
            const blocked = grantBlockedReason(mine, r);
            const checked = selected.has(r.id);
            return (
              <label
                key={r.id}
                title={blocked ?? undefined}
                className={`flex items-start gap-3 rounded-xl border p-3 transition-colors ${
                  checked
                    ? 'border-brand-300 bg-brand-50 dark:border-brand-500/40 dark:bg-brand-500/10'
                    : 'border-slate-200 bg-white dark:border-navy-700 dark:bg-navy-900'
                } ${blocked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={Boolean(blocked) || setRoles.isPending}
                  onChange={() => toggle(r.id)}
                  className="mt-0.5"
                />
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-100">
                    {r.isSystem && <ShieldCheck size={14} className="text-amber-500" />} {r.name}
                  </span>
                  {r.description && <span className="block text-xs text-slate-500 dark:text-slate-400">{r.description}</span>}
                  {blocked && <span className="mt-1 block text-xs text-rose-600 dark:text-rose-300">{blocked}</span>}
                </span>
              </label>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-slate-100 p-4 dark:border-navy-700">
          <button
            onClick={onClose}
            className="rounded-xl bg-slate-100 min-h-11 py-2 text-sm font-bold text-slate-600 hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 dark:bg-navy-700 dark:text-slate-200 dark:hover:bg-navy-600"
          >
            Huỷ
          </button>
          <button
            onClick={() => void save()}
            disabled={setRoles.isPending}
            className="flex items-center justify-center gap-2 rounded-xl bg-brand-700 min-h-11 py-2 text-sm font-bold text-white hover:bg-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 disabled:opacity-60"
          >
            {setRoles.isPending && <Loader2 size={16} className="animate-spin" />} Lưu vai trò
          </button>
        </div>
      </div>
    </div>
  );
}
