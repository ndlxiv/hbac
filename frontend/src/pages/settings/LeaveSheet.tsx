import { friendlyError, type Member } from '@hbac/contract';
import { Modal } from '../../components/ui/Modal';
import { GraduationCap, Loader2 } from 'lucide-react';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useSetMemberStatus } from '../../services/queries';

/**
 * One member leaving the club outside a gen change. The leaving itself happens
 * off the system (decided 27/09/2026); here it is only the switch: alumni, no
 * roles, out of projects. Debts stay and can still be settled.
 */
export function LeaveSheet({ member, onClose }: { member: Member; onClose: () => void }) {
  const setStatus = useSetMemberStatus();
  const toast = useToast();
  const handleAuthError = useAuthGuard();

  const submit = async () => {
    try {
      await setStatus.mutateAsync({ memberId: member.memberId, status: 'alumni', reason: '' });
      toast.success(`${member.fullName} đã là cựu thành viên`);
      onClose();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  return (
    <Modal open onClose={onClose} size="short" label={`${member.fullName} rời CLB`}>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <p className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100">
          <GraduationCap size={18} className="text-amber-500" /> Chuyển {member.fullName} thành cựu thành viên?
        </p>
        <ul className="space-y-1 text-sm text-slate-600 dark:text-slate-300">
          <li>Mất mọi vai trò và quyền, rời mọi dự án.</li>
          <li>Vẫn đăng nhập được để thanh toán khoản còn dở.</li>
        </ul>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={onClose} className="rounded-xl bg-slate-100 min-h-11 py-2 text-sm font-bold text-slate-600 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-200">
            Huỷ
          </button>
          <button
            onClick={() => void submit()}
            disabled={setStatus.isPending}
            className="flex items-center justify-center gap-2 rounded-xl bg-amber-700 py-2.5 text-sm font-bold text-white hover:bg-amber-800 disabled:opacity-60"
          >
            {setStatus.isPending && <Loader2 size={16} className="animate-spin" />} Chuyển thành cựu
          </button>
        </div>
      </div>
    </Modal>
  );
}
