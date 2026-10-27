import { friendlyError } from '@hbac/contract';
import { Check, CheckCheck, CheckCircle, FileText, HandCoins, Info, Loader2, Paperclip, Search, Tag, X, XCircle } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { BillDetailModal } from '../bills/BillDetailModal';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import {
  useAllPendingPayments, useApproveBill, useBillMailSender, usePendingBills, usePendingPayments,
  useAvatarOf, useReimbursements, useRejectBill, useReviewPayment, useSettlePayment, useUnsettledShares,
} from '../../services/queries';
import { Avatar } from '../../components/ui/Avatar';
import { claimedWhen, groupByBill, matchShares } from './approval-groups';
import { isApprovalTab, legacyTabTarget, type ApprovalTab, type TrackWho } from './approval-tabs';
import { FilterPills } from '../../components/ui/FilterPills';
import { MoreMenu } from '../../components/ui/MoreMenu';
import { ReimbursementsPanel } from './ReimbursementsPanel';
import { PagedCards, PagedShares } from './PagedCards';
import * as ui from '../../components/ui/styles';
import { Tabs, type TabItem } from '../../components/ui/Tabs';
import { KIND_LABEL } from '../bills/bill-stage';
import { dayVN, formatCurrency } from '../../lib/format';
import { paths } from '../../routes/paths';

/** A khoản paid out of the fund is drawn apart wherever it shows: a violet edge and its name (Plan BT). */
const REIMBURSE_TAG = (
  <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2 py-0.5 text-xs font-bold text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
    <HandCoins size={11} aria-hidden /> {KIND_LABEL.reimburse}
  </span>
);

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500 dark:text-slate-400 dark:border-navy-700">{children}</p>
  );
}

/**
 * Duyệt after Plan BT: two tabs. "Chờ tôi" is the work waiting on the viewer, in up to three sections
 * (empty ones are left out); "Đang thu" is the work waiting on other people. The list of the khoản
 * a member created moved to Thu/Chi. Every section is shown by a permission, never by a role's name.
 */
export function Approvals() {
  const { can } = useAuth();
  const approver = can('bills.approve');
  const viewAll = can('bills.viewAll');
  const handleAuthError = useAuthGuard();
  const toast = useToast();
  const confirm = useConfirm();
  // Two searches, one per place they apply, so words typed in one do not quietly filter the other.
  const [qPay, setQPay] = useState('');
  const [q, setQ] = useState('');
  const [bulkBusy, setBulkBusy] = useState<number | null>(null);

  // Each list is its own query, so a view without the permission simply never issues the
  // request, rather than the component branching around it.
  const bills = usePendingBills();
  const payments = usePendingPayments();
  const allPayments = useAllPendingPayments();
  const unsettled = useUnsettledShares();

  const approveBillMut = useApproveBill();
  const sendMail = useBillMailSender();
  const rejectBillMut = useRejectBill();
  const reviewPaymentMut = useReviewPayment();

  const loading = payments.isPending || (approver && bills.isPending);

  const [billBusy, setBillBusy] = useState<string | null>(null);
  const [payBusy, setPayBusy] = useState<string | null>(null);
  const [settleBusy, setSettleBusy] = useState<string | null>(null);
  const [openBillId, setOpenBillId] = useState<number | null>(null);
  // Notification links point here with ?bill=12: open that bill.
  const [params, setParams] = useSearchParams();
  const refunds = useReimbursements();
  const [opening, setOpening] = useState<ApprovalTab | null>(null);
  const rawTab = params.get('tab');
  // The six tab names of before Plan BT still arrive in mail and notifications already sent.
  const legacy = legacyTabTarget(rawTab);
  const pick = (k: ApprovalTab) => {
    const next = new URLSearchParams(params);
    next.set('tab', k);
    next.delete('bill');
    next.delete('who');
    setParams(next, { replace: true });
  };
  const pickWho = (w: TrackWho) => {
    const next = new URLSearchParams(params);
    if (w === 'mine') next.delete('who');
    else next.set('who', w);
    setParams(next, { replace: true });
  };
  useEffect(() => {
    if (!legacy || 'bills' in legacy) return;
    const next = new URLSearchParams(params);
    next.set('tab', legacy.tab);
    if (legacy.who) next.set('who', legacy.who);
    setParams(next, { replace: true });
  }, [rawTab]);
  useEffect(() => {
    const id = Number(params.get('bill'));
    if (id) setOpenBillId(id);
  }, [params]);
  const settleMut = useSettlePayment();
  const ready = !payments.isPending && !unsettled.isPending && (!approver || (!bills.isPending && !refunds.isPending)) && (!viewAll || !allPayments.isPending);
  useEffect(() => {
    if (!ready || opening) return;
    // What the red dot counts first, then money still owed to the viewer.
    const todo = (payments.data?.length ?? 0) + (approver ? (bills.data?.length ?? 0) + (refunds.data?.length ?? 0) : 0);
    setOpening(todo > 0 ? 'todo' : (unsettled.data?.length ?? 0) > 0 ? 'track' : 'todo');
  }, [ready, opening, approver, payments.data, bills.data, refunds.data, unsettled.data]);

  const handleBill = async (billId: string, approve: boolean, what = '') => {
    let reason: string | undefined;
    if (approve) {
      const ok = await confirm(
        `Duyệt Khoản #${billId}${what ? ` (${what})` : ''}? Khoản có hiệu lực, tiền được chia và mọi người trên khoản nhận thông báo.`,
        { title: 'Duyệt khoản', confirmText: 'Duyệt' },
      );
      if (!ok) return;
    } else {
      const entered = await confirm(
        `Từ chối Khoản #${billId}${what ? ` (${what})` : ''}? Người tạo nhận email kèm lý do, và khoản rời khỏi danh sách chờ.`,
        {
          title: 'Từ chối khoản', danger: true, confirmText: 'Từ chối',
          withInput: true, inputLabel: 'Lý do từ chối',
          inputPlaceholder: 'VD: Trùng khoản / sai số tiền...', inputRequired: true,
        },
      );
      if (entered == null) return; // cancelled
      reason = String(entered);
    }
    // Keyed per ACTION so the spinner lands on the button that was pressed.
    setBillBusy(billId + (approve ? ':a' : ':r'));
    try {
      if (approve) {
        const res = await approveBillMut.mutateAsync(Number(billId));
        toast.success(`Đã duyệt Khoản #${billId}`);
        // The notice to everyone owing was queued with the approval (Plan BM): its progress shows in the corner.
        if (res.mailToSend) void sendMail(Number(billId), 'notice');
      } else {
        await rejectBillMut.mutateAsync({ billId: Number(billId), reason: reason ?? '' });
        toast.success('Đã từ chối khoản.');
      }
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setBillBusy(null);
    }
  };

  const handlePayment = async (p: { billId: number; memberId: string; memberName: string; amount: number; description: string; claimedAt: string | null }, approve: boolean) => {
    // Money changes hands either way: asked first, saying who, how much and which bill (17/10/2026);
    // an approval as drawn (Plan BF): the payer, the sum and when they said so, in a box.
    const { billId, memberId, memberName: who, amount } = p;
    const money = formatCurrency(amount);
    const firstName = who.trim().split(/\s+/).pop() ?? who;
    const ok = await confirm(
      approve
        ? `Chỉ duyệt khi tiền đã về tài khoản của bạn. ${firstName} sẽ nhận thông báo đã trả xong.`
        : `Từ chối khoản ${money} ${who} báo đã chuyển cho khoản #${billId}? Khoản này trở lại chưa trả, ${who} cần báo chuyển lại.`,
      approve
        ? {
            title: `Duyệt khoản của ${who}?`,
            subtitle: `${money} cho khoản "${p.description}".`,
            details: [['Người trả', who], ['Số tiền', money], ['Báo chuyển', claimedWhen(p.claimedAt, Date.now()) || 'không ghi giờ']],
            success: true,
            confirmText: `Duyệt ${money}`,
          }
        : { title: 'Từ chối thanh toán', danger: true, confirmText: 'Từ chối' },
    );
    if (!ok) return;
    const key = `${billId}:${memberId}`;
    setPayBusy(key);
    try {
      await reviewPaymentMut.mutateAsync({ billId, memberId, approve });
      toast.success(approve ? `Đã duyệt khoản của ${who}\n${money}, ${p.description}` : 'Đã từ chối.');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setPayBusy(null);
    }
  };

  const handleSettle = async (billId: number, memberId: string, memberName: string, amount: number) => {
    const ok = await confirm(
      `Xác nhận đã nhận ${amount.toLocaleString('vi-VN')}đ từ ${memberName} cho khoản #${billId}?`,
      { title: 'Đã nhận tiền', confirmText: 'Đã nhận' },
    );
    if (!ok) return;
    const key = `${billId}:${memberId}`;
    setSettleBusy(key);
    try {
      await settleMut.mutateAsync({ billId, memberId, settled: true });
      toast.success('Đã ghi nhận thanh toán');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setSettleBusy(null);
    }
  };

  /**
   * Every payment of one bill at once, after one question naming how many and how much; each goes
   * through the same action as one (the server checks each), one after the other. Refusals are
   * listed, the rest stays approved.
   */
  const handleGroup = async (g: { billId: number; description: string; rows: Array<{ memberId: string; memberName: string; amount: number }>; total: number }) => {
    const ok = await confirm(
      `Xác nhận ${g.rows.length} người đã chuyển tổng ${formatCurrency(g.total)} cho khoản #${g.billId} (${g.description})? Các khoản này được ghi là đã trả.`,
      { title: 'Duyệt cả khoản', confirmText: `Duyệt ${g.rows.length} khoản` },
    );
    if (!ok) return;
    setBulkBusy(g.billId);
    const failed: string[] = [];
    for (const r of g.rows) {
      try {
        await reviewPaymentMut.mutateAsync({ billId: g.billId, memberId: r.memberId, approve: true });
      } catch (e) {
        if (handleAuthError(e)) break;
        failed.push(`${r.memberName}: ${friendlyError(e)}`);
      }
    }
    setBulkBusy(null);
    const done = g.rows.length - failed.length;
    if (failed.length === 0) toast.success(`Đã duyệt ${done} phần của khoản #${g.billId}`);
    else toast.error(`Duyệt được ${done}/${g.rows.length} khoản. ${failed.join('; ')}`);
  };

  // The list of the viewer's own khoản left this screen: an old link to it goes to Thu/Chi.
  if (legacy && 'bills' in legacy) {
    const bill = params.get('bill');
    return <Navigate to={bill ? `${paths.bills}?bill=${encodeURIComponent(bill)}` : paths.bills} replace />;
  }

  // Without a tab in the address, wait for every list so the opening tab is chosen once.
  if (loading || (!isApprovalTab(rawTab) && !legacy && !opening)) {
    return (
      <div className={`${ui.page.manage} animate-pulse space-y-3`}>
        <div className="h-24 rounded-2xl bg-slate-200 dark:bg-navy-800" />
        <div className="h-24 rounded-2xl bg-slate-200 dark:bg-navy-800" />
      </div>
    );
  }

  const paymentList = payments.data ?? [];
  const now = Date.now();
  // Oversight only (bills.viewAll). Excludes the ones already actionable above, so nobody
  // sees the same row twice.
  const othersPending = (allPayments.data ?? []).filter(
    (p) => !paymentList.some((mine) => mine.billId === p.billId && mine.memberId === p.memberId),
  );
  const billList = approver ? bills.data ?? [] : [];
  const unsettledList = unsettled.data ?? [];
  const refundCount = approver ? refunds.data?.length ?? 0 : 0;
  // What waits on the viewer: the very counts the menu's red dot adds up (AppLayout's badgeFor).
  const todoCount = paymentList.length + billList.length + refundCount;
  // A section's own number is left out when it is the only one: the tab already says it (29 and 29).
  const sections = [paymentList.length, billList.length, refundCount].filter((n) => n > 0).length;
  const own = (n: number) => (sections > 1 ? n : undefined);
  // One card per bill, searched without accents (Plan BD).
  const paymentGroups = groupByBill(matchShares(paymentList, qPay));
  const unsettledGroups = groupByBill(matchShares(unsettledList, q));
  const otherGroups = groupByBill(matchShares(othersPending, q));

  const tabs: Array<TabItem<ApprovalTab>> = [
    { key: 'todo', label: 'Chờ tôi', count: todoCount, alert: true },
    { key: 'track', label: 'Đang thu', count: unsettledList.length },
  ];
  const asked = isApprovalTab(rawTab) ? rawTab : legacy && 'tab' in legacy ? legacy.tab : undefined;
  // Without a choice in the address, the first tab with work in it, picked once:
  // approving the last item must not make the screen jump to another tab.
  const tab: ApprovalTab = asked ?? opening ?? 'todo';
  const wantsOthers = params.get('who') === 'others' || (legacy && 'tab' in legacy && legacy.who === 'others');
  const who: TrackWho = viewAll && wantsOthers ? 'others' : 'mine';
  const hint = tab === 'track' ? (who === 'others' ? TRACK_HINT.others : TRACK_HINT.mine) : '';

  return (
    <div className={`${ui.page.manage} ${ui.stack}`} data-testid="approvals-page">
      {/* As drawn (Plan BF): what this tab asks of you and the search, above the tabs. A phone has the tabs only. */}
      <div className={`items-center justify-between gap-4 ${hint ? 'flex' : 'hidden'}`}>
        <p className="flex min-w-0 flex-1 items-start gap-2.5 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200">
          <Info size={16} aria-hidden className="mt-0.5 shrink-0" />
          {hint}
        </p>
        {tab === 'track' && (
          <div className="relative hidden w-72 shrink-0 md:block">
            <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo tên, khoản…" aria-label="Tìm trong danh sách" className={`${ui.field} pl-9`} />
          </div>
        )}
      </div>
      <Tabs label="Mục duyệt" items={tabs} value={tab} onChange={pick} className={`max-md:!mt-0 sm:!flex sm:!w-full ${hint ? '' : 'md:!mt-0'}`} />

      {tab === 'todo' && (
        <div className="space-y-8" data-testid="approvals-todo">
          {todoCount === 0 && <Empty>Không có việc nào đang chờ bạn</Empty>}

          {paymentList.length > 0 && (
            <Section
              testId="approvals-payments"
              title="Xác nhận đã nhận tiền"
              count={own(paymentList.length)}
              hint="Thành viên báo đã chuyển cho khoản bạn ứng. Chỉ xác nhận khi tiền đã về tài khoản của bạn."
              right={
                <div className="relative hidden w-72 shrink-0 md:block">
                  <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
                  <input value={qPay} onChange={(e) => setQPay(e.target.value)} placeholder="Tìm theo tên, khoản…" aria-label="Tìm trong các khoản chờ xác nhận" className={`${ui.field} pl-9`} />
                </div>
              }
            >
              {paymentList.length > 0 && paymentGroups.length === 0 && <Empty>Không có khoản nào khớp</Empty>}
              <PagedShares groups={paymentGroups} id="approvals-payments" prefix="pay" resetKey={q}>
              {({ group: g, rows, cont }, listRef) => (
                <ShareGroup
                  group={g}
                  cont={cont}
                  listRef={listRef}
                  sub={`bạn ứng, ${dayVN(g.rows[0]?.billDate)}`}
                  onOpen={() => setOpenBillId(g.billId)}
                  onAll={g.rows.length > 1 && bulkBusy === null ? () => void handleGroup(g) : undefined}
                  action={g.rows.length > 1 && (
                    <button type="button" onClick={() => void handleGroup(g)} disabled={bulkBusy !== null} className={`${ui.button.secondarySm} whitespace-nowrap`}>
                      {bulkBusy === g.billId && <Loader2 size={15} className="animate-spin" aria-hidden />} Duyệt cả {g.rows.length}
                    </button>
                  )}
                >
                  {rows.map((p) => {
                    const key = `${p.billId}:${p.memberId}`;
                    const busy = payBusy === key || bulkBusy === p.billId;
                    return (
                      <ShareRowView
                        key={key}
                        name={p.memberName}
                        memberId={p.memberId}
                        amount={p.amount}
                        note={p.claimedAt ? <>
                          <span className="sm:hidden">Báo chuyển {claimedWhen(p.claimedAt, now, true)}</span>
                          <span className="hidden sm:inline">Báo đã chuyển {claimedWhen(p.claimedAt, now)}</span>
                        </> : undefined}
                      >
                        <button
                          type="button"
                          onClick={() => void handlePayment(p, false)}
                          disabled={busy}
                          aria-label={`Từ chối khoản của ${p.memberName}`}
                          className={`${ui.button.dangerSoft} w-11 !px-0 sm:min-h-9 sm:w-auto sm:!px-3`}
                        >
                          <X size={18} aria-hidden className="sm:hidden" />
                          <span className="hidden sm:inline">Từ chối</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handlePayment(p, true)}
                          disabled={busy}
                          aria-label={`Duyệt khoản của ${p.memberName}`}
                          className={`${ui.button.success} w-11 !px-0 sm:min-h-9 sm:w-auto sm:!px-3`}
                        >
                          {payBusy === key ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Check size={18} aria-hidden />}
                          <span className="hidden sm:inline">Duyệt</span>
                        </button>
                      </ShareRowView>
                    );
                  })}
                </ShareGroup>
              )}
              </PagedShares>
            </Section>
          )}

          {approver && billList.length > 0 && (
            <Section testId="approvals-bills" title="Duyệt khoản mới" count={own(billList.length)} hint="Khoản mới chỉ có hiệu lực sau khi được duyệt.">
              <PagedCards items={billList} id="approvals-bills" prefix="bills" gap="pb-3" rowEstimate={180} noun="khoản" itemKey={(b) => b.billId}>
              {(b) => {
                const busyA = billBusy === b.billId + ':a';
                const busyR = billBusy === b.billId + ':r';
                const busy = busyA || busyR;
                return (
                  <div
                    className={`rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800 ${b.kind === 'reimburse' ? 'border-l-4 !border-l-violet-400 dark:!border-l-violet-500/70' : ''}`}
                  >
                    {/* The decision sits beside what it is about, at the card's right, under the amount
                        (17/10/2026); on a phone the amount and the two buttons share the last row. */}
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                      <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                            #{b.billId}: {b.description}
                          </p>
                          <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                            <span>{dayVN(b.date)}</span>
                            <span>
                              Người ứng: <span className="font-semibold text-slate-600 dark:text-slate-300">{b.payerName}</span>
                            </span>
                            <span>Người tạo: {b.createdByName}</span>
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
                            {m.name}: <span className="font-semibold">{formatCurrency(m.amount)}</span>
                          </span>
                        ))}
                      </div>
                      </div>
                      <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end">
                        <span className="font-bold text-brand-700 dark:text-brand-400">
                          {formatCurrency(b.total)}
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
              }}
              </PagedCards>
            </Section>
          )}

          {approver && refundCount > 0 && (
            <Section
              testId="approvals-refunds"
              title="Quỹ trả người ứng"
              count={own(refundCount)}
              hint="Quỹ trả lại tiền cho thành viên đã ứng: chuyển khoản theo mã QR rồi bấm Đã hoàn tiền."
            >
              <ReimbursementsPanel onOpen={setOpenBillId} />
            </Section>
          )}
        </div>
      )}

      {tab === 'track' && (
        <div className="space-y-4" data-testid="approvals-track">
          {/* Only for whoever may see the club's other khoản (bills.viewAll): the second chip is theirs alone. */}
          {viewAll && (
            <FilterPills
              label="Xem khoản của"
              value={who}
              onChange={pickWho}
              items={[
                { key: 'mine', label: 'Khoản tôi ứng', count: unsettledList.length },
                { key: 'others', label: 'Khoản người khác', count: othersPending.length },
              ]}
            />
          )}

          {who === 'mine' ? (
            <div className="space-y-4" data-testid="approvals-unsettled">
              {unsettledList.length === 0 && <Empty>Không còn ai chưa thanh toán trên khoản của bạn</Empty>}
              {unsettledList.length > 0 && unsettledGroups.length === 0 && <Empty>Không có khoản nào khớp</Empty>}
              <PagedShares groups={unsettledGroups} id="approvals-unsettled" prefix="due" resetKey={q}>
              {({ group: g, rows, cont }, listRef) => (
                <ShareGroup group={g} cont={cont} listRef={listRef} sub="bạn ứng" onOpen={() => setOpenBillId(g.billId)}>
                  {rows.map((u) => {
                    const key = `${u.billId}:${u.memberId}`;
                    const busy = settleBusy === key;
                    return (
                      <ShareRowView
                        key={key}
                        name={u.memberName}
                        memberId={u.memberId}
                        amount={u.amount}
                        note={
                          <>
                            {u.paidStatus === 'PENDING' && <span className={CHIP_WARN}>Đã báo chuyển</span>}
                            {u.daysOverdue > 0 && <span>{u.daysOverdue} ngày</span>}
                          </>
                        }
                      >
                        <button
                          type="button"
                          onClick={() => void handleSettle(u.billId, u.memberId, u.memberName, u.amount)}
                          disabled={busy}
                          aria-label={`Đã nhận tiền của ${u.memberName}`}
                          className={`${ui.button.success} whitespace-nowrap !px-3 sm:min-h-9`}
                        >
                          {busy ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <CheckCircle size={15} aria-hidden />} Đã nhận<span className="hidden sm:inline"> tiền</span>
                        </button>
                      </ShareRowView>
                    );
                  })}
                </ShareGroup>
              )}
              </PagedShares>
            </div>
          ) : (
            <div className="space-y-4" data-testid="approvals-others">
              {othersPending.length === 0 && <Empty>Không có khoản nào chờ người khác duyệt</Empty>}
              {othersPending.length > 0 && otherGroups.length === 0 && <Empty>Không có khoản nào khớp</Empty>}
              <PagedShares groups={otherGroups} id="approvals-others" prefix="oth" resetKey={q}>
              {({ group: g, rows, cont }, listRef) => (
                <ShareGroup group={g} cont={cont} listRef={listRef} sub={`${g.rows[0]?.payerName ?? 'người ứng'} ứng, ${dayVN(g.rows[0]?.billDate)}`} onOpen={() => setOpenBillId(g.billId)}>
                  {rows.map((p) => (
                    <ShareRowView key={`${p.billId}:${p.memberId}`} name={p.memberName} memberId={p.memberId} amount={p.amount}>
                      <span className={CHIP_WARN}>Chờ duyệt</span>
                    </ShareRowView>
                  ))}
                </ShareGroup>
              )}
              </PagedShares>
            </div>
          )}
        </div>
      )}

      {openBillId !== null && <BillDetailModal billId={openBillId} onClose={() => setOpenBillId(null)} />}
    </div>
  );
}

const TRACK_HINT = {
  mine: 'Người chưa thanh toán trên khoản bạn ứng. Ai trả tiền mặt thì bấm Đã nhận tiền.',
  others: 'Chỉ để theo dõi: tiền vào tài khoản người ứng nên chỉ họ xác nhận được.',
};

const CHIP_WARN = 'inline-flex items-center whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300';

/** One kind of work in "Chờ tôi": its name and how many, one line saying what to do, then its cards. */
function Section({ title, count, hint, right, testId, children }: {
  title: string;
  /** Left out when this is the only section of the tab. */
  count?: number;
  hint: string;
  right?: React.ReactNode;
  testId: string;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="space-y-3" data-testid={testId}>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <h2 id={id} className="flex items-center gap-2 text-base font-bold text-slate-800 dark:text-slate-100">
            {title}
            {count !== undefined && (
              <span className="rounded-full bg-rose-50 px-2 py-0.5 text-xs font-bold tabular-nums text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">{count}</span>
            )}
          </h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{hint}</p>
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

/**
 * One bill's card, as drawn: what it was, its number and who paid it, how many shares and how much
 * in all, an action and a ⋯ menu (the bill itself). A phone has the title and the ⋯ on one line,
 * the count and the total under it, and approving the lot in the menu.
 */
function ShareGroup({ group, cont = false, listRef, action, sub, onOpen, onAll, children }: {
  group: { billId: number; description: string; rows: unknown[]; total: number };
  /** Begun on the page before (Plan BK): the rows here are the rest of it; the count and total stay the bill's. */
  cont?: boolean;
  /** The first card's rows on a page: what "Tự động" measures a share row by. */
  listRef?: React.Ref<HTMLUListElement>;
  action?: React.ReactNode;
  sub?: string;
  onOpen: () => void;
  onAll?: () => void;
  children: React.ReactNode;
}) {
  const open = { label: 'Xem khoản', icon: FileText, onClick: onOpen };
  return (
    <section aria-label={`Khoản #${group.billId}: ${group.description}`} className={`${ui.card} !p-0 overflow-hidden`}>
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3 sm:items-center sm:px-5 dark:border-navy-700">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-bold text-slate-800 dark:text-slate-100">
            {group.description}
            {cont && <span className="font-semibold text-slate-500 dark:text-slate-400"> (tiếp)</span>}
          </h3>
          <p className="flex flex-wrap gap-x-3 text-xs text-slate-500 dark:text-slate-400">
            <span>Khoản #{group.billId}</span>
            {sub && <span className="hidden sm:inline">{sub}</span>}
            <span className="sm:hidden">
              {group.rows.length} khoản, {formatCurrency(group.total)}
            </span>
          </p>
        </div>
        <div className="-my-1.5 -mr-2 sm:hidden">
          <MoreMenu items={onAll ? [{ label: `Duyệt cả ${group.rows.length}`, icon: CheckCheck, onClick: onAll }, open] : [open]} />
        </div>
        <div className="hidden items-center gap-3 sm:flex">
          <span className="whitespace-nowrap text-sm text-slate-600 dark:text-slate-300">
            {group.rows.length} khoản, <b className="tabular-nums text-slate-800 dark:text-slate-100">{formatCurrency(group.total)}</b>
          </span>
          {action}
          <MoreMenu items={[open]} />
        </div>
      </div>
      <ul ref={listRef} className="divide-y divide-slate-100 dark:divide-navy-700">{children}</ul>
    </section>
  );
}

/** One person's share in a bill's card: who, a note, how much, and what one can do about it. */
function ShareRowView({ name, memberId, amount, note, children }: {
  name: string;
  memberId: string;
  amount: number;
  note?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const avatarOf = useAvatarOf();
  return (
    // One line on a phone too (18/10/2026): the amount under the name, the actions as 44 px buttons at
    // the right; two full-width buttons under every share had made a 97-row tab 13,000 px long.
    <li className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
      <div className="flex min-w-0 items-center gap-3">
        <Avatar name={name} url={avatarOf(memberId)} className="h-8 w-8 shrink-0 text-xs" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{name}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="text-[13px] font-bold tabular-nums text-slate-800 sm:hidden dark:text-slate-100">{formatCurrency(amount)}</span>
            {note}
          </div>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2 sm:gap-4">
        <span className="hidden whitespace-nowrap text-sm font-bold tabular-nums text-slate-800 sm:inline dark:text-slate-100">{formatCurrency(amount)}</span>
        {children}
      </div>
    </li>
  );
}
