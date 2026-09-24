import {
  friendlyError, type BillStatus, type MyCreatedBill, type PendingBill, type PendingPayment,
} from '@hbac/contract';
import { CheckCircle, ClipboardCheck, Loader2, XCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { getApi } from '../../api';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';

const STATUS_BADGE: Record<BillStatus, { label: string; cls: string }> = {
  PENDING_APPROVAL: { label: 'Chờ duyệt', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  REJECTED: { label: 'Đã từ chối', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' },
  DONE: { label: 'Hoàn tất', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  OPEN: { label: 'Đã duyệt', cls: 'bg-brand-100 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300' },
};

export function Approvals() {
  const { token, isAdmin } = useAuth();
  const handleAuthError = useAuthGuard();
  const toast = useToast();
  const confirm = useConfirm();
  const api = getApi();

  const [bills, setBills] = useState<PendingBill[]>([]);
  const [payments, setPayments] = useState<PendingPayment[]>([]);
  const [createdBills, setCreatedBills] = useState<MyCreatedBill[]>([]);
  const [loading, setLoading] = useState(true);
  const [billBusy, setBillBusy] = useState<string | null>(null);
  const [payBusy, setPayBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const t = token ?? '';
      if (isAdmin) {
        // Admin: approve new bills, plus override on every pending payment club-wide.
        const [b, p, mine] = await Promise.all([
          api.getPendingBills(t),
          api.getAllPendingPayments(t),
          api.getMyCreatedBills(t),
        ]);
        setBills(b ?? []);
        setPayments(p ?? []);
        setCreatedBills(mine ?? []);
      } else {
        // Member: only payments on bills they own. getPendingBills and
        // getAllPendingPayments are admin-only, so calling them here would
        // 403 — and would leak other people's bills if it did not.
        const [p, mine] = await Promise.all([
          api.getPendingPaymentsForOwner(t),
          api.getMyCreatedBills(t),
        ]);
        setBills([]);
        setPayments(p ?? []);
        setCreatedBills(mine ?? []);
      }
    } catch (e) {
      if (!handleAuthError(e)) toast.error('Lỗi tải dữ liệu: ' + friendlyError(e));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, isAdmin]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleBill = async (billId: string, approve: boolean) => {
    let reason: string | undefined;
    if (approve) {
      const ok = await confirm(
        `Duyệt & kích hoạt Bill #${billId}? Hệ thống sẽ chia tiền và gửi thông báo.`,
        { title: 'Duyệt bill' },
      );
      if (!ok) return;
    } else {
      const entered = await confirm(
        `Từ chối Bill #${billId}? Người tạo sẽ nhận email kèm lý do, và bill sẽ bị xoá khỏi danh sách chờ.`,
        {
          title: 'Từ chối bill', danger: true, confirmText: 'Từ chối',
          withInput: true, inputLabel: 'Lý do từ chối',
          inputPlaceholder: 'VD: Trùng bill / sai số tiền...', inputRequired: true,
        },
      );
      if (entered == null) return; // cancelled
      reason = String(entered);
    }
    // Keyed per ACTION so the spinner lands on the button that was pressed.
    setBillBusy(billId + (approve ? ':a' : ':r'));
    try {
      if (approve) await api.approveBill(token ?? '', Number(billId));
      else await api.rejectBill(token ?? '', Number(billId), reason ?? '');
      toast.success(approve ? 'Đã duyệt & gửi thông báo!' : 'Đã từ chối bill.');
      await load();
    } catch (e) {
      if (!handleAuthError(e)) toast.error('Lỗi: ' + friendlyError(e));
    } finally {
      setBillBusy(null);
    }
  };

  const handlePayment = async (billId: number, memberId: string, approve: boolean) => {
    const key = `${billId}:${memberId}`;
    setPayBusy(key);
    try {
      await api.reviewPayment(token ?? '', billId, memberId, approve);
      toast.success(approve ? 'Đã duyệt thanh toán!' : 'Đã từ chối.');
      await load();
    } catch (e) {
      if (!handleAuthError(e)) toast.error('Lỗi: ' + friendlyError(e));
    } finally {
      setPayBusy(null);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl animate-pulse space-y-3">
        <div className="h-24 rounded-2xl bg-slate-200 dark:bg-navy-800" />
        <div className="h-24 rounded-2xl bg-slate-200 dark:bg-navy-800" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800 dark:text-slate-100">
        <ClipboardCheck size={20} className="text-brand-600 dark:text-brand-400" /> Duyệt
      </h2>

      <div className="space-y-3">
        <h3 className="text-sm font-bold text-slate-600 dark:text-slate-200">
          {isAdmin ? 'Thanh toán chờ duyệt' : 'Thanh toán chờ bạn duyệt'} ({payments.length})
        </h3>
        {payments.length === 0 && (
          <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400 dark:border-navy-700">
            {isAdmin ? 'Không có khoản nào chờ duyệt' : 'Không có khoản nào chờ bạn duyệt'}
          </p>
        )}
        {payments.map((p) => {
          const key = `${p.billId}:${p.memberId}`;
          const busy = payBusy === key;
          return (
            <div
              key={key}
              className="flex items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-white p-3 shadow-sm dark:border-navy-700 dark:bg-navy-800"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-700 dark:text-slate-100">
                  {p.memberName}{' '}
                  <span className="font-bold text-brand-600 dark:text-brand-400">
                    {p.amount.toLocaleString()}đ
                  </span>
                </p>
                <p className="truncate text-xs text-slate-400">
                  #{p.billId} · {p.description}
                  {isAdmin && <> · Chủ bill: {p.payerName}</>}
                </p>
              </div>
              <div className="flex shrink-0 gap-1.5">
                <button
                  onClick={() => void handlePayment(p.billId, p.memberId, false)}
                  disabled={busy}
                  className="flex min-h-[40px] items-center gap-1 rounded-lg bg-rose-100 px-3 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-200 disabled:opacity-50 dark:bg-rose-500/15 dark:text-rose-300"
                >
                  <XCircle size={15} /> Từ chối
                </button>
                <button
                  onClick={() => void handlePayment(p.billId, p.memberId, true)}
                  disabled={busy}
                  className="flex min-h-[40px] items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
                >
                  {busy ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle size={15} />} Duyệt
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {isAdmin && (
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-slate-600 dark:text-slate-200">Bill chờ duyệt ({bills.length})</h3>
          {bills.length === 0 && (
            <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400 dark:border-navy-700">
              Không có bill nào chờ duyệt
            </p>
          )}
          {bills.map((b) => {
            const busyA = billBusy === b.billId + ':a';
            const busyR = billBusy === b.billId + ':r';
            const busy = busyA || busyR;
            return (
              <div
                key={b.billId}
                className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      #{b.billId} · {b.description}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {b.date} · Người ứng:{' '}
                      <span className="font-semibold text-slate-600 dark:text-slate-300">{b.payerName}</span> ·
                      Người tạo: {b.createdByName}
                    </p>
                  </div>
                  <span className="shrink-0 font-bold text-brand-600 dark:text-brand-400">
                    {b.total.toLocaleString()} đ
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {b.members.map((m, i) => (
                    <span
                      key={`${b.billId}-${i}`}
                      className="rounded-lg bg-slate-50 px-2 py-1 text-xs text-slate-600 dark:bg-navy-900 dark:text-slate-300"
                    >
                      {m.name}: <span className="font-semibold">{m.amount.toLocaleString()}đ</span>
                    </span>
                  ))}
                </div>
                <div className="mt-3 flex gap-2">
                  <button
                    onClick={() => void handleBill(b.billId, false)}
                    disabled={busy}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 py-2.5 text-sm font-bold text-white transition-colors hover:bg-rose-700 disabled:opacity-60"
                  >
                    {busyR ? <Loader2 size={16} className="animate-spin" /> : <XCircle size={16} />} Từ chối
                  </button>
                  <button
                    onClick={() => void handleBill(b.billId, true)}
                    disabled={busy}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {busyA ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle size={16} />} Duyệt
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="space-y-3">
        <h3 className="text-sm font-bold text-slate-600 dark:text-slate-200">
          Bill bạn tạo ({createdBills.length})
        </h3>
        {createdBills.length === 0 && (
          <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400 dark:border-navy-700">
            Bạn chưa tạo bill nào
          </p>
        )}
        {createdBills.map((b) => {
          const st = STATUS_BADGE[b.status] ?? STATUS_BADGE.OPEN;
          return (
            <div
              key={b.billId}
              className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white p-3 shadow-sm dark:border-navy-700 dark:bg-navy-800"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-700 dark:text-slate-100">
                  #{b.billId} · {b.description}
                </p>
                <p className="truncate text-xs text-slate-400">
                  {b.date} ·{' '}
                  <span className="font-semibold text-brand-600 dark:text-brand-400">
                    {b.total.toLocaleString()} đ
                  </span>
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${st.cls}`}
              >
                {st.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
