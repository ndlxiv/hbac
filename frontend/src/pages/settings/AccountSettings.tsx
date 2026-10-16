import { friendlyError, type Bank } from '@hbac/contract';
import { Calculator, Camera, KeyRound, Loader2, Save } from 'lucide-react';
import { useState } from 'react';
import { getApi } from '../../api';
import { useAuth } from '../../contexts/auth';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import * as ui from '../../components/ui/styles';
import { Avatar } from '../../components/ui/Avatar';
import { useAdoptProfile } from '../../services/queries';
import { AvatarEditor } from './AvatarEditor';

const FIELD = ui.field;
const LABEL = ui.label;

/** Personal account settings: picture, bank details and password. Everyone's own. */
export function AccountSettings({ banks }: { banks: Bank[] }) {
  const { token, member, setToken } = useAuth();
  const adoptProfile = useAdoptProfile();
  const handleAuthError = useAuthGuard();
  const toast = useToast();
  const api = getApi();

  const [bankOwner, setBankOwner] = useState(member?.bankOwner ?? '');
  const [bankCode, setBankCode] = useState(member?.bankCode ?? '');
  const [bankNumber, setBankNumber] = useState(member?.bankNumber ?? '');
  const [savingBank, setSavingBank] = useState(false);

  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);
  const [editingAvatar, setEditingAvatar] = useState(false);

  const saveBank = async () => {
    if (savingBank) return;
    setSavingBank(true);
    try {
      const profile = await api.updateMyBank({ bankOwner, bankCode, bankNumber });
      if (profile) adoptProfile(profile);
      toast.success('Đã lưu thông tin ngân hàng!');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setSavingBank(false);
    }
  };

  const savePassword = async () => {
    if (savingPwd) return;
    if (newPwd.length < 8) return toast.error('Mật khẩu mới cần tối thiểu 8 ký tự.');
    if (newPwd !== confirmPwd) return toast.error('Mật khẩu xác nhận không khớp.');
    setSavingPwd(true);
    try {
      const res = await api.changePassword(oldPwd, newPwd);
      // The old token was just revoked; adopt the replacement so the session lives on.
      if (res?.token) setToken(res.token);
      toast.success('Đã đổi mật khẩu!');
      setOldPwd('');
      setNewPwd('');
      setConfirmPwd('');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setSavingPwd(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <div className="flex items-center gap-4 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm lg:col-span-2 dark:border-navy-700 dark:bg-navy-800" data-testid="account-avatar">
        <button
          type="button"
          onClick={() => setEditingAvatar(true)}
          aria-label={member?.avatarUrl ? 'Đổi ảnh đại diện' : 'Thêm ảnh đại diện'}
          className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400"
        >
          <Avatar name={member?.fullName ?? ''} url={member?.avatarUrl} className="h-16 w-16 text-2xl" />
        </button>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">Ảnh đại diện</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">Hiện cạnh tên bạn trong bill, công việc, điểm danh và thống kê. Chỉ bạn đổi được.</p>
          <button type="button" onClick={() => setEditingAvatar(true)} className={`${ui.button.secondarySm} mt-2`}>
            <Camera size={16} /> {member?.avatarUrl ? 'Đổi ảnh' : 'Thêm ảnh'}
          </button>
        </div>
      </div>
      {editingAvatar && <AvatarEditor onClose={() => setEditingAvatar(false)} />}
      <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm dark:border-navy-700 dark:bg-navy-800">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200">
          <Calculator size={16} className="text-brand-700 dark:text-brand-400" /> Thông tin ngân hàng
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">Dùng để người khác chuyển khoản &amp; tạo mã QR cho bạn.</p>
        <div>
          <label className={LABEL}>Chủ tài khoản</label>
          <input
            value={bankOwner}
            onChange={(e) => setBankOwner(e.target.value)}
            placeholder="VD: NGUYEN VAN AN"
            className={FIELD}
          />
        </div>
        <div>
          <label className={LABEL}>Ngân hàng</label>
          {banks.length > 0 ? (
            <select value={bankCode} onChange={(e) => setBankCode(e.target.value)} className={`${FIELD} pr-9`}>
              <option value="">Chọn ngân hàng</option>
              {banks.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          ) : (
            <input
              value={bankCode}
              onChange={(e) => setBankCode(e.target.value)}
              placeholder="Mã ngân hàng (VD: 970423)"
              className={FIELD}
            />
          )}
        </div>
        <div>
          <label className={LABEL}>Số tài khoản</label>
          <input
            value={bankNumber}
            onChange={(e) => setBankNumber(e.target.value)}
            inputMode="numeric"
            placeholder="Số tài khoản"
            className={FIELD}
          />
        </div>
        <button
          onClick={() => void saveBank()}
          disabled={savingBank}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 min-h-11 py-2 text-sm font-bold text-white transition-colors hover:bg-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 disabled:opacity-60"
        >
          {savingBank ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Lưu thông tin
        </button>
      </div>

      <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm dark:border-navy-700 dark:bg-navy-800">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200">
          <KeyRound size={16} className="text-brand-700 dark:text-brand-400" /> Đổi mật khẩu
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">Mật khẩu mới tối thiểu 8 ký tự.</p>
        <div>
          <label className={LABEL}>Mật khẩu hiện tại</label>
          {/* autoComplete="new-password" stops the browser autofilling the saved login password here. */}
          <input
            type="password"
            autoComplete="new-password"
            value={oldPwd}
            onChange={(e) => setOldPwd(e.target.value)}
            className={FIELD}
          />
        </div>
        <div>
          <label className={LABEL}>Mật khẩu mới</label>
          <input
            type="password"
            autoComplete="new-password"
            value={newPwd}
            onChange={(e) => setNewPwd(e.target.value)}
            className={FIELD}
          />
        </div>
        <div>
          <label className={LABEL}>Nhập lại mật khẩu mới</label>
          <input
            type="password"
            autoComplete="new-password"
            value={confirmPwd}
            onChange={(e) => setConfirmPwd(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void savePassword()}
            className={FIELD}
          />
        </div>
        <button
          onClick={() => void savePassword()}
          disabled={savingPwd}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-navy-900 min-h-11 py-2 text-sm font-bold text-white transition-colors hover:bg-navy-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 disabled:opacity-60 dark:bg-brand-700 dark:hover:bg-brand-700"
        >
          {savingPwd ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />} Đổi mật khẩu
        </button>
      </div>
    </div>
  );
}
