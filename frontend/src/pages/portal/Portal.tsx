import { friendlyError } from '@hbac/contract';
import type { DebtItem } from '@hbac/contract';
import { CheckCircle, ChevronRight, Clock, Copy, GraduationCap, Inbox, Landmark, Loader2, PartyPopper, Plus, QrCode, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { paths } from '../../routes/paths';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { dayVN, copyToClipboard, formatCurrency } from '../../lib/format';
import { useModal } from '../../hooks/use-modal';
import { Avatar } from '../../components/ui/Avatar';
import { useAppData, useAvatarOf, useConfirmPayment, useMyDebts, useUnsettledShares } from '../../services/queries';
import * as ui from '../../components/ui/styles';
import { Tabs } from '../../components/ui/Tabs';

type View = 'unpaid' | 'history';

export function Portal() {
  const { member, isAlumni } = useAuth();
  const handleAuthError = useAuthGuard();
  const toast = useToast();
  const confirm = useConfirm();

  const { data: debts, isPending: loading, refetch } = useMyDebts();
  const { data: appData } = useAppData();
  const settings = appData?.settings ?? null;
  const confirmPayment = useConfirmPayment();
  // Money others owe the member, on bills they fronted (the Approvals "Chưa thu" list).
  const unsettled = useUnsettledShares();
  const avatarOf = useAvatarOf();
  const [qrFor, setQrFor] = useState<DebtItem | null>(null);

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
    // The table from sm, a card on a phone: the one on screen.
    const el = [document.getElementById('portal-bill-' + dlBill), document.getElementById('portal-bill-m-' + dlBill)].find((x) => x?.offsetParent) ?? null;
    if (!el) return;
    dlDoneRef.current = true;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setDlHighlight(String(dlBill));
    setTimeout(() => setDlHighlight(null), 2800);
  }, [dlBill, loading, debts, view]);

  const handleConfirm = async (billId: number) => {
    const ok = await confirm(
      `Xác nhận đã chuyển khoản Bill #${billId}? Chủ bill sẽ duyệt để hoàn tất.`,
      { title: 'Xác nhận chuyển khoản', confirmText: 'Đã chuyển khoản' },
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

  const total = debts?.totalDebt ?? 0;
  const owed = (unsettled.data ?? []);
  const owedTotal = owed.reduce((sum, x) => sum + x.amount, 0);
  const owedPeople = new Set(owed.map((x) => x.memberId)).size;

  // Navy band (canvas, Plan BD): what you owe, large; what others owe you; the one action.
  const hero = (
    <section aria-label="Tóm tắt" className="flex flex-col gap-5 rounded-2xl bg-navy-900 p-5 text-white shadow-sm sm:p-6 md:flex-row md:items-center md:justify-between">
      <div className="min-w-0">
        <p className="text-xs font-bold uppercase tracking-wider text-brand-200">Bạn cần trả</p>
        <p className="mt-1 text-3xl font-extrabold tabular-nums sm:text-4xl">{formatCurrency(total)}</p>
        <p className="mt-1 text-sm text-slate-300">
          {debts?.debts.length ?? 0} khoản{overdueCount > 0 ? ` · ${overdueCount} khoản quá hạn` : ''}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
        <div>
          <p className="text-xs text-slate-300">Người khác nợ bạn</p>
          <p className="text-xl font-bold tabular-nums">{unsettled.isPending ? '…' : formatCurrency(owedTotal)}</p>
        </div>
        {!isAlumni && (
          <Link to={paths.create} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 text-sm font-bold text-navy-900 transition-colors hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 dark:bg-brand-700 dark:text-white dark:hover:bg-brand-800">
            <Plus size={16} aria-hidden /> Tạo bill
          </Link>
        )}
      </div>
    </section>
  );

  if (loading) {
    return (
      <div className={`${ui.page.manage} animate-pulse space-y-5`}>
        <div className="h-36 w-full rounded-2xl bg-slate-200 dark:bg-navy-800" />
        <div className="grid gap-5 min-[1400px]:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="h-72 rounded-2xl bg-slate-200 dark:bg-navy-800" />
          <div className="h-56 rounded-2xl bg-slate-200 dark:bg-navy-800" />
        </div>
      </div>
    );
  }

  const listItems = (view === 'unpaid' ? debts?.debts : debts?.paidHistory) ?? [];

  /** The state of one share, as a chip (canvas: Chưa trả, Quá hạn N ngày, Chờ duyệt, Đã trả). */
  const stateChip = (item: (typeof listItems)[number]) => {
    if (view === 'history') return <span className={chip.ok}>Đã trả{item.paidDate ? ` ${item.paidDate}` : ''}</span>;
    if (item.pending) return <span className={chip.info}><Clock size={12} aria-hidden /> Chờ duyệt</span>;
    if (item.daysOverdue > overdueThreshold) return <span className={chip.err}>Quá hạn {item.daysOverdue} ngày</span>;
    return <span className={chip.warn}>Chưa trả</span>;
  };

  const actions = (item: (typeof listItems)[number], wide = false) => {
    if (view === 'history' || item.pending) return null;
    const busy = confirmingId === item.billId;
    return (
      <div className={`flex gap-2 ${wide ? 'w-full sm:w-auto' : 'justify-end'}`}>
        <button type="button" onClick={() => setQrFor(item)} aria-label={`Mã QR chuyển khoản bill #${item.billId}`} className={`${ui.button.secondarySm} whitespace-nowrap ${wide ? 'flex-1' : ''}`}>
          <QrCode size={15} aria-hidden /> Mã QR
        </button>
        {/* Short in the row; the whole action is in its name and in the question it asks. */}
        <button type="button" disabled={busy} onClick={() => void handleConfirm(item.billId)} aria-label={`Xác nhận đã chuyển khoản bill #${item.billId}`} className={`${ui.button.primarySm} whitespace-nowrap ${wide ? 'flex-[2]' : ''}`}>
          {busy ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <CheckCircle size={15} aria-hidden />}
          {busy ? 'Đang xử lý…' : 'Đã chuyển khoản'}
        </button>
      </div>
    );
  };

  const empty = (
    <div className="flex flex-col items-center gap-2 px-4 py-12 text-slate-500 dark:text-slate-400">
      {view === 'unpaid' ? <PartyPopper size={32} strokeWidth={1.5} aria-hidden /> : <Inbox size={32} strokeWidth={1.5} aria-hidden />}
      <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
        {view === 'unpaid' ? 'Không có khoản nợ nào' : 'Chưa có lịch sử thanh toán'}
      </p>
      {/* An empty list says what one can do next (UX audit, 17/10/2026). */}
      <p className="max-w-xs text-center text-sm">
        {view === 'unpaid' ? 'Khi bạn ứng tiền cho một khoản chung, tạo bill để mọi người chuyển trả.' : 'Các khoản bạn đã trả sẽ hiện ở đây.'}
      </p>
      {view === 'unpaid' && !isAlumni && (
        <Link to={paths.create} className={`${ui.button.secondarySm} mt-1`}>
          Tạo bill
        </Link>
      )}
    </div>
  );

  const ring = (id: number) => (dlHighlight === String(id) ? 'ring-2 ring-inset ring-brand-500' : '');

  return (
    <div className={`${ui.page.manage} space-y-5`}>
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

      <div className="grid items-start gap-5 min-[1400px]:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-labelledby="portal-debts" className={`${ui.card} !p-0 overflow-hidden`}>
          <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 dark:border-navy-700">
            <div>
              <h2 id="portal-debts" className="text-sm font-bold text-slate-800 dark:text-slate-100">Khoản cần trả</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Chuyển xong thì bấm Đã chuyển khoản, người ứng sẽ duyệt</p>
            </div>
            <Tabs
              label="Khoản của tôi"
              items={[
                { key: 'unpaid', label: 'Chưa thanh toán', count: debts?.debts.length },
                { key: 'history', label: 'Lịch sử' },
              ]}
              value={view}
              onChange={setView}
            />
          </div>

          {listItems.length === 0 ? empty : (
            <>
              {/* From lg, a table; narrower, one card per share (the row's two buttons need the width). */}
              <table className="hidden w-full text-sm lg:table">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-bold uppercase tracking-wider text-slate-500 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-400">
                    <th scope="col" className="px-5 py-2.5">Khoản</th>
                    <th scope="col" className="px-3 py-2.5">Trạng thái</th>
                    <th scope="col" className="px-3 py-2.5 text-right">Số tiền</th>
                    {view === 'unpaid' && <th scope="col" className="px-5 py-2.5"><span className="sr-only">Thao tác</span></th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-navy-700">
                  {listItems.map((item) => (
                    <tr key={item.billId} id={'portal-bill-' + item.billId} className={ring(item.billId)}>
                      <td className="px-5 py-3">
                        <p className="font-semibold text-slate-800 dark:text-slate-100">{item.description}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Bill #{item.billId} · người ứng {item.payerName} · {dayVN(item.date)}</p>
                      </td>
                      <td className="px-3 py-3">{stateChip(item)}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-bold tabular-nums text-slate-800 dark:text-slate-100">{formatCurrency(item.amount)}</td>
                      {view === 'unpaid' && <td className="px-5 py-3">{actions(item)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
              <ul className="divide-y divide-slate-100 lg:hidden dark:divide-navy-700">
                {listItems.map((item) => (
                  <li key={item.billId} id={'portal-bill-m-' + item.billId} className={`space-y-3 px-4 py-4 ${ring(item.billId)}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="break-words font-semibold text-slate-800 dark:text-slate-100">{item.description}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Bill #{item.billId} · người ứng {item.payerName} · {dayVN(item.date)}</p>
                      </div>
                      <p className="shrink-0 font-bold tabular-nums text-slate-800 dark:text-slate-100">{formatCurrency(item.amount)}</p>
                    </div>
                    <div>{stateChip(item)}</div>
                    {actions(item, true)}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section aria-labelledby="portal-owed" className={`${ui.card} !p-0 overflow-hidden`}>
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-navy-700">
            <h2 id="portal-owed" className="text-sm font-bold text-slate-800 dark:text-slate-100">Người khác nợ bạn</h2>
            {owedPeople > 0 && <span className={chip.warn}>{owedPeople} người</span>}
          </div>
          {unsettled.isPending ? (
            <p className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400">Đang tải…</p>
          ) : owed.length === 0 ? (
            <p className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400">Không ai còn nợ bạn.</p>
          ) : (
            <>
              <ul className="divide-y divide-slate-100 dark:divide-navy-700">
                {owed.slice(0, 5).map((x) => (
                  <li key={`${x.billId}-${x.memberId}`} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar name={x.memberName} url={avatarOf(x.memberId)} className="h-8 w-8 text-xs" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{x.memberName}</p>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">{x.description}{x.paidStatus === 'PENDING' ? ' · đã báo chuyển' : ''}</p>
                      </div>
                    </div>
                    <span className="shrink-0 text-sm font-bold tabular-nums text-slate-800 dark:text-slate-100">{formatCurrency(x.amount)}</span>
                  </li>
                ))}
              </ul>
              <Link to={`${paths.approvals}?tab=unsettled`} className="-my-0 flex min-h-11 items-center justify-center border-t border-slate-100 text-sm font-semibold text-brand-700 hover:bg-slate-50 dark:border-navy-700 dark:text-brand-300 dark:hover:bg-navy-700">
                {owed.length > 5 ? `Xem cả ${owed.length} khoản ở Duyệt` : 'Mở ở Duyệt'}
              </Link>
            </>
          )}
        </section>
      </div>

      {qrFor && <QrDialog item={qrFor} onClose={() => setQrFor(null)} onCopy={(t) => void copyText(t)} />}
    </div>
  );
}

/** Chips for a share's state, from the shared look (light tint, coloured text, 12px). */
const CHIP = 'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold';
const chip = {
  ok: `${CHIP} bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300`,
  info: `${CHIP} bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-200`,
  warn: `${CHIP} bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300`,
  err: `${CHIP} bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300`,
};

/** The transfer QR of one share, with its content to copy. */
function QrDialog({ item, onClose, onCopy }: { item: DebtItem; onClose: () => void; onCopy: (t: string) => void }) {
  const ref = useModal<HTMLDivElement>(onClose);
  return (
    <div className="overlay-in fixed inset-0 z-[160] flex items-end justify-center bg-navy-950/60 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="qr-title"
        onClick={(e) => e.stopPropagation()}
        className="modal-in w-full max-w-sm rounded-t-3xl bg-white p-5 pb-safe shadow-2xl sm:rounded-3xl dark:bg-navy-800"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="qr-title" className="text-lg font-bold text-slate-800 dark:text-slate-100">Chuyển {formatCurrency(item.amount)}</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">cho {item.payerName} · {item.description}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className={ui.iconButton}>
            <X size={18} aria-hidden />
          </button>
        </div>
        <img src={item.qrUrl} alt={`Mã VietQR chuyển cho ${item.payerName}`} className="mx-auto mt-4 aspect-square w-full max-w-[16rem] rounded-xl bg-white object-contain p-1" />
        <p className="mt-1 text-center text-xs text-slate-500 dark:text-slate-400">Quét bằng app ngân hàng để chuyển</p>
        <div className="mt-4 flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 dark:bg-navy-900">
          <span className="min-w-0 truncate font-mono text-xs text-slate-500 dark:text-slate-300">
            NDCK: <span className="select-all font-bold text-slate-700 dark:text-slate-100">{item.transferContent}</span>
          </span>
          <button type="button" onClick={() => onCopy(item.transferContent)} className="flex min-h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-brand-700 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-500/15">
            <Copy size={13} aria-hidden /> Copy
          </button>
        </div>
      </div>
    </div>
  );
}
