import { friendlyError, type Member } from '@hbac/contract';
import { Calculator, CheckCircle, Clock, Loader2, Mail, Search } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { getApi } from '../../api';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';

export function CreateBill({ members }: { members: Member[] }) {
  const { token, member, isAdmin } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const api = getApi();

  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0] ?? '');
  const [payer, setPayer] = useState(member?.memberId ?? ''); // default payer = creator
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [splitMode, setSplitMode] = useState<1 | 2>(1);
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>({});
  const [sendEmail, setSendEmail] = useState(true);
  const [loading, setLoading] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [submitted, setSubmitted] = useState(false);

  /** Only active members can go on a new bill — hidden from picker and payer alike. */
  const activeMembers = useMemo(() => members.filter((m) => m.active !== false), [members]);

  const filteredMembers = useMemo(
    () => activeMembers.filter((m) => m.fullName.toLowerCase().includes(memberSearch.toLowerCase())),
    [activeMembers, memberSearch],
  );

  const allVisibleSelected =
    filteredMembers.length > 0 && filteredMembers.every((m) => selectedMembers.includes(m.memberId));

  const toggleMember = (id: string) =>
    setSelectedMembers((prev) => (prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]));

  const selectAll = () => {
    if (allVisibleSelected) {
      setSelectedMembers((prev) => prev.filter((id) => !filteredMembers.some((m) => m.memberId === id)));
    } else {
      const newIds = filteredMembers.map((m) => m.memberId).filter((id) => !selectedMembers.includes(id));
      setSelectedMembers((prev) => [...prev, ...newIds]);
    }
  };

  const perPersonEqual = () => {
    const total = Number(amount) || 0;
    if (selectedMembers.length === 0) return 0;
    return splitMode === 1 ? Math.floor(total / selectedMembers.length) : 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (!desc || !amount || !payer || selectedMembers.length === 0) {
      return toast.error('Vui lòng điền đủ thông tin');
    }
    if (Number(amount) <= 0) return toast.error('Số tiền phải lớn hơn 0');

    // Custom split: warn (but allow) when the parts do not reconcile to the total.
    if (splitMode === 2) {
      const sum = selectedMembers.reduce((acc, id) => acc + (Number(customAmounts[id]) || 0), 0);
      if (sum !== Number(amount)) {
        const proceed = await confirm(
          `Tổng chia (${sum.toLocaleString()}đ) khác tổng tiền (${Number(amount).toLocaleString()}đ). Vẫn tiếp tục?`,
          { title: 'Số tiền chưa khớp' },
        );
        if (!proceed) return;
      }
    }

    setLoading(true);
    try {
      const res = await api.createBillFromFormImproved({
        token: token ?? '',
        description: desc,
        totalAmount: Number(amount),
        date,
        paidByMemberId: payer,
        selectedMembers,
        splitType: splitMode,
        sendEmail,
        customAmounts: Object.fromEntries(
          Object.entries(customAmounts).map(([k, v]) => [k, Number(v)]),
        ),
      });
      toast.success(
        res?.status === 'PENDING_APPROVAL' ? 'Đã gửi bill, chờ admin duyệt!' : 'Tạo Bill thành công!',
      );
      // Reset. Bills the user created now show up under the Duyệt tab.
      setDesc('');
      setAmount('');
      setSelectedMembers([]);
      setCustomAmounts({});
      setMemberSearch('');
      setSubmitted(false);
    } catch (err) {
      if (!handleAuthError(err)) toast.error('Lỗi: ' + friendlyError(err));
    } finally {
      setLoading(false);
    }
  };

  const allocated = selectedMembers.reduce((s, id) => s + (Number(customAmounts[id]) || 0), 0);
  const target = Number(amount) || 0;
  const mismatch = splitMode === 2 && allocated !== target;

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800 dark:text-slate-100">
        <Calculator size={20} className="text-brand-600 dark:text-brand-400" /> Tạo khoản chi
      </h2>

      {!isAdmin && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
          <Clock size={16} className="mt-0.5 shrink-0" />
          <p>
            Bill bạn tạo sẽ ở trạng thái <strong>chờ admin duyệt</strong>. Sau khi được duyệt mới chia tiền &amp;
            gửi thông báo cho mọi người.
          </p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid gap-4 lg:grid-cols-2 lg:items-stretch">
        {/* Left column: bill details + submit. It sets the row height. */}
        <div className="flex flex-col gap-4">
          <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm dark:border-navy-700 dark:bg-navy-800">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Thông tin bill</p>
            <div>
              <label htmlFor="bill-desc" className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                Nội dung chi
              </label>
              <input
                id="bill-desc"
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                className={`w-full rounded-xl bg-slate-50 p-3 text-sm font-medium outline-none transition-shadow focus:ring-2 focus:ring-brand-500/20 dark:bg-navy-900 dark:text-slate-100 ${submitted && !desc ? 'ring-2 ring-rose-400' : ''}`}
                placeholder="VD: Tiền sân..."
              />
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="min-w-0 sm:flex-1">
                <label htmlFor="bill-amount" className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                  Số tiền
                </label>
                <input
                  id="bill-amount"
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className={`w-full rounded-xl bg-slate-50 p-3 text-sm font-bold text-brand-600 outline-none transition-shadow focus:ring-2 focus:ring-brand-500/20 dark:bg-navy-900 dark:text-brand-400 ${submitted && (!amount || Number(amount) <= 0) ? 'ring-2 ring-rose-400' : ''}`}
                  placeholder="0 đ"
                />
              </div>
              <div className="sm:w-44 sm:shrink-0">
                <label htmlFor="bill-date" className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                  Ngày
                </label>
                <input
                  id="bill-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="h-11 w-full rounded-xl bg-slate-50 px-3 text-sm text-slate-500 outline-none transition-shadow focus:ring-2 focus:ring-brand-500/20 dark:bg-navy-900 dark:text-slate-300"
                />
              </div>
            </div>
            <div>
              <label htmlFor="bill-payer" className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                Người ứng tiền
              </label>
              <select
                id="bill-payer"
                value={payer}
                onChange={(e) => setPayer(e.target.value)}
                className={`w-full rounded-xl bg-slate-50 p-3 pr-9 text-sm outline-none transition-shadow focus:ring-2 focus:ring-brand-500/20 dark:bg-navy-900 dark:text-slate-100 ${submitted && !payer ? 'ring-2 ring-rose-400' : ''}`}
              >
                <option value="">Chọn người ứng tiền</option>
                {activeMembers.map((m) => (
                  <option key={m.memberId} value={m.memberId}>
                    {m.fullName}
                  </option>
                ))}
              </select>
            </div>
            {isAdmin && (
              <label className="flex cursor-pointer items-center rounded-xl bg-slate-50 p-3 dark:bg-navy-900">
                <input
                  type="checkbox"
                  checked={sendEmail}
                  onChange={(e) => setSendEmail(e.target.checked)}
                  className="h-4 w-4 rounded text-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/60"
                />
                <span className="ml-3 flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-200">
                  <Mail size={16} className="text-brand-500" /> Gửi email thông báo ngay
                </span>
              </label>
            )}
          </div>

          <div className="space-y-3">
            {selectedMembers.length > 0 && Number(amount) > 0 && (
              <div
                className={`rounded-2xl border p-4 ${mismatch ? 'border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/10' : 'border-brand-100 bg-brand-50 dark:border-brand-500/20 dark:bg-brand-500/10'}`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-xs font-medium ${mismatch ? 'text-rose-700 dark:text-rose-300' : 'text-brand-700 dark:text-brand-300'}`}
                  >
                    {splitMode === 1 ? 'Mỗi người trả:' : 'Đã chia:'}
                  </span>
                  <span
                    className={`text-lg font-bold ${mismatch ? 'text-rose-700 dark:text-rose-300' : 'text-brand-700 dark:text-brand-300'}`}
                  >
                    {splitMode === 1
                      ? `${perPersonEqual().toLocaleString()} đ`
                      : `${allocated.toLocaleString()} / ${target.toLocaleString()} đ`}
                  </span>
                </div>
                {mismatch && (
                  <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    Tổng chia chưa khớp số tiền bill (lệch {(allocated - target).toLocaleString()} đ).
                  </p>
                )}
              </div>
            )}

            <button
              disabled={loading}
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 py-4 font-bold text-white shadow-lg shadow-brand-200 transition-all hover:bg-brand-700 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-70 dark:shadow-brand-900/50"
            >
              {loading && <Loader2 size={18} className="animate-spin" />}
              {loading ? 'Đang xử lý...' : 'Xác nhận tạo Bill'}
            </button>
          </div>
        </div>

        {/* Right column: member picker. Matches the left column's height, scrolls inside. */}
        <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm dark:border-navy-700 dark:bg-navy-800 lg:flex lg:flex-col">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-400">
              Thành viên ({selectedMembers.length})
            </span>
            <div className="flex rounded-lg bg-slate-100 p-1 text-[11px] font-bold dark:bg-navy-900">
              <button
                type="button"
                onClick={() => setSplitMode(1)}
                className={`rounded-md px-3 py-1.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${splitMode === 1 ? 'bg-white text-brand-600 shadow-sm dark:bg-navy-700 dark:text-brand-400' : 'text-slate-400'}`}
              >
                Chia đều
              </button>
              <button
                type="button"
                onClick={() => setSplitMode(2)}
                className={`rounded-md px-3 py-1.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${splitMode === 2 ? 'bg-white text-brand-600 shadow-sm dark:bg-navy-700 dark:text-brand-400' : 'text-slate-400'}`}
              >
                Tùy chỉnh
              </button>
            </div>
          </div>

          <div className="relative mb-2">
            <label htmlFor="member-search" className="sr-only">
              Tìm thành viên
            </label>
            <input
              id="member-search"
              type="text"
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              placeholder="Tìm thành viên..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2 pl-8 text-xs outline-none focus:border-brand-500 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-100"
            />
            <Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" />
          </div>

          <div
            onClick={selectAll}
            className="mb-1 flex cursor-pointer items-center rounded-lg p-2 hover:bg-slate-50 dark:hover:bg-navy-700"
          >
            <div
              className={`flex h-4 w-4 items-center justify-center rounded border ${allVisibleSelected ? 'border-brand-600 bg-brand-600' : 'border-slate-300 dark:border-navy-600'}`}
            >
              {allVisibleSelected && <CheckCircle size={12} className="text-white" />}
            </div>
            <span className="ml-3 text-sm font-bold text-slate-700 dark:text-slate-200">
              Chọn tất cả {memberSearch ? '(đang lọc)' : ''}
            </span>
          </div>

          <div className="my-2 h-px bg-slate-100 dark:bg-navy-700" />

          <div className="max-h-72 overflow-y-auto pr-1 lg:relative lg:max-h-none lg:min-h-0 lg:flex-1 lg:overflow-hidden lg:pr-0">
            <div className="space-y-1 lg:absolute lg:inset-0 lg:overflow-y-auto lg:pr-1">
              {filteredMembers.map((m) => (
                <label
                  key={m.memberId}
                  className="flex cursor-pointer items-center justify-between rounded-lg p-2 hover:bg-slate-50 dark:hover:bg-navy-700"
                >
                  <div className="flex flex-1 items-center">
                    <input
                      type="checkbox"
                      checked={selectedMembers.includes(m.memberId)}
                      onChange={() => toggleMember(m.memberId)}
                      className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                    />
                    <span className="ml-3 text-sm font-medium text-slate-700 dark:text-slate-200">{m.fullName}</span>
                  </div>
                  {splitMode === 2 && selectedMembers.includes(m.memberId) && (
                    <input
                      type="number"
                      placeholder="0"
                      value={customAmounts[m.memberId] ?? ''}
                      onChange={(e) =>
                        setCustomAmounts((prev) => ({ ...prev, [m.memberId]: e.target.value }))
                      }
                      className="ml-2 w-20 rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-right text-xs outline-none focus:border-brand-500 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-100 sm:w-24"
                      onClick={(e) => e.stopPropagation()}
                    />
                  )}
                </label>
              ))}
              {filteredMembers.length === 0 && (
                <p className="py-2 text-center text-xs text-slate-400">Không tìm thấy</p>
              )}
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
