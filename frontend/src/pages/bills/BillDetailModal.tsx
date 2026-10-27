import { friendlyError, type BillAction, type BillMailKind, type BillMailRound, type PaidStatus } from '@hbac/contract';
import { AlertTriangle, Ban, Bell, Check, HandCoins, Loader2, Lock, Mail, Pencil, Save, Tag, Undo2, X, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useAppData, useAvatarOf, useBillAction, useBillDetail, useBillMailSender, useCancelBill, useUpdateBill } from '../../services/queries';
import { claimedWhen } from '../approvals/approval-groups';
import { BillTimeline, BillWorkBox } from './BillWork';
import { SHARE_LABEL, shareKind, workOf } from './bill-work';
import { SelectBox } from '../../components/ui/SelectBox';
import { SelectionBar } from '../../components/ui/SelectionBar';
import { SelectToggle } from '../../components/ui/SelectToggle';
import { useSelection } from '../../hooks/use-selection';
import { allIn, lockedKind, pickable, someIn } from '../../lib/selection';
import { useBillWork } from './use-bill-work';
import { BillMailPanel } from './BillMailPanel';
import { BillReceipts } from './Receipts';
import * as ui from '../../components/ui/styles';
import { Avatar } from '../../components/ui/Avatar';
import { useModal } from '../../hooks/use-modal';
import { MoreMenu } from '../../components/ui/MoreMenu';
import { dayVN } from '../../lib/format';
import { stageBadge } from './bill-stage';

/** The order the people are shown in: what waits on the advancer first, then who has not paid, then who has. */
const PEOPLE_GROUPS: PaidStatus[] = ['PENDING', 'UNPAID', 'PAID'];
const PAID_CHIP: Record<PaidStatus, { text: string }> = {
  PAID: { text: 'text-emerald-700 dark:text-emerald-300' },
  PENDING: { text: 'text-brand-700 dark:text-brand-300' },
  UNPAID: { text: 'text-amber-700 dark:text-amber-300' },
};

const FIELD = ui.field;

const money = (n: number) => `${n.toLocaleString('vi-VN')}đ`;

/** Which round a retry sends: the one with failures, the notice first. */
const retryKind = (rounds: BillMailRound[] | undefined): BillMailKind => (rounds?.find((r) => r.kind === 'notice' && r.failed > 0) ? 'notice' : rounds?.some((r) => r.kind === 'remind' && r.failed > 0) ? 'remind' : 'notice');

export function BillDetailModal({ billId, onClose }: { billId: number; onClose: () => void }) {
  const dialogRef = useModal<HTMLDivElement>(onClose);
  const { data: bill, isPending } = useBillDetail(billId);
  // Chọn (Plan BN): several people at once, all of one kind (reported shares to confirm, or unreported ones to record).
  const selection = useSelection<string>(dialogRef);
  const { data: appData } = useAppData();
  const avatarOf = useAvatarOf();
  // Anyone already on the bill stays selectable; nobody who has left can be added.
  const members =
    appData?.members.filter((m) => (m.active && m.status === 'active') || bill?.splits.some((s) => s.memberId === m.memberId)) ?? [];

  const toast = useToast();
  const confirm = useConfirm();
  const mail = useBillAction();
  const sendRounds = useBillMailSender();
  /**
   * Mail by hand (Plan BM): the server queues the round, the dialog closes at once, and the note in
   * the corner shows the progress and then how it went; the bill shows who got it.
   */
  const sendMail = async (action: BillAction) => {
    if (!bill) return;
    if (action !== 'RETRY_FAILED') {
      const text = action === 'REMIND_UNPAID' ? `Gửi email nhắc những người chưa trả Khoản #${bill.billId}?` : `Gửi lại email thông báo Khoản #${bill.billId} cho mọi người còn chưa trả?`;
      if (!(await confirm(text, { title: action === 'REMIND_UNPAID' ? 'Nhắc thanh toán' : 'Gửi lại thông báo', confirmText: 'Gửi' }))) return;
    }
    try {
      const r = await mail.mutateAsync({ billId: bill.billId, action });
      if (!r.success) return void toast.error(r.message);
      if (!r.queued) return void toast.info(r.message);
      onClose();
      void sendRounds(bill.billId, action === 'REMIND_UNPAID' ? 'remind' : action === 'RESEND_ALL' ? 'notice' : retryKind(bill.mail));
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };
  const handleAuthError = useAuthGuard();
  const { can } = useAuth();
  const update = useUpdateBill();
  const cancel = useCancelBill();
  const doing = useBillWork(bill);
  const work = bill ? workOf(bill) : null;
  const choosable = (bill?.splits ?? []).filter((s) => shareKind(s) !== null);
  const lock = bill ? lockedKind(selection.selected, bill.splits, (s) => s.memberId, shareKind) : null;
  const chosen = (bill?.splits ?? []).filter((s) => selection.has(s.memberId));
  const sameKind = choosable.filter((s) => shareKind(s) === lock);
  const sameKindIds = sameKind.map((s) => s.memberId);
  // A person who is no longer on the list of what can be done (acted on elsewhere) is no longer chosen.
  const choosableKey = choosable.map((s) => s.memberId).join(',');
  useEffect(() => {
    selection.keepOnly(choosableKey ? choosableKey.split(',') : []);
  }, [choosableKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const runChosen = async (job: (shares: typeof chosen) => Promise<boolean>) => {
    if (await job(chosen)) selection.exit();
  };

  const [editing, setEditing] = useState(false);
  const [desc, setDesc] = useState('');
  const [date, setDate] = useState('');
  const [amount, setAmount] = useState('');
  const [payer, setPayer] = useState('');
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    if (!bill) return;
    setDesc(bill.description);
    setDate(bill.date);
    setAmount(String(bill.total));
    setPayer(bill.payerId);
    setSelected(bill.splits.map((s) => s.memberId));
  }, [bill]);

  const handleSave = async () => {
    if (!bill) return;
    const reimburse = bill.kind === 'reimburse';
    const before = bill.splits.map((s) => s.memberId);
    const sameMoney = reimburse
      ? Number(amount) === bill.total
      : Number(amount) === bill.total && payer === bill.payerId && selected.length === before.length && selected.every((id) => before.includes(id));
    // Changed figures on an approved bill send it back to approval (unless you can approve it): say so first.
    // A reimbursement always goes back: its owner never approves it.
    const reapproval = bill.canEditFully && !sameMoney && bill.status === 'OPEN' && (reimburse || !can('bills.approve'));
    if (
      reapproval &&
      !(await confirm('Đổi số tiền, người ứng hoặc người chia sẽ đưa khoản về chờ duyệt lại. Tiếp tục?', {
        title: 'Cần duyệt lại',
        confirmText: 'Lưu',
      }))
    ) {
      return;
    }
    // Unchanged figures travel as a description/date edit, so a custom split is never re-split.
    const data = bill.canEditFully && !sameMoney && reimburse
      ? { description: desc, date, totalAmount: Number(amount) }
      : bill.canEditFully && !sameMoney
      ? {
          description: desc,
          date,
          totalAmount: Number(amount),
          paidByMemberId: payer,
          selectedMembers: selected,
          splitType: 1 as const,
          customAmounts: {},
        }
      : { description: desc, date };
    try {
      await update.mutateAsync({ billId, data });
      toast.success(reapproval ? 'Đã lưu, khoản đang chờ duyệt lại' : 'Đã lưu thay đổi');
      setEditing(false);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  const handleCancel = async () => {
    if (!bill) return;
    const reason = await confirm(
      `Huỷ khoản #${billId}: ${bill.description} (${money(bill.total)})? ${bill.splits.length} người đang trong khoản này.`,
      {
        title: 'Huỷ khoản',
        danger: true,
        confirmText: 'Huỷ khoản',
        withInput: true,
        inputLabel: 'Lý do huỷ',
        inputPlaceholder: 'VD: tạo nhầm, trùng khoản khác…',
        inputRequired: true,
      },
    );
    if (reason == null) return;
    try {
      await cancel.mutateAsync({ billId, reason: String(reason) });
      toast.success('Đã huỷ khoản');
      onClose();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  const unpaid = bill ? bill.splits.filter((x) => x.paidStatus === 'UNPAID').length : 0;
  const chip = bill ? stageBadge(bill.kind, bill.status) : null;

  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/50 backdrop-blur-sm" onClick={onClose} />
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={`Khoản #${billId}`} className={`modal-in relative flex max-h-[94vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-h-[90vh] sm:min-h-[30rem] sm:max-w-3xl sm:rounded-3xl lg:max-w-5xl dark:bg-navy-800`}>
        <div className="flex items-start justify-between gap-2 border-b border-slate-100 px-5 py-4 sm:px-6 sm:py-5 dark:border-navy-700">
          {/* As drawn (Plan BF): the number and its state, what it was, who paid and who wrote it. */}
          <div className="min-w-0">
            <h3 className="flex flex-wrap items-center gap-2 text-lg font-bold text-slate-800 dark:text-slate-100">
              Khoản #{billId}
              {bill && <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${chip!.cls}`}>{chip!.label}</span>}
              {bill?.kind === 'reimburse' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2 py-0.5 text-xs font-bold text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
                  <HandCoins size={12} aria-hidden /> Hoàn ứng
                </span>
              )}
            </h3>
            {bill && (
              <>
                <p className="mt-1 text-base text-slate-700 dark:text-slate-200">{bill.description}</p>
                <p className="mt-0.5 flex flex-wrap gap-x-4 text-sm text-slate-500 dark:text-slate-400">
                  <span>Người ứng: {bill.payerName}</span>
                  <span>Người tạo: {bill.createdByName}</span>
                </p>
              </>
            )}
          </div>
          {/* The two controls of the dialog as one cluster, the same size, at the top right: the ⋯ menu
              (cancelling is apart from the everyday actions, as drawn) and close. */}
          <div className="-mr-2 -mt-1.5 flex shrink-0 items-center gap-1">
            {bill && !editing && (bill.canCancel || bill.canResend) && (
              <MoreMenu
                label="Thao tác khác với khoản"
                items={[
                  ...(bill.canResend ? [{ label: 'Gửi lại thông báo', icon: Mail, disabled: mail.isPending, onClick: () => void sendMail('RESEND_ALL') }] : []),
                  ...(bill.canCancel ? [{ label: 'Huỷ khoản', icon: Ban, danger: true, disabled: cancel.isPending, onClick: () => void handleCancel() }] : []),
                ]}
              />
            )}
            <button
              onClick={onClose}
              aria-label="Đóng"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 dark:text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-navy-700"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {isPending || !bill ? (
            <div className="space-y-2">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="h-10 animate-pulse rounded-xl bg-slate-200 dark:bg-navy-700" />
              ))}
            </div>
          ) : editing ? (
            <div className="mx-auto max-w-xl space-y-4">
              <div>
                <label className={ui.label}>Nội dung chi</label>
                <input value={desc} onChange={(e) => setDesc(e.target.value)} className={FIELD} />
              </div>
              <div>
                <label className={ui.label}>Ngày</label>
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={FIELD} />
              </div>

              {bill.canEditFully ? (
                <>
                  <div>
                    <label className={ui.label}>Số tiền</label>
                    <input
                      type="number"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className={`${FIELD} font-bold text-brand-700 dark:text-brand-400`}
                    />
                  </div>
                  {bill.kind === 'split' && (
                  <>
                  <div>
                    <label className={ui.label}>Người ứng tiền</label>
                    <select value={payer} onChange={(e) => setPayer(e.target.value)} className={`${FIELD} pr-9`}>
                      {/* A new payer needs a complete bank account; the one already on the bill may stay. */}
                      {members.filter((m) => m.bankReady || m.memberId === bill.payerId).map((m) => (
                        <option key={m.memberId} value={m.memberId}>{m.fullName}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <p className="mb-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                      Thành viên ({selected.length}), chia đều
                    </p>
                    <div className="grid max-h-72 gap-1 overflow-y-auto rounded-xl border sm:grid-cols-2 border-slate-200 p-2 dark:border-navy-700">
                      {members.map((m) => (
                        <label key={m.memberId} className="flex cursor-pointer items-center gap-2 rounded-lg p-1.5 hover:bg-slate-50 dark:hover:bg-navy-700">
                          <input
                            type="checkbox"
                            checked={selected.includes(m.memberId)}
                            onChange={() =>
                              setSelected((prev) =>
                                prev.includes(m.memberId) ? prev.filter((x) => x !== m.memberId) : [...prev, m.memberId],
                              )
                            }
                          />
                          <span className="text-sm text-slate-700 dark:text-slate-200">{m.fullName}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  </>
                  )}
                </>
              ) : (
                <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                  <Lock size={14} className="mt-0.5 shrink-0" />
                  {bill.lockedReason}
                </p>
              )}
            </div>
          ) : (
            <>
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
              <div className="min-w-0 space-y-5">
                {work && <BillWorkBox bill={bill} work={work} doing={doing} />}
                {bill.tag && (
                  <p className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:bg-navy-700 dark:text-slate-300">
                    <Tag size={12} /> {bill.tag.kind === 'event' ? 'Sự kiện' : 'Dự án'}: {bill.tag.name}
                  </p>
                )}

                {bill.cancelReason && (
                  <p className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600 dark:bg-navy-900 dark:text-slate-300">
                    <Ban size={14} className="mt-1 shrink-0" /> Lý do huỷ: {bill.cancelReason}
                  </p>
                )}

                {bill.kind === 'reimburse' ? (
                  <div className="rounded-2xl border border-slate-200 p-4 text-base dark:border-navy-700" data-testid="reimburse-box">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-700 dark:text-slate-200">
                      Quỹ CLB hoàn cho <Avatar name={bill.payerName} url={avatarOf(bill.payerId)} className="h-8 w-8 text-sm" />
                      <strong>{bill.payerName}</strong>: <strong className="tabular-nums">{money(bill.total)}</strong>
                    </p>
                    <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                      {bill.reimbursedAt
                        ? `Đã hoàn ngày ${new Date(bill.reimbursedAt).toLocaleDateString('vi-VN')} bởi ${bill.reimbursedByName}.`
                        : bill.status === 'OPEN'
                          ? 'Đã duyệt, chờ Thủ quỹ chuyển khoản.'
                          : bill.status === 'PENDING_APPROVAL'
                            ? 'Đang chờ duyệt.'
                            : ''}
                    </p>
                  </div>
                ) : (
                  <>
                    {/* How much is in, at a glance: the total, what is paid and by how many, the day; then a bar of it. */}
                    {(() => {
                      const paid = bill.splits.filter((x) => x.paidStatus === 'PAID');
                      const paidSum = paid.reduce((t, x) => t + x.amount, 0);
                      const share = bill.total ? Math.min(100, Math.round((paidSum / bill.total) * 100)) : 0;
                      return (
                        <div className="space-y-3" data-testid="bill-figures">
                          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                            {[
                              ['Tổng', money(bill.total), `${bill.splits.length} người`],
                              ['Đã thu', money(paidSum), `${paid.length}/${bill.splits.length} người`],
                              ['Ngày chi', dayVN(bill.date), ''],
                            ].map(([k, v, sub]) => (
                              <div key={k} className="min-w-0 rounded-2xl bg-slate-50 px-4 py-3 dark:bg-navy-900">
                                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{k}</p>
                                <p className="text-lg font-bold tabular-nums text-slate-800 dark:text-slate-100">{v}</p>
                                {sub && <p className="text-xs text-slate-500 dark:text-slate-400">{sub}</p>}
                              </div>
                            ))}
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-navy-700" role="progressbar" aria-label="Đã thu" aria-valuenow={share} aria-valuemin={0} aria-valuemax={100}>
                            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${share}%` }} />
                          </div>
                        </div>
                      );
                    })()}

                    <section aria-labelledby="bill-people-title" data-testid="bill-people">
                      <div className="flex min-h-9 items-center justify-between gap-3">
                        <h3 id="bill-people-title" className="text-sm font-bold text-slate-800 dark:text-slate-100">Người trong khoản ({bill.splits.length})</h3>
                        {choosable.length > 0 && <SelectToggle active={selection.active} onEnter={selection.enter} onExit={selection.exit} label="Chọn nhiều người để xử lý cùng lúc" />}
                      </div>
                      {selection.active && selection.count === 0 && (
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Chọn những người cần xử lý cùng lúc. Người chưa có việc nào thì không có ô chọn.</p>
                      )}
                      <div className="mt-3 space-y-6">
                        {PEOPLE_GROUPS.map((status) => {
                          const group = bill.splits.filter((x) => x.paidStatus === status);
                          if (group.length === 0) return null;
                          const sum = group.reduce((t, x) => t + x.amount, 0);
                          return (
                            <div key={status}>
                              <p className={`flex items-baseline justify-between gap-3 text-xs font-bold uppercase tracking-wide ${PAID_CHIP[status].text}`}>
                                <span>{SHARE_LABEL[status]} ({group.length})</span>
                                <span className="tabular-nums">{money(sum)}</span>
                              </p>
                              <ul className="mt-1 divide-y divide-slate-100 dark:divide-navy-700">
                                {group.map((s) => {
                                  const kind = shareKind(s);
                                  const open = pickable(lock, kind);
                                  return (
                                    <li
                                      key={s.memberId}
                                      onClick={selection.active && open ? () => selection.toggle(s.memberId) : undefined}
                                      className={`py-3.5 ${selection.active && open ? 'cursor-pointer' : ''} ${selection.has(s.memberId) ? 'bg-brand-50/60 dark:bg-brand-500/10' : ''}`}
                                    >
                                      <div className="flex items-center gap-3.5">
                                        {selection.active && (kind ? (
                                          <SelectBox checked={selection.has(s.memberId)} onChange={() => selection.toggle(s.memberId)} label={`Chọn ${s.memberName}`} disabled={!open} why={kind === 'cash' ? 'Đang chọn những phần đã báo thanh toán, không chọn lẫn phần chưa ai báo.' : 'Đang chọn những phần chưa ai báo, không chọn lẫn phần đã báo thanh toán.'} />
                                        ) : (
                                          <span className="w-11 shrink-0" aria-hidden />
                                        ))}
                                        <Avatar name={s.memberName} url={avatarOf(s.memberId)} className="h-10 w-10 text-sm" />
                                        <div className="min-w-0 flex-1">
                                          <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{s.memberName}</p>
                                          {(s.memberId === bill.payerId || (s.paidStatus === 'PENDING' && s.claimedAt)) && (
                                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                              {s.memberId === bill.payerId ? 'Người ứng' : `Báo ${claimedWhen(s.claimedAt!, Date.now())}`}
                                            </p>
                                          )}
                                        </div>
                                        <span className="text-sm font-bold tabular-nums text-slate-800 dark:text-slate-100">{money(s.amount)}</span>
                                        {/* Recording a share nobody reported (cash) is allowed but kept out of sight, and asked with a warning. */}
                                        {!selection.active && (s.canSettle || s.canRevoke) && (
                                          <MoreMenu
                                            label={`Thao tác với phần của ${s.memberName}`}
                                            items={[
                                              ...(s.canSettle ? [{ label: 'Ghi đã nhận tiền', disabled: doing.busy !== null, onClick: () => void doing.settleShare(s) }] : []),
                                              ...(s.canRevoke ? [{ label: 'Thu hồi xác nhận', icon: Undo2, danger: true, disabled: doing.busy !== null, onClick: () => void doing.revokeShare(s) }] : []),
                                            ]}
                                          />
                                        )}
                                      </div>
                                      {!selection.active && s.canReview && (
                                        <div className="mt-3 flex flex-wrap gap-2 sm:pl-[3.375rem]">
                                          <button type="button" onClick={() => void doing.confirmShare(s)} disabled={doing.busy !== null} className={`${ui.button.primarySm} flex-1 sm:flex-none`} aria-label={`Xác nhận đã nhận tiền của ${s.memberName}`}>
                                            {doing.busy === `ok:${s.memberId}` ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Check size={16} aria-hidden />} Xác nhận đã nhận
                                          </button>
                                          <button type="button" onClick={() => void doing.refuseShare(s)} disabled={doing.busy !== null} className={`${ui.button.secondarySm} flex-1 sm:flex-none`} aria-label={`Chưa nhận được tiền của ${s.memberName}`}>
                                            {doing.busy === `no:${s.memberId}` && <Loader2 size={16} className="animate-spin" aria-hidden />} Chưa nhận được
                                          </button>
                                        </div>
                                      )}
                                    </li>
                                  );
                                })}
                              </ul>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  </>
                )}
              </div>

              <aside className="min-w-0 space-y-5 lg:border-l lg:border-slate-100 lg:pl-6 dark:lg:border-navy-700" aria-label="Chứng từ và lịch sử">
                <BillReceipts billId={bill.billId} attachments={bill.attachments} canAttach={bill.canAttach} />

                {bill.mail && bill.mail.length > 0 && (
                  <BillMailPanel
                    rounds={bill.mail}
                    canRetry={bill.canRetryMail}
                    retrying={mail.isPending && mail.variables?.action === 'RETRY_FAILED'}
                    onRetry={() => void sendMail('RETRY_FAILED')}
                  />
                )}

                <BillTimeline entries={bill.timeline} />

                {bill.lockedReason && (
                  <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                    <AlertTriangle size={14} className="mt-1 shrink-0" />
                    {bill.lockedReason}
                  </p>
                )}
              </aside>
            </div>
            {selection.active && selection.count > 0 && lock && (
              <SelectionBar
                className="sticky bottom-0 -mx-5 -mb-5 mt-6 sm:-mx-6"
                count={selection.count}
                noun="người"
                busy={doing.busy !== null}
                all={{ total: sameKind.length, checked: allIn(selection.selected, sameKindIds), some: someIn(selection.selected, sameKindIds), onToggle: () => selection.toggleEvery(sameKindIds) }}
                onClear={selection.clear}
                actions={
                  lock === 'report'
                    ? [
                        { key: 'ok', primary: true, icon: Check, label: `Xác nhận đã nhận ${selection.count}`, onClick: () => void runChosen(doing.confirmMany) },
                        { key: 'no', icon: XCircle, label: `Chưa nhận được ${selection.count}`, onClick: () => void runChosen(doing.refuseMany) },
                      ]
                    : [{ key: 'cash', primary: true, label: `Ghi đã nhận tiền ${selection.count}`, onClick: () => void runChosen(doing.settleMany) }]
                }
              />
            )}
            </>
          )}
        </div>

        {/* The foot, as drawn (Plan BF): Sửa at the left; the mail by hand (Plan Y: approvers, or the
            payer reminding once a day) and paying back at the right, reminding first. */}
        {bill && editing && (
          <div className="flex gap-2 border-t border-slate-100 px-5 py-4 sm:px-6 dark:border-navy-700">
            <button onClick={() => setEditing(false)} className={`${ui.button.secondary} flex-1`}>Huỷ sửa</button>
            <button onClick={() => void handleSave()} disabled={update.isPending} className={`${ui.button.primary} flex-1`}>
              {update.isPending ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Lưu
            </button>
          </div>
        )}
        {bill && !editing && (bill.canEditBasics || bill.canRemind) && (
          <div className="space-y-2 border-t border-slate-100 px-5 py-4 sm:px-6 dark:border-navy-700" data-testid="bill-mail">
            {bill.remindBlocked && <p className="text-xs text-slate-500 dark:text-slate-400">{bill.remindBlocked}</p>}
            <div className="flex flex-wrap items-center gap-2">
              {bill.canEditBasics && (
                <button onClick={() => setEditing(true)} className={ui.button.secondary}>
                  <Pencil size={16} aria-hidden /> Sửa
                </button>
              )}
              <span className="ml-auto flex justify-end">
                {bill.canRemind && (
                  <button type="button" onClick={() => void sendMail('REMIND_UNPAID')} disabled={Boolean(bill.remindBlocked) || mail.isPending || unpaid === 0} className={ui.button.primary}>
                    {mail.isPending && mail.variables?.action === 'REMIND_UNPAID' ? <Loader2 size={16} className="animate-spin" /> : <Bell size={16} aria-hidden />} {unpaid > 0 ? `Nhắc ${unpaid} người chưa trả` : 'Nhắc người chưa trả'}
                  </button>
                )}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
