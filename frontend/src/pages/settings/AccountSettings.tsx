import { friendlyError, type Bank } from '@hbac/contract';
import { Camera, Info, Loader2 } from 'lucide-react';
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

  // A sample of the code others scan to pay you (as drawn, Plan BF), from what is saved: the same
  // image service the bills use, with no amount and no message.
  const saved = member?.bankCode && member?.bankNumber;
  const sampleQr = saved
    ? `https://img.vietqr.io/image/${encodeURIComponent(member!.bankCode)}-${encodeURIComponent(member!.bankNumber)}-qr_only.png`
    : '';
  const card = 'overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm dark:border-navy-700 dark:bg-navy-800';
  const head = (title: string, sub?: string) => (
    <div className="border-b border-slate-100 px-5 py-4 dark:border-navy-700">
      <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">{title}</h3>
      {sub && <p className="text-xs text-slate-500 dark:text-slate-400">{sub}</p>}
    </div>
  );

  return (
    // Two columns, as drawn (Plan BF): the picture and the password on the left, the bank on the right.
    <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
      <div className="space-y-5">
        <section className={card} data-testid="account-avatar">
          {head('Ảnh đại diện')}
          <div className="flex items-center gap-4 p-5">
            <button
              type="button"
              onClick={() => setEditingAvatar(true)}
              aria-label={member?.avatarUrl ? 'Đổi ảnh đại diện' : 'Thêm ảnh đại diện'}
              className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400"
            >
              <Avatar name={member?.fullName ?? ''} url={member?.avatarUrl} className="h-16 w-16 text-2xl" />
            </button>
            <p className="min-w-0 flex-1 text-sm text-slate-600 dark:text-slate-300">Mọi người thấy ảnh này ở bill, công việc và thông báo. Trang công khai không hiện.</p>
            <button type="button" onClick={() => setEditingAvatar(true)} className={`${ui.button.secondarySm} shrink-0`}>
              <Camera size={16} aria-hidden /> {member?.avatarUrl ? 'Đổi ảnh' : 'Thêm ảnh'}
            </button>
          </div>
        </section>
        {editingAvatar && <AvatarEditor onClose={() => setEditingAvatar(false)} />}

        <section className={card}>
          {head('Đổi mật khẩu')}
          <div className="space-y-3 p-5">
            <div>
              <label htmlFor="acc-pass-current" className={LABEL}>Mật khẩu hiện tại</label>
              {/* autoComplete="new-password" stops the browser autofilling the saved login password here. */}
              <input id="acc-pass-current" type="password" autoComplete="new-password" value={oldPwd} onChange={(e) => setOldPwd(e.target.value)} className={FIELD} />
            </div>
            <div>
              <label htmlFor="acc-pass-new" className={LABEL}>Mật khẩu mới</label>
              <input id="acc-pass-new" type="password" autoComplete="new-password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} aria-describedby="acc-pass-hint" className={FIELD} />
              <p id="acc-pass-hint" className="mt-1 text-xs text-slate-500 dark:text-slate-400">Ít nhất 8 ký tự</p>
            </div>
            <div>
              <label htmlFor="acc-pass-confirm" className={LABEL}>Nhập lại mật khẩu mới</label>
              <input id="acc-pass-confirm" type="password" autoComplete="new-password" value={confirmPwd} onChange={(e) => setConfirmPwd(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void savePassword()} className={FIELD} />
            </div>
            <button onClick={() => void savePassword()} disabled={savingPwd} className={ui.button.secondary}>
              {savingPwd && <Loader2 size={16} className="animate-spin" aria-hidden />} Đổi mật khẩu
            </button>
          </div>
        </section>
      </div>

      <section className={card}>
        {head('Thông tin ngân hàng', 'Bắt buộc trước khi tạo bill')}
        <div className="space-y-3 p-5">
          <p className="flex items-start gap-2.5 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2.5 text-sm text-brand-800 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200">
            <Info size={16} aria-hidden className="mt-0.5 shrink-0" />
            Dùng để tạo mã QR khi người khác trả tiền cho bạn. Chỉ người duyệt bill thấy số tài khoản.
          </p>
          <div>
            <label htmlFor="acc-owner" className={LABEL}>Chủ tài khoản</label>
            <input id="acc-owner" value={bankOwner} onChange={(e) => setBankOwner(e.target.value)} placeholder="VD: NGUYEN VAN AN" className={FIELD} />
          </div>
          <div>
            <label htmlFor="acc-bank" className={LABEL}>Ngân hàng</label>
            {banks.length > 0 ? (
              <select id="acc-bank" value={bankCode} onChange={(e) => setBankCode(e.target.value)} className={`${FIELD} pr-9`}>
                <option value="">Chọn ngân hàng</option>
                {banks.map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            ) : (
              <input id="acc-bank" value={bankCode} onChange={(e) => setBankCode(e.target.value)} placeholder="Mã ngân hàng (VD: 970423)" className={FIELD} />
            )}
          </div>
          <div>
            <label htmlFor="acc-number" className={LABEL}>Số tài khoản</label>
            <input id="acc-number" value={bankNumber} onChange={(e) => setBankNumber(e.target.value)} inputMode="numeric" placeholder="Số tài khoản" className={FIELD} />
          </div>
          {sampleQr && (
            <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-300 p-3 dark:border-navy-600">
              <img src={sampleQr} alt="Mã QR mẫu của tài khoản đã lưu" width={72} height={72} loading="lazy" className="h-[72px] w-[72px] shrink-0 rounded bg-white" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
              <p className="text-xs text-slate-500 dark:text-slate-400">Mã QR mẫu: quét thử bằng app ngân hàng để chắc chắn số tài khoản đúng.</p>
            </div>
          )}
          <button onClick={() => void saveBank()} disabled={savingBank} className={ui.button.primary}>
            {savingBank && <Loader2 size={16} className="animate-spin" aria-hidden />} Lưu thông tin
          </button>
        </div>
      </section>
    </div>
  );
}
