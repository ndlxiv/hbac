import { friendlyError, type BillAction, type BillMailKind, type BillMailRound, type PaidStatus, formatMoney } from '@hbac/contract';
import { Ban, Bell, Check, HandCoins, Loader2, Mail, Pencil, Save, Trash2, Undo2, X, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useAuth } from '../../contexts/auth';
import { DeleteBillDialog } from './DeleteBillDialog';
import { useAppData, useAvatarOf, useBillAction, useBillDetail, useBillMailSender, useCancelBill, useUpdateBill } from '../../services/queries';
import { claimedWhen } from '../approvals/approval-groups';
import { BillWorkFooter, BillWorkNote } from './BillWork';
import { SHARE_LABEL, hasWork, shareKind, workOf, type ShareKind } from './bill-work';
import { SelectAvatar } from '../../components/ui/SelectAvatar';
import { SelectionHeader } from '../../components/ui/SelectionHeader';
import { SelectToggle } from '../../components/ui/SelectToggle';
import { useSelection } from '../../hooks/use-selection';
import { allIn, lockedKind, pickable, someIn } from '../../lib/selection';
import { useBillWork } from './use-bill-work';
import { BillSidePanel } from './BillSidePanel';
import { LockedReason } from './LockedReason';
import * as ui from '../../components/ui/styles';
import type { LinkFailure } from '../../lib/public-link';
import { Avatar } from '../../components/ui/Avatar';
import { MemberLink } from '../../components/MemberLink';
import { useModal } from '../../hooks/use-modal';
import { useFieldErrors } from '../../hooks/use-field-errors';
import { FieldError, FormError } from '../../components/ui/FieldError';
import { MoreMenu, type MoreMenuItem } from '../../components/ui/MoreMenu';
import { stageBadge } from './bill-stage';
import { dayVN } from '../../lib/format';

/** The order the people are shown in: what waits on the advancer first, then who has not paid, then who has. */
const PEOPLE_GROUPS: PaidStatus[] = ['PENDING', 'UNPAID', 'PAID'];
const GROUP_DOT: Record<PaidStatus, string> = { PAID: 'bg-emerald-600', PENDING: 'bg-brand-600', UNPAID: 'bg-amber-500' };

/** "Xác nhận" on a row waiting on the payer: one light button, not a filled one, so the screen keeps a single strong colour. */
const ROW_BUTTON =
  'inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-brand-200 bg-brand-50 px-3 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-9 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200 dark:hover:bg-brand-500/20 dark:focus-visible:ring-brand-400';

const FIELD = ui.field;

const money = formatMoney;

/** Which round a retry sends: the one with failures, the notice first. */
const retryKind = (rounds: BillMailRound[] | undefined): BillMailKind => (rounds?.find((r) => r.kind === 'notice' && r.failed > 0) ? 'notice' : rounds?.some((r) => r.kind === 'remind' && r.failed > 0) ? 'remind' : 'notice');

/**
 * `billId` null: a link that named no khoản this member may read (deleted, or never theirs, Plan CK). The
 * dialog still opens and says so, as it does when the khoản itself answers 404.
 */
export function BillDetailModal({ billId, failure = null, onClose }: { billId: number | null; failure?: LinkFailure | null; onClose: () => void }) {
  const dialogRef = useModal<HTMLDivElement>(onClose);
  const { data: bill, isPending: reading } = useBillDetail(billId);
  // A query that never runs stays pending: with no khoản to read there is nothing to wait for.
  const isPending = billId !== null && reading;
  const { can } = useAuth();
  // Xoá vĩnh viễn (Plan CG): administrators only, its own dialog over this one.
  const [deleting, setDeleting] = useState(false);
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
  const update = useUpdateBill();
  const cancel = useCancelBill();
  const doing = useBillWork(bill);
  const work = bill ? workOf(bill) : null;
  const choosable = (bill?.splits ?? []).filter((s) => shareKind(s) !== null);
  const lock = bill ? lockedKind(selection.selected, bill.splits, (s) => s.memberId, shareKind) : null;
  const chosen = (bill?.splits ?? []).filter((s) => selection.has(s.memberId));
  // Nothing chosen yet: the tick of all picks what waits on the payer first, then the cash ones.
  const firstKind: ShareKind | null = choosable.some((s) => shareKind(s) === 'report') ? 'report' : choosable.length > 0 ? 'cash' : null;
  const sameKind = choosable.filter((s) => shareKind(s) === (lock ?? firstKind));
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
  // A refused edit is written under its input, or at the top of the form (Plan CN 3).
  const fe = useFieldErrors({ prefix: 'bill-edit' });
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
    // Changed figures on an approved bill send it back to approval, whoever edits it (Plan AR): say so first.
    const reapproval = bill.canEditFully && !sameMoney && bill.status === 'OPEN';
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
    fe.clear();
    try {
      await update.mutateAsync({ billId: bill.billId, data });
      toast.success(reapproval ? 'Đã lưu, khoản đang chờ duyệt lại' : 'Đã lưu thay đổi');
      setEditing(false);
    } catch (e) {
      if (!handleAuthError(e)) fe.fail(e);
    }
  };

  const handleCancel = async () => {
    if (!bill) return;
    const reason = await confirm(
      `Huỷ khoản #${bill.billId}: ${bill.description} (${money(bill.total)})? ${bill.splits.length} người đang trong khoản này.`,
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
      await cancel.mutateAsync({ billId: bill.billId, reason: String(reason) });
      toast.success('Đã huỷ khoản');
      onClose();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  const unpaid = bill ? bill.splits.filter((x) => x.paidStatus === 'UNPAID').length : 0;
  const chip = bill ? stageBadge(bill.kind, bill.status) : null;

  /** The khoản's own ⋯ menu: everything done now and then, so the dialog keeps no row of buttons at its foot. */
  const menuItems: MoreMenuItem[] = bill
    ? [
        // A rejected khoản is edited and sent for approval again (Plan AR).
        ...(bill.canEditBasics ? [{ label: bill.status === 'REJECTED' ? 'Sửa và gửi duyệt lại' : 'Sửa khoản', icon: Pencil, onClick: () => setEditing(true), ...(!bill.canEditFully && bill.lockedReason ? { hint: bill.lockedReason } : {}) }] : []),
        ...(!bill.canEditBasics && bill.lockedReason && bill.status !== 'CANCELLED' ? [{ label: 'Sửa khoản', icon: Pencil, disabled: true, hint: bill.lockedReason, onClick: () => undefined }] : []),
        ...(bill.canUndoReimburse ? [{ label: 'Hoàn tác đã hoàn tiền', icon: Undo2, danger: true, disabled: doing.busy !== null, onClick: () => void doing.undoPayBack() }] : []),
        ...(bill.canRemind
          ? [{
              label: unpaid > 0 ? `Nhắc ${unpaid} người chưa trả` : 'Nhắc người chưa trả',
              icon: Bell,
              disabled: Boolean(bill.remindBlocked) || mail.isPending || unpaid === 0,
              ...(bill.remindBlocked ? { hint: bill.remindBlocked } : unpaid === 0 ? { hint: 'Mọi người đã trả hoặc đã báo thanh toán' } : {}),
              onClick: () => void sendMail('REMIND_UNPAID'),
            }]
          : []),
        ...(bill.canResend ? [{ label: 'Gửi lại thông báo', icon: Mail, disabled: mail.isPending, onClick: () => void sendMail('RESEND_ALL') }] : []),
        ...(bill.canCancel ? [{ label: 'Huỷ khoản', icon: Ban, danger: true, disabled: cancel.isPending, onClick: () => void handleCancel() }] : []),
        // Last, apart from Huỷ khoản: it cannot be undone.
        ...(can('bills.delete') ? [{ label: 'Xoá vĩnh viễn', icon: Trash2, danger: true, hint: 'Xoá cả lịch sử, không khôi phục được', onClick: () => setDeleting(true) }] : []),
      ]
    : [];

  const people = bill?.splits ?? [];
  const hasToConfirm = work ? work.toConfirm.length > 0 : false;

  /** One person's row: picture (their tick while choosing), name and a line under it, the amount, then the row's own actions. */
  const renderRow = (s: NonNullable<typeof bill>['splits'][number]) => {
    if (!bill) return null;
    const kind = shareKind(s);
    const open = pickable(lock, kind);
    const picking = selection.active && open && kind !== null;
    // Why a row cannot be ticked now: the kind chosen first rules the other out.
    const why = kind === 'cash' ? 'Chưa báo thanh toán, không chọn cùng' : 'Đã báo thanh toán, không chọn cùng';
    const menu: MoreMenuItem[] = [
      ...(s.canSettle ? [{ label: 'Ghi đã nhận tiền', icon: HandCoins, disabled: doing.busy !== null, onClick: () => void doing.settleShare(s) }] : []),
      ...(s.canReview ? [{ label: 'Chưa nhận được', icon: XCircle, danger: true, disabled: doing.busy !== null, onClick: () => void doing.refuseShare(s) }] : []),
      ...(s.canRevoke ? [{ label: 'Thu hồi xác nhận', icon: Undo2, danger: true, disabled: doing.busy !== null, onClick: () => void doing.revokeShare(s) }] : []),
      ...(s.canSettleOnBehalf ? [{ label: 'Ghi nhận thay người ứng', icon: HandCoins, disabled: doing.busy !== null, onClick: () => void doing.settleOnBehalf(s) }] : []),
    ];
    const sub = s.memberId === bill.payerId ? 'Người ứng' : s.paidStatus === 'PENDING' && s.claimedAt ? `Báo ${claimedWhen(s.claimedAt, Date.now())}` : '';
    return (
      <li
        key={s.memberId}
        onClick={picking ? () => selection.toggle(s.memberId) : undefined}
        className={`flex items-center gap-3 py-3 transition-colors ${picking ? 'cursor-pointer hover:bg-slate-50 dark:hover:bg-navy-700/40' : ''} ${selection.has(s.memberId) ? '!bg-brand-50 dark:!bg-brand-500/10' : ''} ${selection.active && !picking && kind !== null ? 'opacity-50' : ''}`}
      >
        <SelectAvatar selecting={selection.active} canSelect={kind !== null && open} checked={selection.has(s.memberId)} onChange={() => selection.toggle(s.memberId)} label={`Chọn ${s.memberName}`}>
          <Avatar name={s.memberName} url={avatarOf(s.memberId)} className="h-10 w-10 text-sm" />
        </SelectAvatar>
        <div className="min-w-0 flex-1">
          {/* While rows are chosen a row holds no link (Plan BN). */}
          <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100"><MemberLink memberId={s.memberId} plain={selection.active}>{s.memberName}</MemberLink></p>
          {(() => {
            const line = selection.active && !picking && kind !== null ? why : sub;
            return (
              <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold tabular-nums text-slate-700 sm:hidden dark:text-slate-200">{money(s.amount)}{line ? ', ' : ''}</span>
                {line}
              </p>
            );
          })()}
        </div>
        <span className="hidden text-sm font-bold tabular-nums text-slate-800 sm:inline dark:text-slate-100">{money(s.amount)}</span>
        {!selection.active && (s.canReview || menu.length > 0) && (
          <div className="flex shrink-0 items-center gap-1">
            {s.canReview && (
              <button type="button" onClick={() => void doing.confirmShare(s)} disabled={doing.busy !== null} className={ROW_BUTTON} aria-label={`Xác nhận đã nhận tiền của ${s.memberName}`}>
                {doing.busy === `ok:${s.memberId}` ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Check size={16} aria-hidden />} Xác nhận
              </button>
            )}
            {menu.length > 0 && <MoreMenu label={`Thao tác với phần của ${s.memberName}`} items={menu} />}
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/50 backdrop-blur-sm" onClick={onClose} />
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={billId === null ? 'Khoản' : `Khoản #${billId}`} className="modal-in relative flex max-h-[94vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-h-[90vh] sm:min-h-[30rem] sm:max-w-3xl sm:rounded-3xl lg:h-[min(46rem,90vh)] lg:max-w-5xl dark:bg-navy-800">
        {/* The head as the BKO dialog draws it: the title in the accent colour at the left, the round close at the right; the ⋯ menu beside it holds the rest. */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6 dark:border-navy-700">
          <div className="min-w-0">
            <h2 tabIndex={-1} data-autofocus className="flex flex-wrap items-center gap-2 text-lg font-bold text-brand-700 outline-none dark:text-brand-300">
              {billId === null ? 'Khoản' : `Khoản #${billId}`}
              {bill && <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${chip!.cls}`}>{chip!.label}</span>}
              {bill?.kind === 'reimburse' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600 dark:bg-navy-700 dark:text-slate-300">
                  <HandCoins size={12} aria-hidden /> Hoàn ứng
                </span>
              )}
            </h2>
            {bill && (
              <>
                <p className="mt-1 break-words text-base font-semibold text-slate-900 dark:text-slate-50">{bill.description}</p>
                {/* What the Thông tin tab held, under the title where it is read first (Plan CP 3). */}
                <dl className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:flex sm:flex-wrap sm:gap-x-5" data-testid="bill-facts">
                  {([
                    ['Tổng', money(bill.total)],
                    ['Ngày chi', dayVN(bill.date)],
                    ['Người ứng', bill.payerName, bill.payerId],
                    ['Người tạo', bill.createdByName, bill.createdById],
                    ...(bill.approvedByName ? [['Người duyệt', bill.approvedByName, bill.approvedById]] : []),
                    ...(bill.tag ? [[bill.tag.kind === 'event' ? 'Sự kiện' : 'Dự án', bill.tag.name]] : []),
                  ] as Array<[string, string, string?]>).map(([k, v, who]) => (
                    <div key={k} className="flex min-w-0 gap-1.5">
                      <dt className="shrink-0 text-slate-500 dark:text-slate-400">{k}</dt>
                      <dd className={`min-w-0 truncate font-medium text-slate-800 dark:text-slate-100 ${k === 'Tổng' ? 'tabular-nums' : ''}`}>{who ? <MemberLink memberId={who}>{v}</MemberLink> : v}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
          </div>
          <div className="-mt-1 flex shrink-0 items-center gap-1.5">
            {bill && !editing && menuItems.length > 0 && <MoreMenu label="Thao tác với khoản" items={menuItems} />}
            <button
              onClick={onClose}
              aria-label="Đóng"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-slate-300 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:border-navy-600 dark:text-slate-300 dark:hover:bg-navy-700 dark:focus-visible:ring-brand-400"
            >
              <X size={18} aria-hidden />
            </button>
          </div>
        </div>

        {billId === null && failure ? (
          // The link could not be looked up (a network blip, a 5xx), which says nothing about the khoản: try again.
          <div className="flex-1 px-5 py-10 text-center sm:px-6" data-testid="bill-link-failed" role="alert">
            <p className="text-sm text-slate-600 dark:text-slate-300">Chưa mở được khoản này: {failure.message}</p>
            <button type="button" onClick={failure.retry} className={`${ui.button.secondary} mt-4`}>
              Thử lại
            </button>
          </div>
        ) : !isPending && !bill ? (
          // A link to a khoản deleted since (an old mail, a notification), or one this member may not read.
          <p className="flex-1 px-5 py-10 text-center text-sm text-slate-600 sm:px-6 dark:text-slate-300" data-testid="bill-gone">Khoản này không còn hoặc bạn không xem được.</p>
        ) : isPending || !bill ? (
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-5 py-5 sm:px-6">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-10 animate-pulse rounded-xl bg-slate-200 dark:bg-navy-700" />
            ))}
          </div>
        ) : editing ? (
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
            <div className="mx-auto max-w-xl space-y-4">
              <FormError id={fe.formErrorId} message={fe.formError} />
              <div>
                <label htmlFor="bill-edit-description" className={ui.label}>Nội dung chi</label>
                <input {...fe.props('description')} value={desc} onChange={(e) => { setDesc(e.target.value); fe.touch('description'); }} className={FIELD} />
                <FieldError {...fe.slot('description')} />
              </div>
              <div>
                <label htmlFor="bill-edit-date" className={ui.label}>Ngày</label>
                <input {...fe.props('date')} type="date" value={date} onChange={(e) => { setDate(e.target.value); fe.touch('date'); }} className={FIELD} />
                <FieldError {...fe.slot('date')} />
              </div>

              {bill.canEditFully ? (
                <>
                  <div>
                    <label htmlFor="bill-edit-amount" className={ui.label}>Số tiền</label>
                    <input
                      {...fe.props('amount')}
                      type="number"
                      value={amount}
                      onChange={(e) => { setAmount(e.target.value); fe.touch('amount'); }}
                      className={`${FIELD} font-bold text-brand-700 dark:text-brand-400`}
                    />
                    <FieldError {...fe.slot('amount')} />
                  </div>
                  {bill.kind === 'split' && (
                  <>
                  <div>
                    <label htmlFor="bill-edit-payer" className={ui.label}>Người ứng tiền</label>
                    <select {...fe.props('payer')} value={payer} onChange={(e) => { setPayer(e.target.value); fe.touch('payer'); }} className={`${FIELD} pr-9`}>
                      {/* A new payer needs a complete bank account; the one already on the bill may stay. */}
                      {members.filter((m) => m.bankReady || m.memberId === bill.payerId).map((m) => (
                        <option key={m.memberId} value={m.memberId}>{m.fullName}</option>
                      ))}
                    </select>
                    <FieldError {...fe.slot('payer')} />
                  </div>
                  <div>
                    <p className="mb-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                      Thành viên ({selected.length}), chia đều
                    </p>
                    <div id="bill-edit-members" tabIndex={-1} aria-describedby={fe.props('members')['aria-describedby']} className={`grid max-h-72 gap-1 overflow-y-auto rounded-xl border p-2 outline-none sm:grid-cols-2 ${fe.slot('members').message ? 'border-rose-600 dark:border-rose-400' : 'border-slate-200 dark:border-navy-700'}`}>
                      {members.map((m) => (
                        <label key={m.memberId} className="flex cursor-pointer items-center gap-2 rounded-lg p-1.5 hover:bg-slate-50 dark:hover:bg-navy-700">
                          <input
                            type="checkbox"
                            checked={selected.includes(m.memberId)}
                            onChange={() => {
                              fe.touch('members');
                              setSelected((prev) =>
                                prev.includes(m.memberId) ? prev.filter((x) => x !== m.memberId) : [...prev, m.memberId],
                              );
                            }}
                          />
                          <span className="text-sm text-slate-700 dark:text-slate-200">{m.fullName}</span>
                        </label>
                      ))}
                    </div>
                    <FieldError {...fe.slot('members')} />
                  </div>
                  </>
                  )}
                </>
              ) : (
                <LockedReason bill={bill} className="rounded-xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-500/30 dark:bg-amber-500/10" />
              )}
            </div>
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto lg:overflow-hidden">
            {/* The work at the left, the record at the right (Plan BW); from lg each scrolls on its own inside a dialog of fixed height, so nothing jumps between tabs. */}
            <div className="grid gap-5 px-5 pt-5 sm:px-6 lg:h-full lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[minmax(0,1fr)] lg:gap-0 lg:pr-0 lg:pt-0">
              <div className="scroll-inset min-w-0 space-y-5 lg:overflow-y-auto lg:py-5 lg:pr-6">
                {work && hasWork(work) && <BillWorkNote bill={bill} work={work} />}

                {bill.cancelReason && (
                  <p className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600 dark:bg-navy-900 dark:text-slate-300">
                    <Ban size={14} className="mt-1 shrink-0" aria-hidden /> Lý do huỷ: {bill.cancelReason}
                  </p>
                )}

                {bill.kind === 'reimburse' ? (
                  <div className="rounded-xl border border-slate-200 p-4 text-base dark:border-navy-700" data-testid="reimburse-box">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-700 dark:text-slate-200">
                      Quỹ CLB hoàn cho <Avatar name={bill.payerName} url={avatarOf(bill.payerId)} className="h-8 w-8 text-sm" />
                      <strong><MemberLink memberId={bill.payerId}>{bill.payerName}</MemberLink></strong>: <strong className="tabular-nums">{money(bill.total)}</strong>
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
                    {/* How much is in, in one line and a thin bar. */}
                    {(() => {
                      const paidSum = people.filter((x) => x.paidStatus === 'PAID').reduce((t, x) => t + x.amount, 0);
                      const share = bill.total ? Math.min(100, Math.round((paidSum / bill.total) * 100)) : 0;
                      const waiting = people.filter((x) => x.paidStatus !== 'PAID').length;
                      return (
                        <div data-testid="bill-figures">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                            <p className="text-sm text-slate-600 dark:text-slate-300">
                              <strong className="text-lg font-bold tabular-nums text-slate-900 dark:text-slate-50">{money(paidSum)}</strong> đã thu trên {money(bill.total)}
                            </p>
                            <p className="text-sm text-slate-500 dark:text-slate-400">{waiting > 0 ? `${waiting} người chưa thanh toán xong` : 'Đã thu đủ'}</p>
                          </div>
                          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-navy-700" role="progressbar" aria-label="Đã thu" aria-valuenow={share} aria-valuemin={0} aria-valuemax={100}>
                            <div className="h-full rounded-full bg-emerald-600" style={{ width: `${share}%` }} />
                          </div>
                        </div>
                      );
                    })()}

                    <section aria-labelledby="bill-people-title" data-testid="bill-people">
                      {/* The list's head: the title and Chọn; while choosing the bar takes its place, in the same height, and sticks to the top. */}
                      {selection.active ? (
                        <SelectionHeader
                          count={selection.count}
                          noun="người"
                          total={sameKind.length}
                          checked={allIn(selection.selected, sameKindIds)}
                          some={someIn(selection.selected, sameKindIds)}
                          onToggleAll={() => selection.toggleEvery(sameKindIds)}
                          busy={doing.busy !== null}
                          hint="Chọn người cần xử lý"
                          onCancel={selection.exit}
                          primary={
                            lock === 'report'
                              ? { label: `Xác nhận ${selection.count}`, icon: Check, onClick: () => void runChosen(doing.confirmMany) }
                              : lock === 'cash'
                                ? { label: `Ghi đã nhận ${selection.count}`, onClick: () => void runChosen(doing.settleMany) }
                                : undefined
                          }
                          more={lock === 'report' ? [{ label: `Chưa nhận được ${selection.count}`, icon: XCircle, danger: true, onClick: () => void runChosen(doing.refuseMany) }] : []}
                        />
                      ) : (
                        <div className="flex min-h-12 items-center justify-between gap-3">
                          <h3 id="bill-people-title" className="text-sm font-bold text-slate-800 dark:text-slate-100">Người trong khoản ({people.length})</h3>
                          {choosable.length > 0 && <SelectToggle quiet active={false} onEnter={selection.enter} onExit={selection.exit} label="Chọn nhiều người để xử lý cùng lúc" />}
                        </div>
                      )}
                      <div className="mt-2 space-y-5">
                        {PEOPLE_GROUPS.map((status) => {
                          const group = people.filter((x) => x.paidStatus === status);
                          if (group.length === 0) return null;
                          const sum = group.reduce((t, x) => t + x.amount, 0);
                          const name = status === 'PENDING' && hasToConfirm ? 'Chờ bạn xác nhận' : SHARE_LABEL[status];
                          return (
                            <div key={status}>
                              <p className="flex items-center justify-between gap-3 border-b border-slate-100 pb-1.5 text-[13px] font-bold text-slate-700 dark:border-navy-700 dark:text-slate-200">
                                <span className="flex items-center gap-2">
                                  <span aria-hidden className={`h-2 w-2 rounded-full ${GROUP_DOT[status]}`} />
                                  {name}
                                  <span className="font-semibold text-slate-500 dark:text-slate-400">({group.length})</span>
                                </span>
                                <span className="tabular-nums text-slate-500 dark:text-slate-400">{money(sum)}</span>
                              </p>
                              <ul className="divide-y divide-slate-100 dark:divide-navy-700">{group.map(renderRow)}</ul>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  </>
                )}
              </div>

              <BillSidePanel
                bill={bill}
                mail={{ retrying: mail.isPending && mail.variables?.action === 'RETRY_FAILED', onRetry: () => void sendMail('RETRY_FAILED') }}
              />
            </div>
          </div>
        )}

        {/* The foot only when there is a decision on the whole khoản, or an edit to save; everything else is in the ⋯ menu. */}
        {bill && editing && (
          <div className="flex gap-2 border-t border-slate-100 px-5 py-4 sm:px-6 dark:border-navy-700">
            <button onClick={() => setEditing(false)} className={`${ui.button.secondary} flex-1`}>Huỷ sửa</button>
            <button onClick={() => void handleSave()} disabled={update.isPending} className={`${ui.button.primary} flex-1`}>
              {update.isPending ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Lưu
            </button>
          </div>
        )}
        {bill && !editing && work && <BillWorkFooter work={work} doing={doing} />}
      </div>
      {bill && deleting && (
        <DeleteBillDialog
          facts={{ billId: bill.billId, description: bill.description, total: bill.total, people: bill.splits.length, paid: bill.splits.filter((x) => x.paidStatus === 'PAID').length, reimbursed: bill.kind === 'reimburse' && bill.status === 'DONE' }}
          onClose={() => setDeleting(false)}
          onDeleted={onClose}
        />
      )}
    </div>
  );
}
