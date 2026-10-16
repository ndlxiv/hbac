import { friendlyError } from '@hbac/contract';
import { CheckCircle, ChevronRight, Clock, Copy, GraduationCap, Inbox, Landmark, Loader2, Mail, ShieldCheck, User } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { paths } from '../../routes/paths';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { copyToClipboard } from '../../lib/format';
import { useAppData, useConfirmPayment, useMyDebts } from '../../services/queries';
import * as ui from '../../components/ui/styles';

type View = 'unpaid' | 'history';

export function Portal() {
  const { member } = useAuth();
  const handleAuthError = useAuthGuard();
  const toast = useToast();
  const confirm = useConfirm();

  const { data: debts, isPending: loading, refetch } = useMyDebts();
  const { data: appData } = useAppData();
  const settings = appData?.settings ?? null;
  const confirmPayment = useConfirmPayment();

  const [view, setView] = useState<View>('unpaid');
  const [confirmingId, setConfirmingId] = useState<number | null>(null);

  /**
   * Same overdue threshold the backend uses, so the "Quá hạn" badge agrees with
   * the reminder emails. Number.isFinite rather than `||` so a configured 0 is
   * honoured instead of falling back to 3.
   */
  const rawThreshold = Number(settings?.configs?.find((c) => c.key === 'REMINDER_DAYS_THRESHOLD')?.value);
  const overdueThreshold = Number.isFinite(rawThreshold) ? rawThreshold : 3;

  const overdueCount = useMemo(
    () => (debts?.debts ?? []).filter((d) => d.daysOverdue > overdueThreshold).length,
    [debts, overdueThreshold],
  );

  /**
   * Deep link (?bill=<id>) from an email or a notification: once debts load,
   * switch to the view that actually contains the bill, then scroll to it and
   * flash a ring. One-shot per bill id — dlDoneRef stops it re-firing when the
   * user changes view, and resets when a new id arrives (a notification
   * clicked while already on this screen).
   */
  const [searchParams] = useSearchParams();
  const dlBill = searchParams.get('bill');
  const [dlHighlight, setDlHighlight] = useState<string | null>(null);
  const dlDoneRef = useRef(false);
  useEffect(() => {
    dlDoneRef.current = false;
  }, [dlBill]);

  useEffect(() => {
    if (!dlBill || loading || !debts || dlDoneRef.current) return;
    const inUnpaid = debts.debts.some((d) => String(d.billId) === String(dlBill));
    const inPaid = debts.paidHistory.some((d) => String(d.billId) === String(dlBill));
    const targetView: View | null = inUnpaid ? 'unpaid' : inPaid ? 'history' : null;
    if (!targetView) {
      dlDoneRef.current = true; // bill is not this member's — ignore the link
      return;
    }
    if (view !== targetView) {
      setView(targetView); // switch first; the effect re-runs against the new view
      return;
    }
    const el = document.getElementById('portal-bill-' + dlBill);
    if (!el) return;
    dlDoneRef.current = true;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setDlHighlight(String(dlBill));
    setTimeout(() => setDlHighlight(null), 2800);
  }, [dlBill, loading, debts, view]);

  const handleConfirm = async (billId: number) => {
    const ok = await confirm(
      `Xác nhận đã chuyển khoản Bill #${billId}? Chủ bill sẽ duyệt để hoàn tất.`,
      { title: 'Xác nhận chuyển khoản' },
    );
    if (!ok) return;
    setConfirmingId(billId);
    try {
      await confirmPayment.mutateAsync(billId);
      toast.success('Đã gửi, chờ duyệt');
    } catch (e) {
      if (!handleAuthError(e)) toast.error('Lỗi xử lý: ' + friendlyError(e));
    } finally {
      setConfirmingId(null);
    }
  };

  const copyText = async (t: string) => {
    if (await copyToClipboard(t)) toast.success('Đã copy nội dung');
    else toast.error('Không copy được');
  };

  // One chip per role; a member with none is shown as plain "Thành viên".
  const roles = member?.roles?.length ? member.roles : [{ id: 0, name: 'Thành viên', isSystem: false }];
  const roleBadge = (
    <span className="inline-flex flex-wrap gap-1">
      {roles.map((r) => (
        <span
          key={r.id}
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${r.isSystem ? 'bg-amber-400/20 text-amber-100' : 'bg-white/15 text-brand-100'}`}
        >
          {r.isSystem ? <ShieldCheck size={11} /> : <User size={11} />} {r.name}
        </span>
      ))}
    </span>
  );

  const hero = (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-navy-800 via-navy-700 to-brand-700 p-5 text-white shadow-lg sm:p-6 md:flex md:items-center md:justify-between md:gap-8">
      <div className="min-w-0">
        <p className="mb-1 text-xs font-medium text-brand-100">Xin chào,</p>
        <h2 className="break-words text-2xl font-bold">{member?.fullName}</h2>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {member?.genName && (
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-brand-100">{member.genName}</span>
          )}
          {member?.status === 'alumni' ? (
            <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-amber-100">Cựu thành viên</span>
          ) : (
            roleBadge
          )}
          {member?.email && (
            <span className="inline-flex items-center gap-1 text-xs text-brand-100/90">
              <Mail size={12} /> {member.email}
            </span>
          )}
        </div>
      </div>
      <div className="mt-6 flex gap-6 md:mt-0 md:shrink-0">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide text-brand-200">Tổng nợ</p>
          <p className="text-xl font-bold">{(debts?.totalDebt ?? 0).toLocaleString()} đ</p>
        </div>
        <div className="w-px bg-white/20" />
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide text-brand-200">Chưa trả</p>
          <p className="text-xl font-bold">{debts?.debts.length ?? 0}</p>
        </div>
        <div className="w-px bg-white/20" />
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide text-brand-200">Quá hạn</p>
          <p className="text-xl font-bold">{overdueCount}</p>
        </div>
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className={`${ui.page.manage} animate-pulse space-y-4`}>
        <div className="h-40 w-full rounded-2xl bg-slate-200 shadow-sm dark:bg-navy-800" />
        <div className="flex h-10 gap-2 sm:max-w-sm">
          <div className="flex-1 rounded-xl bg-slate-200 dark:bg-navy-800" />
          <div className="flex-1 rounded-xl bg-slate-200 dark:bg-navy-800" />
        </div>
        <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-32 rounded-xl border border-slate-100 bg-white p-4 dark:border-navy-700 dark:bg-navy-800"
            >
              <div className="mb-2 flex items-start justify-between">
                <div className="space-y-2">
                  <div className="h-3 w-10 rounded bg-slate-200 dark:bg-navy-700" />
                  <div className="h-4 w-32 rounded bg-slate-200 dark:bg-navy-700" />
                </div>
                <div className="h-5 w-20 rounded bg-slate-200 dark:bg-navy-700" />
              </div>
              <div className="mt-4 h-8 w-full rounded bg-slate-200 dark:bg-navy-700" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const listItems = (view === 'unpaid' ? debts?.debts : debts?.paidHistory) ?? [];

  return (
    <div className={`${ui.page.manage} space-y-4`}>
      {hero}

      {member?.status === 'alumni' && (
        <div data-testid="alumni-banner" className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <GraduationCap size={20} className="mt-0.5 shrink-0" />
          <p>
            Bạn là cựu thành viên. Bạn vẫn trả được các khoản còn nợ và xác nhận tiền người khác trả cho bạn, nhưng không tạo hoặc tham gia bill mới.
            {(debts?.totalDebt ?? 0) === 0 ? ' Bạn không còn nợ khoản nào.' : ''}
          </p>
        </div>
      )}

      {member?.status === 'active' && !member.bankNumber && (
        <Link
          to={paths.settings}
          data-testid="onboarding-bank"
          className="flex items-center gap-3 rounded-2xl border border-brand-200 bg-brand-50 p-4 text-sm text-brand-800 transition-colors hover:bg-brand-100 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200"
        >
          <Landmark size={20} className="shrink-0" />
          <span className="flex-1">
            <strong>Hoàn thiện hồ sơ:</strong> thêm số tài khoản ngân hàng để mọi người chuyển trả tiền cho bạn khi bạn ứng trước.
          </span>
          <ChevronRight size={18} className="shrink-0" />
        </Link>
      )}

      <div className="flex gap-2 rounded-xl border border-slate-100 bg-white p-1 shadow-sm dark:border-navy-700 dark:bg-navy-800 sm:max-w-sm">
        <button
          onClick={() => setView('unpaid')}
          className={`flex-1 rounded-lg py-2 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${view === 'unpaid' ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-400' : 'text-slate-600 dark:text-slate-300'}`}
        >
          Chưa thanh toán
        </button>
        <button
          onClick={() => setView('history')}
          className={`flex-1 rounded-lg py-2 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${view === 'history' ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-400' : 'text-slate-600 dark:text-slate-300'}`}
        >
          Lịch sử
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {listItems.map((item) => {
          const overdue = item.daysOverdue > overdueThreshold && view === 'unpaid';
          const busy = confirmingId === item.billId;
          return (
            <div
              key={item.billId}
              id={'portal-bill-' + item.billId}
              className={`relative rounded-2xl border-l-4 bg-white p-4 shadow-sm transition-shadow hover:shadow-md dark:bg-navy-800 ${overdue ? 'border-rose-500' : 'border-brand-500'} ${dlHighlight === String(item.billId) ? 'ring-2 ring-brand-500 ring-offset-2 dark:ring-offset-navy-950' : ''}`}
            >
              <div className="mb-2 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">#{item.billId}</span>
                  <p className="break-words text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {item.description}
                  </p>
                </div>
                <span
                  className={`shrink-0 font-bold ${overdue ? 'text-rose-600' : 'text-brand-700 dark:text-brand-400'}`}
                >
                  {item.amount.toLocaleString()} đ
                </span>
              </div>
              <div className="mb-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {item.date}{' '}
                  {overdue && (
                    <span className="ml-1 rounded bg-rose-100 px-1.5 py-0.5 text-xs font-bold text-rose-600 dark:bg-rose-500/20 dark:text-rose-300">
                      Quá hạn
                    </span>
                  )}
                </span>
                {view === 'history' && (
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">
                    Đã trả: {item.paidDate}
                  </span>
                )}
              </div>
              {view === 'unpaid' && (
                <>
                  <div className="my-3 flex flex-col items-center gap-1 rounded-xl border border-slate-100 bg-white p-3 dark:border-navy-700 dark:bg-navy-900">
                    <img
                      src={item.qrUrl}
                      alt="VietQR"
                      className="h-auto w-full max-w-[200px] rounded-lg bg-white object-contain p-1"
                    />
                    <p className="text-xs text-slate-500 dark:text-slate-400">Quét QR bằng app ngân hàng để chuyển</p>
                  </div>
                  <div className="mb-2 mt-2 flex items-center justify-between gap-2 rounded-lg border-t border-slate-100 bg-slate-50 p-2 dark:border-navy-700 dark:bg-navy-900">
                    <span className="min-w-0 truncate font-mono text-xs text-slate-500 dark:text-slate-300">
                      NDCK:{' '}
                      <span className="select-all font-bold text-slate-700 dark:text-slate-100">
                        {item.transferContent}
                      </span>
                    </span>
                    <button
                      onClick={() => void copyText(item.transferContent)}
                      title="Sao chép nội dung"
                      className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-brand-700 transition-colors hover:bg-brand-50 dark:text-brand-400 dark:hover:bg-brand-500/15"
                    >
                      <Copy size={13} /> Copy
                    </button>
                  </div>
                  {item.pending ? (
                    <div className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-50 px-2 py-3 text-xs font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                      <Clock size={16} /> Chờ duyệt
                    </div>
                  ) : (
                    <button
                      disabled={busy}
                      onClick={() => void handleConfirm(item.billId)}
                      className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-2 text-sm font-bold transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
                        busy
                          ? 'cursor-not-allowed bg-slate-100 text-slate-600 dark:text-slate-400 dark:bg-navy-700'
                          : 'bg-brand-700 text-white hover:bg-brand-800'
                      }`}
                    >
                      {busy ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle size={16} />}
                      {busy ? 'Đang xử lý...' : 'Xác nhận đã chuyển khoản'}
                    </button>
                  )}
                </>
              )}
            </div>
          );
        })}
        {listItems.length === 0 && (
          <div className="col-span-full flex flex-col items-center gap-2 py-12 text-slate-500 dark:text-slate-400">
            <Inbox size={32} strokeWidth={1.5} />
            <p className="text-xs">
              {view === 'unpaid' ? 'Không có khoản nợ nào 🎉' : 'Chưa có lịch sử thanh toán'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
