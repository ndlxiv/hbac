import { friendlyError, isEmail, type Member, type Role } from '@hbac/contract';
import {
  CheckCircle, FileText, KeyRound, Loader2, MoreVertical, ShieldCheck, User, Users, XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { getApi } from '../../api';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';

interface Props {
  members: Member[];
  onMembersChanged: () => void;
}

const ACTIVE_BADGE =
  'ml-2 rounded-full px-2 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300';
const INACTIVE_BADGE =
  'ml-2 rounded-full px-2 py-0.5 text-[10px] font-bold bg-slate-200 text-slate-500 dark:bg-navy-700 dark:text-slate-400';

/** Admin member roster: add, rename, invite, change role, deactivate. */
export function MembersPanel({ members, onMembersChanged }: Props) {
  const { token } = useAuth();
  const handleAuthError = useAuthGuard();
  const toast = useToast();
  const confirm = useConfirm();
  const api = getApi();

  // Per-action busy ids rather than one shared flag, so only the row being
  // acted on shows a spinner.
  const [memberRoles, setMemberRoles] = useState<Record<string, Role>>({});
  const [roleBusyId, setRoleBusyId] = useState<string | null>(null);
  const [inviteBusyId, setInviteBusyId] = useState<string | null>(null);
  const [activeBusyId, setActiveBusyId] = useState<string | null>(null);
  const [addBusy, setAddBusy] = useState(false);
  const [newMember, setNewMember] = useState({ fullName: '', email: '' });
  const [actionMember, setActionMember] = useState<Member | null>(null);

  const roleOf = (m: Member): Role => memberRoles[m.memberId] ?? m.role ?? 'member';
  const isBusy = (id: string) => roleBusyId === id || inviteBusyId === id || activeBusyId === id;

  const handleSetRole = async (memberId: string, role: Role) => {
    setRoleBusyId(memberId);
    try {
      await api.setMemberRole(token ?? '', memberId, role);
      setMemberRoles((p) => ({ ...p, [memberId]: role }));
      toast.success('Đã cập nhật quyền');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setRoleBusyId(null);
    }
  };

  const handleInvite = async (memberId: string) => {
    setInviteBusyId(memberId);
    try {
      await api.adminInviteReset(token ?? '', memberId);
      toast.success('Đã gửi lời mời đặt mật khẩu qua email');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setInviteBusyId(null);
    }
  };

  const handleAddMember = async () => {
    if (!newMember.fullName.trim() || !isEmail(newMember.email)) {
      return toast.error('Nhập họ tên và email hợp lệ');
    }
    setAddBusy(true);
    try {
      await api.addMember(token ?? '', newMember);
      toast.success('Đã thêm thành viên');
      setNewMember({ fullName: '', email: '' });
      onMembersChanged();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setAddBusy(false);
    }
  };

  const handleToggleActive = async (m: Member) => {
    const makeInactive = m.active !== false;
    if (makeInactive) {
      const ok = await confirm(
        `Ngừng hoạt động thành viên "${m.fullName}"? Họ sẽ không đăng nhập được và bị ẩn khỏi danh sách tạo bill, nhưng bill cũ vẫn giữ nguyên.`,
        { title: 'Ngừng hoạt động', danger: true, confirmText: 'Ngừng' },
      );
      if (!ok) return;
    }
    setActiveBusyId(m.memberId);
    try {
      await api.setMemberActive(token ?? '', m.memberId, !makeInactive);
      toast.success(makeInactive ? 'Đã ngừng hoạt động' : 'Đã kích hoạt lại');
      onMembersChanged();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setActiveBusyId(null);
    }
  };

  const handleEditMember = async (m: Member) => {
    const fullName = await confirm(`Sửa họ tên cho "${m.fullName}"`, {
      title: 'Sửa tên', withInput: true, inputLabel: 'Họ tên',
      inputPlaceholder: m.fullName, inputRequired: true,
    });
    if (fullName == null) return; // null = cancelled (see ConfirmFn)
    const email = await confirm(`Sửa email cho "${m.fullName}"`, {
      title: 'Sửa email', withInput: true, inputLabel: 'Email',
      inputPlaceholder: m.email, inputRequired: true,
    });
    if (email == null) return;
    try {
      await api.updateMemberInfo(token ?? '', m.memberId, String(fullName), String(email));
      toast.success('Đã cập nhật');
      onMembersChanged();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  const statusBadge = (m: Member) => (
    <span className={m.active === false ? INACTIVE_BADGE : ACTIVE_BADGE}>
      {m.active === false ? 'Ngừng' : 'Đang hoạt động'}
    </span>
  );

  const roleChip = (m: Member, size: number) => (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${roleOf(m) === 'admin' ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' : 'bg-slate-100 text-slate-500 dark:bg-navy-700 dark:text-slate-300'}`}
    >
      {roleOf(m) === 'admin' ? <ShieldCheck size={size} /> : <User size={size} />}{' '}
      {roleOf(m) === 'admin' ? 'Admin' : 'Thành viên'}
    </span>
  );

  return (
    <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-600 dark:text-slate-200">
        <Users size={16} /> Thành viên &amp; phân quyền
      </h3>
      <p className="text-xs text-slate-400">
        Đặt quyền và gửi lời mời đặt mật khẩu (mã qua email) cho từng thành viên.
      </p>

      {/* Add member: name + email only. Bank details are the member's own to fill in. */}
      <div className="mb-3 grid gap-2 rounded-xl bg-slate-50 p-3 dark:bg-navy-900 sm:grid-cols-2">
        <input
          value={newMember.fullName}
          onChange={(e) => setNewMember({ ...newMember, fullName: e.target.value })}
          placeholder="Họ tên"
          className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-700 dark:border-navy-600 dark:bg-navy-800 dark:text-slate-100"
        />
        <input
          value={newMember.email}
          onChange={(e) => setNewMember({ ...newMember, email: e.target.value })}
          placeholder="Email"
          className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-700 dark:border-navy-600 dark:bg-navy-800 dark:text-slate-100"
        />
        <button
          onClick={() => void handleAddMember()}
          disabled={addBusy}
          className="flex items-center justify-center gap-2 rounded-xl bg-brand-600 py-2.5 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60 sm:col-span-2"
        >
          {addBusy ? <Loader2 size={16} className="animate-spin" /> : <User size={16} />} Thêm thành viên
        </button>
        <p className="text-[11px] text-slate-400 sm:col-span-2">
          Chỉ cần Tên + Email. Thành viên tự điền ngân hàng/số tài khoản trong tab Cài đặt và đặt mật khẩu qua
          &quot;Gửi mã&quot;.
        </p>
      </div>

      {/* Desktop: table */}
      <div className="hidden max-h-80 overflow-y-auto rounded-xl border border-slate-100 dark:border-navy-700 sm:block">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-slate-50 text-xs text-slate-500 dark:bg-navy-900 dark:text-slate-400">
            <tr>
              <th className="px-3 py-2 font-semibold">Thành viên</th>
              <th className="px-3 py-2 font-semibold">Quyền</th>
              <th className="px-3 py-2 text-right font-semibold">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.memberId} className="border-t border-slate-50 dark:border-navy-700/50">
                <td className="px-3 py-2">
                  <p className="font-medium text-slate-700 dark:text-slate-200">
                    {m.fullName}
                    {statusBadge(m)}
                  </p>
                  <p className="text-xs text-slate-400">{m.email || '—'}</p>
                </td>
                <td className="px-3 py-2">{roleChip(m, 11)}</td>
                <td className="px-3 py-2 text-right">
                  <button
                    onClick={() => setActionMember(m)}
                    title="Thao tác"
                    aria-label="Thao tác"
                    className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 dark:text-slate-300 dark:hover:bg-navy-700"
                  >
                    {isBusy(m.memberId) ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <MoreVertical size={16} />
                    )}
                  </button>
                </td>
              </tr>
            ))}
            {members.length === 0 && (
              <tr>
                <td colSpan={3} className="px-3 py-4 text-center text-slate-400">
                  Chưa có thành viên
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile: card list */}
      <div className="space-y-2 sm:hidden">
        {members.map((m) => (
          <div
            key={m.memberId}
            className="rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-navy-700 dark:bg-navy-900"
          >
            <p className="font-medium text-slate-700 dark:text-slate-200">
              {m.fullName}
              {statusBadge(m)}
            </p>
            <p className="mb-2 text-xs text-slate-400">{m.email || 'Chưa có email'}</p>
            <div className="flex items-center justify-between gap-2">
              {roleChip(m, 12)}
              <button
                onClick={() => setActionMember(m)}
                title="Thao tác"
                aria-label="Thao tác"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 dark:border-navy-600 dark:bg-navy-800 dark:text-slate-300 dark:hover:bg-navy-700"
              >
                {isBusy(m.memberId) ? <Loader2 size={16} className="animate-spin" /> : <MoreVertical size={16} />}
              </button>
            </div>
          </div>
        ))}
        {members.length === 0 && <p className="py-4 text-center text-sm text-slate-400">Chưa có thành viên</p>}
      </div>

      {/* Per-member action sheet, opened by the ⋮ button. */}
      {actionMember &&
        (() => {
          const m = actionMember;
          const isAdminRole = roleOf(m) === 'admin';
          const item = 'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors';
          return (
            <div className="fixed inset-0 z-[110] flex items-end justify-center p-0 sm:items-center sm:p-4">
              <div
                className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm"
                onClick={() => setActionMember(null)}
              />
              <div className="modal-in relative w-full max-w-sm rounded-t-3xl bg-white p-2 shadow-2xl dark:bg-navy-800 sm:rounded-3xl">
                <div className="border-b border-slate-100 px-3 py-3 dark:border-navy-700">
                  <p className="font-bold text-slate-800 dark:text-slate-100">
                    {m.fullName}
                    {statusBadge(m)}
                  </p>
                  <p className="text-xs text-slate-400">
                    {m.email || '—'} · {isAdminRole ? 'Admin' : 'Thành viên'}
                  </p>
                </div>
                <div className="space-y-0.5 p-1">
                  <button
                    onClick={() => {
                      setActionMember(null);
                      void handleEditMember(m);
                    }}
                    className={`${item} text-slate-600 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-navy-700`}
                  >
                    <FileText size={16} /> Sửa tên / email
                  </button>
                  <button
                    onClick={() => {
                      setActionMember(null);
                      void handleInvite(m.memberId);
                    }}
                    disabled={!m.email}
                    title={m.email ? '' : 'Thành viên chưa có email'}
                    className={`${item} text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:text-slate-200 dark:hover:bg-navy-700`}
                  >
                    <KeyRound size={16} /> Gửi mã đặt mật khẩu
                  </button>
                  <button
                    onClick={() => {
                      setActionMember(null);
                      void handleSetRole(m.memberId, isAdminRole ? 'member' : 'admin');
                    }}
                    className={`${item} text-slate-600 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-navy-700`}
                  >
                    <ShieldCheck size={16} /> {isAdminRole ? 'Đặt làm Thành viên' : 'Đặt làm Admin'}
                  </button>
                  <button
                    onClick={() => {
                      setActionMember(null);
                      void handleToggleActive(m);
                    }}
                    className={
                      item +
                      (m.active === false
                        ? ' text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/10'
                        : ' text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10')
                    }
                  >
                    {m.active === false ? <CheckCircle size={16} /> : <XCircle size={16} />}{' '}
                    {m.active === false ? 'Kích hoạt lại' : 'Ngừng hoạt động'}
                  </button>
                </div>
                <button
                  onClick={() => setActionMember(null)}
                  className="mt-1 w-full rounded-xl bg-slate-100 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-200 dark:hover:bg-navy-600"
                >
                  Đóng
                </button>
              </div>
            </div>
          );
        })()}
    </div>
  );
}
