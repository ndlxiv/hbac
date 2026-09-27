import { friendlyError, type Member } from '@hbac/contract';
import { GraduationCap, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useMemberStanding, useSetMemberStatus } from '../../services/queries';

const vnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')}đ`;

/**
 * One member leaving the club outside a gen change. Shows the money still
 * open around them first: leaving does not cancel debts, it only takes them
 * off new bills and out of their roles.
 */
export function LeaveSheet({ member, onClose }: { member: Member; onClose: () => void }) {
  const { data: s, isPending } = useMemberStanding(member.memberId);
  const setStatus = useSetMemberStatus();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const [reason, setReason] = useState('');

  const submit = async () => {
    try {
      await setStatus.mutateAsync({ memberId: member.memberId, status: 'alumni', reason });
      toast.success(`${member.fullName} đã là cựu thành viên`);
      onClose();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm" onClick={onClose} />
      <div role="dialog" aria-label={`${member.fullName} rời CLB`} className="modal-in relative w-full max-w-md space-y-4 rounded-t-3xl bg-white p-5 shadow-2xl dark:bg-navy-800 sm:rounded-3xl">
        <p className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100">
          <GraduationCap size={18} className="text-amber-500" /> {member.fullName} rời CLB
        </p>
        <ul className="space-y-1 text-sm text-slate-600 dark:text-slate-300">
          <li>Thành cựu thành viên, mất mọi vai trò đang giữ.</li>
          <li>Không được thêm vào bill mới, không nhận thông báo chung.</li>
          <li>Vẫn đăng nhập được để trả nợ và xác nhận tiền còn dở.</li>
          <li>Rời mọi dự án và task chưa xong; task không còn ai làm được báo cho quản lý dự án.</li>
        </ul>
        <div className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-navy-900" data-testid="leave-standing">
          {isPending || !s ? (
            <Loader2 size={16} className="animate-spin text-brand-500" />
          ) : s.owes === 0 && s.owed === 0 ? (
            <span className="text-emerald-600 dark:text-emerald-400">Đã tất toán, không còn khoản nào.</span>
          ) : (
            <>
              {s.owes > 0 && <p className="text-rose-600 dark:text-rose-300">Còn nợ {vnd(s.owes)} ({s.owesBills} khoản)</p>}
              {s.owed > 0 && <p className="text-emerald-700 dark:text-emerald-300">Còn được nợ {vnd(s.owed)} ({s.owedBills} khoản)</p>}
            </>
          )}
          {s && (s.openTasks > 0 || s.projects > 0) && (
            <p data-testid="leave-tasks" className="mt-1 text-slate-600 dark:text-slate-300">
              Đang ở {s.projects} dự án{s.openTasks > 0 ? `, ${s.openTasks} task chưa xong` : ''}
            </p>
          )}
        </div>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Lý do (không bắt buộc)</span>
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={200}
            placeholder="Tốt nghiệp, du học…"
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-brand-500 dark:border-navy-600 dark:bg-navy-900 dark:text-slate-100"
          />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={onClose} className="rounded-xl bg-slate-100 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-200">
            Huỷ
          </button>
          <button
            onClick={() => void submit()}
            disabled={setStatus.isPending}
            className="flex items-center justify-center gap-2 rounded-xl bg-amber-500 py-2.5 text-sm font-bold text-white hover:bg-amber-600 disabled:opacity-60"
          >
            {setStatus.isPending && <Loader2 size={16} className="animate-spin" />} Chuyển thành cựu
          </button>
        </div>
      </div>
    </div>
  );
}
