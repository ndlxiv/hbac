import type { Member } from '@hbac/contract';
import { CheckCircle, FileText, GraduationCap, KeyRound, Tag, Trash2, Users, XCircle } from 'lucide-react';
import { Avatar } from '../../components/ui/Avatar';
import { Modal } from '../../components/ui/Modal';
import { StateText } from './member-bits';

/**
 * What can be done to one member, opened by the ⋯ of their row: a sheet at the foot of a phone, a small
 * dialog on a computer, on the native `<dialog>` (Plan CC). Each choice closes it, then acts.
 */
export function MemberActions({ member: m, isMe, canReset, teamName, onClose, onEdit, onReset, onRoles, onTeam, onLeave, onReturn, onToggleActive, onDelete }: {
  member: Member;
  isMe: boolean;
  canReset: boolean;
  /** The member's Ban by name ('' in none). */
  teamName: string;
  onClose: () => void;
  onEdit: () => void;
  onReset: () => void;
  onRoles: () => void;
  /** Holders of `teams.manage` only (Plan DM), as Chọn's Chuyển vào ban. */
  onTeam?: () => void;
  onLeave: () => void;
  onReturn: () => void;
  onToggleActive: () => void;
  /** Administrators only: deleting for good, apart from the rest (ui-conventions). */
  onDelete?: () => void;
}) {
  const item = 'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors';
  const pick = (then: () => void) => () => {
    onClose();
    then();
  };
  return (
    <Modal
      open
      onClose={onClose}
      label={`Thao tác với ${m.fullName}`}
      size="list"
      className="p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      testId="member-actions"
    >
      <div className="flex items-center gap-3 border-b border-slate-100 px-3 py-3 dark:border-navy-700">
        <Avatar name={m.fullName} url={m.avatarUrl} className="h-10 w-10 text-sm" />
        <div className="min-w-0">
          <p className="font-bold text-slate-800 dark:text-slate-100">{m.fullName}</p>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">{m.email || 'Chưa có email'}</p>
          <p className="mt-1"><StateText m={m} /></p>
        </div>
      </div>
      <div className="space-y-0.5 p-1">
        <button type="button" onClick={pick(onEdit)} data-autofocus className={`${item} text-slate-600 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-navy-700`}>
          <FileText size={16} aria-hidden /> Sửa tên và email
        </button>
        {/* Administrators only (decided 29/09/2026): a link that sets someone's password is a way into their account. */}
        {canReset && (
          <button
            type="button"
            onClick={pick(onReset)}
            disabled={!m.email || !m.active}
            className={`${item} text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-500 dark:text-slate-200 dark:hover:bg-navy-700 dark:disabled:text-slate-400`}
          >
            <KeyRound size={16} aria-hidden />
            <span>
              Gửi mail đặt lại mật khẩu
              {/* Why it is off, said in words beside it (ui-conventions), never only in a tooltip. */}
              {(!m.email || !m.active) && <span className="block text-xs font-normal">{!m.email ? 'Thành viên chưa có email' : 'Tài khoản đang bị khoá'}</span>}
            </span>
          </button>
        )}
        {m.status === 'active' && (
          <button type="button" onClick={pick(onRoles)} className={`${item} text-slate-600 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-navy-700`}>
            <Tag size={16} aria-hidden /> Phân vai trò
          </button>
        )}
        {m.status === 'active' && onTeam && (
          <button type="button" onClick={pick(onTeam)} className={`${item} text-slate-600 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-navy-700`}>
            <Users size={16} aria-hidden />
            <span>
              Chuyển ban
              <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">{teamName ? `Đang ở ${teamName}` : 'Chưa vào ban nào'}</span>
            </span>
          </button>
        )}
        <button
          type="button"
          onClick={pick(m.status === 'alumni' ? onReturn : onLeave)}
          className={`${item} ${m.status === 'alumni' ? 'text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-500/10' : 'text-amber-700 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-500/10'}`}
        >
          <GraduationCap size={16} aria-hidden /> {m.status === 'alumni' ? 'Kích hoạt lại thành viên' : 'Chuyển thành cựu thành viên'}
        </button>
        <button
          type="button"
          onClick={pick(onToggleActive)}
          disabled={isMe && m.active}
          className={`${item} disabled:cursor-not-allowed ${m.active === false ? 'text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-500/10' : 'text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10'}`}
        >
          {m.active === false ? <CheckCircle size={16} aria-hidden /> : <XCircle size={16} aria-hidden />}
          <span>
            {m.active === false ? 'Mở khoá tài khoản' : 'Khoá tài khoản'}
            {isMe && m.active && <span className="block text-xs font-normal text-slate-600 dark:text-slate-300">Không tự khoá tài khoản của mình</span>}
          </span>
        </button>
        {onDelete && !isMe && (
          <button
            type="button"
            onClick={pick(onDelete)}
            className={`${item} mt-1 border-t border-slate-100 pt-3 text-rose-700 hover:bg-rose-50 dark:border-navy-700 dark:text-rose-300 dark:hover:bg-rose-500/10`}
          >
            <Trash2 size={16} aria-hidden />
            <span>
              Xoá hẳn thành viên
              <span className="block text-xs font-normal text-slate-600 dark:text-slate-300">Chỉ người chưa có lịch sử, như thêm nhầm hay trùng</span>
            </span>
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        className="mt-1 min-h-11 w-full rounded-xl bg-slate-100 py-2 text-sm font-bold text-slate-600 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-200 dark:hover:bg-navy-600"
      >
        Đóng
      </button>
    </Modal>
  );
}
