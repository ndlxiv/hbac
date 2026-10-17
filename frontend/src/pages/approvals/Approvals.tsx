import { friendlyError, type BillStatus } from '@hbac/contract';
import { CheckCircle, ClipboardCheck, HandCoins, Loader2, MessageSquareWarning, Paperclip, Tag, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BillDetailModal } from '../bills/BillDetailModal';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import {
  useAllPendingPayments, useApproveBill, useMyCreatedBills, usePendingBills, usePendingPayments,
  useReimbursements, useRejectBill, useReviewPayment, useSettlePayment, useUnsettledShares,
} from '../../services/queries';
import { ReimbursementsPanel } from './ReimbursementsPanel';
import * as ui from '../../components/ui/styles';
import { PageHeader } from '../../components/ui/PageHeader';
import { Tabs, type TabItem } from '../../components/ui/Tabs';
import { dayVN } from '../../lib/format';

const STATUS_BADGE: Record<BillStatus, { label: string; cls: string }> = {
  PENDING_APPROVAL: { label: 'Chờ duyệt', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  REJECTED: { label: 'Đã từ chối', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' },
  DONE: { label: 'Hoàn tất', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  OPEN: { label: 'Đã duyệt', cls: 'bg-brand-100 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300' },
  CANCELLED: { label: 'Đã huỷ', cls: 'bg-slate-200 text-slate-600 dark:bg-navy-700 dark:text-slate-300' },
};

/** A reimbursement in its own words: approved means the club still owes it. */
const REIMBURSE_BADGE: Partial<Record<BillStatus, { label: string; cls: string }>> = {
  OPEN: { label: 'Chờ hoàn', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  DONE: { label: 'Đã hoàn', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
};

const REIMBURSE_TAG = (
  <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2 py-0.5 text-xs font-bold uppercase text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
    <HandCoins size={11} /> Hoàn ứng
  </span>
);

type ApprovalTab = 'payments' | 'bills' | 'refunds' | 'unsettled' | 'others' | 'mine';

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500 dark:text-slate-400 dark:border-navy-700">{children}</p>
  );
}

export function Approvals() {
  const { can } = useAuth();
  const approver = can('bills.approve');
  const handleAuthError = useAuthGuard();
  const toast = useToast();
  const confirm = useConfirm();

  // Each list is its own query, so the member view simply never issues the
  // admin-only requests — rather than the component branching around them.
  const bills = usePendingBills();
  const payments = usePendingPayments();
  const allPayments = useAllPendingPayments();
  const unsettled = useUnsettledShares();
  const createdBills = useMyCreatedBills();

  const approveBillMut = useApproveBill();
  const rejectBillMut = useRejectBill();
  const reviewPaymentMut = useReviewPayment();

  const loading = payments.isPending || createdBills.isPending || (approver && bills.isPending);

  const [billBusy, setBillBusy] = useState<string | null>(null);
  const [payBusy, setPayBusy] = useState<string | null>(null);
  const [settleBusy, setSettleBusy] = useState<string | null>(null);
  const [openBillId, setOpenBillId] = useState<number | null>(null);
  // Notification links point here with ?bill=12: open that bill.
  const [params, setParams] = useSearchParams();
  const refunds = useReimbursements();
  const [opening, setOpening] = useState<ApprovalTab | null>(null);
  const pick = (k: ApprovalTab) => {
    const next = new URLSearchParams(params);
    next.set('tab', k);
    next.delete('bill');
    setParams(next, { replace: true });
  };
  useEffect(() => {
    const id = Number(params.get('bill'));
    if (id) setOpenBillId(id);
  }, [params]);
  const settleMut = useSettlePayment();
  const ready = !payments.isPending && !createdBills.isPending && !unsettled.isPending && (!approver || (!bills.isPending && !refunds.isPending && !allPayments.isPending));
  useEffect(() => {
    if (!ready || opening) return;
    const work: Array<[ApprovalTab, number]> = [
      // What the red dot counts first, then money still owed to the viewer.
      ['payments', payments.data?.length ?? 0],
      ...(approver ? ([['bills', bills.data?.length ?? 0], ['refunds', refunds.data?.length ?? 0]] as Array<[ApprovalTab, number]>) : []),
      ['unsettled', unsettled.data?.length ?? 0],
    ];
    setOpening(work.find(([, n]) => n > 0)?.[0] ?? 'payments');
  }, [ready, opening, approver, payments.data, bills.data, refunds.data, unsettled.data]);

  const handleBill = async (billId: string, approve: boolean, what = '') => {
    let reason: string | undefined;
    if (approve) {
      const ok = await confirm(
        `Duyệt Bill #${billId}${what ? ` (${what})` : ''}? Bill có hiệu lực, tiền được chia và mọi người trên bill nhận thông báo.`,
        { title: 'Duyệt bill', confirmText: 'Duyệt' },
      );
      if (!ok) return;
    } else {
      const entered = await confirm(
        `Từ chối Bill #${billId}${what ? ` (${what})` : ''}? Người tạo nhận email kèm lý do, và bill rời khỏi danh sách chờ.`,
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
      if (approve) await approveBillMut.mutateAsync(Number(billId));
      else await rejectBillMut.mutateAsync({ billId: Number(billId), reason: reason ?? '' });
      toast.success(approve ? 'Đã duyệt & gửi thông báo!' : 'Đã từ chối bill.');
    } catch (e) {
      if (!handleAuthError(e)) toast.error('Lỗi: ' + friendlyError(e));
    } finally {
      setBillBusy(null);
    }
  };

  const handlePayment = async (billId: number, memberId: string, approve: boolean, who: string, amount: number) => {
    // Money changes hands either way: asked first, saying who, how much and which bill (17/10/2026).
    const money = `${amount.toLocaleString('vi-VN')}đ`;
    const ok = await confirm(
      approve
        ? `Xác nhận ${who} đã chuyển ${money} cho bill #${billId}? Khoản này được ghi là đã trả.`
        : `Từ chối khoản ${money} ${who} báo đã chuyển cho bill #${billId}? Khoản này trở lại chưa trả, ${who} cần báo chuyển lại.`,
      approve ? { title: 'Duyệt thanh toán', confirmText: 'Duyệt' } : { title: 'Từ chối thanh toán', danger: true, confirmText: 'Từ chối' },
    );
    if (!ok) return;
    const key = `${billId}:${memberId}`;
    setPayBusy(key);
    try {
      await reviewPaymentMut.mutateAsync({ billId, memberId, approve });
      toast.success(approve ? 'Đã duyệt thanh toán!' : 'Đã từ chối.');
    } catch (e) {
      if (!handleAuthError(e)) toast.error('Lỗi: ' + friendlyError(e));
    } finally {
      setPayBusy(null);
    }
  };

  const handleSettle = async (billId: number, memberId: string, memberName: string, amount: number) => {
    const ok = await confirm(
      `Xác nhận đã nhận ${amount.toLocaleString('vi-VN')}đ từ ${memberName} cho bill #${billId}?`,
      { title: 'Đã nhận tiền', confirmText: 'Đã nhận' },
    );
    if (!ok) return;
    const key = `${billId}:${memberId}`;
    setSettleBusy(key);
    try {
      await settleMut.mutateAsync({ billId, memberId, settled: true });
      toast.success('Đã ghi nhận thanh toán');
    } catch (e) {
      if (!handleAuthError(e)) toast.error('Lỗi: ' + friendlyError(e));
    } finally {
      setSettleBusy(null);
    }
  };

  // Without a tab in the address, wait for every list so the opening tab is chosen once.
  if (loading || (!params.get('tab') && !opening)) {
    return (
      <div className={`${ui.page.manage} animate-pulse space-y-3`}>
        <div className="h-24 rounded-2xl bg-slate-200 dark:bg-navy-800" />
        <div className="h-24 rounded-2xl bg-slate-200 dark:bg-navy-800" />
      </div>
    );
  }

  const paymentList = payments.data ?? [];
  // Oversight only. Excludes the ones already actionable above, so the admin
  // does not see the same row twice.
  const othersPending = (allPayments.data ?? []).filter(
    (p) => !paymentList.some((mine) => mine.billId === p.billId && mine.memberId === p.memberId),
  );
  const billList = bills.data ?? [];
  const createdList = createdBills.data ?? [];
  const unsettledList = unsettled.data ?? [];
  const refundCount = refunds.data?.length ?? 0;

  // One tab per kind of work (Plan AW), each with its count, the most used first
  // (production, 02/10/2026: 422 shares to confirm for 15 bills, no reimbursement yet);
  // "Chờ người khác" is only to watch, so last. A red dot marks the work waiting on
  // the viewer, the very counts the menu's dot adds up (AppLayout's badgeFor).
  const tabs: Array<TabItem<ApprovalTab>> = [
    { key: 'payments', label: 'Thanh toán chờ duyệt', short: 'Thanh toán', count: paymentList.length, alert: true },
    { key: 'unsettled', label: 'Chưa thu', count: unsettledList.length },
    ...(approver ? [{ key: 'bills' as const, label: 'Bill chờ duyệt', short: 'Bill', count: billList.length, alert: true }] : []),
    { key: 'mine', label: 'Bill tôi tạo', short: 'Của tôi', count: createdList.length },
    ...(approver ? [
      { key: 'refunds' as const, label: 'Quỹ cần hoàn', short: 'Hoàn quỹ', count: refundCount, alert: true },
      { key: 'others' as const, label: 'Chờ người khác', short: 'Người khác', count: othersPending.length },
    ] : []),
  ];
  const asked = tabs.find((t) => t.key === params.get('tab'))?.key;
  // Without a choice in the address, the first tab with work in it, picked once:
  // approving the last item must not make the screen jump to another tab.
  const tab: ApprovalTab = asked ?? opening ?? 'payments';

  return (
    <div className={`${ui.page.manage} ${ui.stack}`} data-testid="approvals-page">
      <PageHeader icon={ClipboardCheck} title="Duyệt" />
      <Tabs label="Mục duyệt" items={tabs} value={tab} onChange={pick} />

      {tab === 'payments' && (
      <div className="space-y-3" data-testid="approvals-payments">
        <p className="text-xs text-slate-500 dark:text-slate-400">Thành viên báo đã chuyển tiền vào tài khoản của bạn: kiểm tra rồi duyệt.</p>
        {paymentList.length === 0 && (
          <Empty>Không có khoản nào chờ bạn duyệt</Empty>
        )}
        {paymentList.map((p) => {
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
                  <span className="font-bold text-brand-700 dark:text-brand-400">
                    {p.amount.toLocaleString()}đ
                  </span>
                </p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  #{p.billId} · {p.description}
                </p>
              </div>
              <div className="flex shrink-0 gap-1.5">
                <button
                  onClick={() => void handlePayment(p.billId, p.memberId, false, p.memberName, p.amount)}
                  disabled={busy}
                  className="flex min-h-[40px] items-center gap-1 rounded-lg bg-rose-100 px-3 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-200 disabled:opacity-50 dark:bg-rose-500/15 dark:text-rose-300"
                >
                  <XCircle size={15} /> Từ chối
                </button>
                <button
                  onClick={() => void handlePayment(p.billId, p.memberId, true, p.memberName, p.amount)}
                  disabled={busy}
                  className="flex min-h-[40px] items-center gap-1 rounded-lg bg-emerald-700 px-3 text-xs font-bold text-white transition-colors hover:bg-emerald-800 disabled:opacity-50"
                >
                  {busy ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle size={15} />} Duyệt
                </button>
              </div>
            </div>
          );
        })}
      </div>
      )}

      {/* Everything still owed on bills I paid for — including shares nobody
          has claimed yet, which had no home on this screen before. */}
      {tab === 'unsettled' && (
        <div className="space-y-3" data-testid="approvals-unsettled">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Chưa thu trên bill bạn ứng tiền. Dùng khi người ta trả tiền mặt hoặc không dùng app: bạn tự xác nhận đã nhận được tiền.
          </p>
          {unsettledList.length === 0 && <Empty>Không còn ai nợ trên bill của bạn</Empty>}
          {unsettledList.map((u) => {
            const key = `${u.billId}:${u.memberId}`;
            const busy = settleBusy === key;
            return (
              <div
                key={key}
                className="flex items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-white p-3 shadow-sm dark:border-navy-700 dark:bg-navy-800"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-700 dark:text-slate-100">
                    {u.memberName}{' '}
                    <span className="font-bold text-brand-700 dark:text-brand-400">
                      {u.amount.toLocaleString('vi-VN')}đ
                    </span>
                    {u.paidStatus === 'PENDING' && (
                      <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold uppercase text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                        Đã báo chuyển
                      </span>
                    )}
                  </p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    #{u.billId} · {u.description}
                    {u.daysOverdue > 0 && ` · ${u.daysOverdue} ngày`}
                  </p>
                </div>
                <button
                  onClick={() => void handleSettle(u.billId, u.memberId, u.memberName, u.amount)}
                  disabled={busy}
                  className="flex min-h-[40px] shrink-0 items-center gap-1 rounded-lg bg-emerald-700 px-3 text-xs font-bold text-white transition-colors hover:bg-emerald-800 disabled:opacity-50"
                >
                  {busy ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle size={15} />} Đã nhận tiền
                </button>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'others' && (
        <div className="space-y-3" data-testid="approvals-others">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Chỉ để theo dõi. Tiền vào tài khoản của người ứng nên chỉ họ xác nhận được.
          </p>
          {othersPending.length === 0 && <Empty>Không có khoản nào chờ người khác duyệt</Empty>}
          {othersPending.map((p) => (
            <div
              key={`${p.billId}:${p.memberId}`}
              className="flex items-center justify-between gap-2 rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 p-3 dark:border-navy-700 dark:bg-navy-900/40"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-600 dark:text-slate-300">
                  {p.memberName}{' '}
                  <span className="font-bold text-slate-500 dark:text-slate-400">
                    {p.amount.toLocaleString('vi-VN')}đ
                  </span>
                </p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  #{p.billId} · {p.description} · Chờ {p.payerName} duyệt
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                Chờ duyệt
              </span>
            </div>
          ))}
        </div>
      )}

      {tab === 'bills' && (
        <div className="space-y-3" data-testid="approvals-bills">
          {billList.length === 0 && (
            <Empty>Không có bill nào chờ duyệt</Empty>
          )}
          {billList.map((b) => {
            const busyA = billBusy === b.billId + ':a';
            const busyR = billBusy === b.billId + ':r';
            const busy = busyA || busyR;
            return (
              <div
                key={b.billId}
                className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800"
              >
                {/* The decision sits beside what it is about, at the card's right, under the amount
                    (17/10/2026); on a phone the amount and the two buttons share the last row. */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                  <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                        #{b.billId} · {b.description}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {dayVN(b.date)} · Người ứng:{' '}
                        <span className="font-semibold text-slate-600 dark:text-slate-300">{b.payerName}</span> ·
                        Người tạo: {b.createdByName}
                      </p>
                  {(b.kind === 'reimburse' || b.tag || b.attachmentCount > 0) && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      {b.kind === 'reimburse' && REIMBURSE_TAG}
                      {b.tag && (
                        <span className="inline-flex items-center gap-1">
                          <Tag size={11} /> {b.tag.name}
                        </span>
                      )}
                      <button type="button" onClick={() => setOpenBillId(Number(b.billId))} className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline dark:text-brand-400">
                        <Paperclip size={11} /> {b.attachmentCount > 0 ? `Xem ${b.attachmentCount} minh chứng` : 'Xem chi tiết'}
                      </button>
                    </div>
                  )}
                  {b.kind === 'reimburse' && (
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                      Quỹ CLB hoàn cho <strong>{b.payerName}</strong> toàn bộ số tiền.
                    </p>
                  )}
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
                  </div>
                  <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end">
                    <span className="font-bold text-brand-700 dark:text-brand-400">
                      {b.total.toLocaleString()} đ
                    </span>
                    <div className="flex gap-2">
                      <button
                        onClick={() => void handleBill(b.billId, false, `${b.description}, ${b.total.toLocaleString('vi-VN')}đ`)}
                        disabled={busy}
                        className={`${ui.button.dangerSoft} sm:min-h-9 sm:px-3`}
                      >
                        {busyR ? <Loader2 size={16} className="animate-spin" /> : <XCircle size={16} />} Từ chối
                      </button>
                      <button
                        onClick={() => void handleBill(b.billId, true, `${b.description}, ${b.total.toLocaleString('vi-VN')}đ`)}
                        disabled={busy}
                        className={`${ui.button.success} sm:min-h-9 sm:px-3`}
                      >
                        {busyA ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle size={16} />} Duyệt
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'refunds' && <ReimbursementsPanel onOpen={setOpenBillId} />}

      {tab === 'mine' && (
      <div className="space-y-3" data-testid="approvals-mine">
        {createdList.length === 0 && (
          <Empty>Bạn chưa tạo bill nào</Empty>
        )}
        {createdList.map((b) => {
          const st = (b.kind === 'reimburse' ? REIMBURSE_BADGE[b.status] : undefined) ?? STATUS_BADGE[b.status] ?? STATUS_BADGE.OPEN;
          return (
            <div
              key={b.billId}
              role="button"
              tabIndex={0}
              onClick={() => setOpenBillId(Number(b.billId))}
              onKeyDown={(e) => e.key === 'Enter' && setOpenBillId(Number(b.billId))}
              className="cursor-pointer rounded-2xl border border-slate-100 bg-white p-3 shadow-sm transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 dark:border-navy-700 dark:bg-navy-800"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-100">
                    <span className="truncate">#{b.billId} · {b.description}</span>
                    {b.kind === 'reimburse' && REIMBURSE_TAG}
                  </p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {dayVN(b.date)} ·{' '}
                    <span className="font-semibold text-brand-700 dark:text-brand-400">
                      {b.total.toLocaleString()} đ
                    </span>
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold uppercase tracking-wide ${st.cls}`}
                >
                  {st.label}
                </span>
              </div>

              {b.rejectionReason && (
                <div className="mt-2 flex items-start gap-2 rounded-xl border-l-4 border-rose-400 bg-rose-50 px-3 py-2 dark:border-rose-500/60 dark:bg-rose-500/10">
                  <MessageSquareWarning size={14} className="mt-0.5 shrink-0 text-rose-600 dark:text-rose-400" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide text-rose-600 dark:text-rose-400">
                      Lý do từ chối
                    </p>
                    <p className="break-words text-xs text-slate-600 dark:text-slate-300">{b.rejectionReason}</p>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      )}

      {openBillId !== null && <BillDetailModal billId={openBillId} onClose={() => setOpenBillId(null)} />}
    </div>
  );
}
