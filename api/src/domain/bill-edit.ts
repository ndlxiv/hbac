import { archiveStatement } from '../db/archive';
import { billMailStatusQuery, summariseRounds, type StatusRow } from './bill-mail';
import { MAIL_PAUSE_KEY } from './campaigns';
import type { BillDetail, BillSplitDetail, Me, UpdateBillInput } from '@hbac/contract';
import { billActions, shareActions, vnDate, vnIso, formatMoney } from '@hbac/contract';
import { getConfigValue } from '../db/config';
import { can } from './rbac';
import { logEvent } from '../db/log';
import type { BillRow } from '../db/types';
import type { Env } from '../env';
import { badRequest, forbidden, notFound, fieldError } from '../lib/errors';
import { transferContent, vietQrUrl } from '../lib/qr';
import { assertPayerBank, billMailRule, sanitizeBillBasics, splitEqually, zeroShareProblem, type PayerRow } from './bills';
import { REASON_MAX, revokeRule } from './approvals';
import { billEventsQuery, recordBillEvent, type BillEventRow } from '../db/bill-events';
import { buildTimeline } from './bill-timeline';
import { billCancelled, billChanged, billPendingApproval } from './events';
import { ineligibleForNewBill } from './membership';
import { TAG_COLUMNS, TAG_JOINS, attachmentsQuery, mayAttach, toAttachments, type AttachmentRow, ownReimbursementProblem, toTag, undoReimburseOpen, type TagRow } from './reimburse';

/**
 * Editing and cancelling bills.
 *
 * This is the escape hatch the system did not have. An admin-created bill went
 * straight to OPEN, and rejectBill only ever applied to PENDING_APPROVAL — so a
 * mistyped amount was permanent, and the reminder cron kept chasing people for
 * it every day.
 */

interface SplitRowWithName {
  member_id: number;
  full_name: string;
  amount: number;
  paid_status: 'PAID' | 'UNPAID' | 'PENDING';
  paid_date: string | null;
  claimed_at: string | null;
}

async function loadBill(env: Env, billId: number) {
  const bill = await env.DB.prepare('SELECT * FROM bills WHERE id = ?').bind(billId).first<BillRow & {
    cancelled_at: string | null;
    cancel_reason: string | null;
  }>();
  if (!bill) throw notFound(`Không tìm thấy Khoản #${billId}.`);

  const { results: splits } = await env.DB.prepare(`
    SELECT s.member_id, m.full_name, s.amount, s.paid_status, s.paid_date, s.claimed_at
    FROM splits s JOIN members m ON m.id = s.member_id
    WHERE s.bill_id = ? ORDER BY m.full_name`).bind(billId).all<SplitRowWithName>();

  return { bill, splits };
}

/** Whether an edit would change the total, the payer, who is on the bill or anyone's share. */
export function moneyDiffers(
  bill: Pick<BillRow, 'total_amount' | 'paid_by_member_id'>,
  splits: ReadonlyArray<{ member_id: number | string; amount: number }>,
  data: Pick<UpdateBillInput, 'totalAmount' | 'paidByMemberId' | 'selectedMembers' | 'splitType' | 'customAmounts'>,
): boolean {
  const total = data.totalAmount === undefined ? bill.total_amount : Math.round(Number(data.totalAmount));
  if (total !== bill.total_amount) return true;
  if (String(data.paidByMemberId ?? bill.paid_by_member_id) !== String(bill.paid_by_member_id)) return true;
  const ids = data.selectedMembers ? [...new Set(data.selectedMembers.map(String))] : splits.map((s) => String(s.member_id));
  const now = new Map(splits.map((s) => [String(s.member_id), s.amount]));
  if (ids.length !== now.size || ids.some((id) => !now.has(id))) return true;
  const next = data.splitType === 2
    ? new Map(ids.map((id) => [id, Math.round(Number(data.customAmounts?.[id]) || 0)]))
    : data.splitType === 1 ? splitEqually(total, ids) : now;
  return ids.some((id) => next.get(id) !== now.get(id));
}

/**
 * Who may touch a bill.
 *
 * Creator or a holder of bills.approve — unlike payment approval, which is the payer alone. The
 * difference is what the actor can verify: only the payer can know whether
 * money reached their account, but anyone with the record in front of them can
 * see that a bill says 500k when it should say 50k.
 */
function assertMayEdit(bill: BillRow, actor: Me): void {
  const isCreator = String(bill.created_by) === String(actor.memberId);
  if (!isCreator && !can(actor, 'bills.approve')) {
    throw forbidden(`khoản #${bill.id} do thành viên ${bill.created_by} tạo`);
  }
}

/**
 * What is allowed, given how far the money has actually moved.
 *
 * The payer's OWN share is excluded from every count. It is written as PAID at
 * creation because nobody owes themselves anything — it is bookkeeping, not a
 * transfer. Counting it would mean every bill has a paid share from the moment
 * it exists, so nothing could ever be fully edited or cancelled and this whole
 * escape hatch would never open.
 */
function permissions(bill: BillRow, splits: SplitRowWithName[]) {
  const fromOthers = splits.filter((s) => String(s.member_id) !== String(bill.paid_by_member_id));
  const paid = fromOthers.filter((s) => s.paid_status === 'PAID');
  const pending = fromOthers.filter((s) => s.paid_status === 'PENDING');
  // A rejected khoản is edited and sent for approval again (Plan AR); only a cancelled one is closed for good.
  if (bill.status === 'CANCELLED') {
    return { canEditFully: false, canEditBasics: false, canCancel: false, lockedReason: 'Khoản đã đóng.' };
  }
  if (bill.status === 'REJECTED') {
    return { canEditFully: true, canEditBasics: true, canCancel: false, lockedReason: 'Khoản bị từ chối: sửa rồi lưu để gửi duyệt lại.' };
  }

  if (paid.length > 0) {
    // Money has actually changed hands. Amounts become history, not a draft;
    // and cancelling would erase the record of a transfer the system cannot
    // reverse.
    // The names travel apart (Plan CP 2): a screen shows a few and "và N người khác", never forty in a sentence.
    return {
      canEditFully: false,
      canEditBasics: true,
      canCancel: false,
      lockedReason: `${paid.length} người đã trả: chỉ sửa được nội dung và ngày, muốn huỷ thì hoàn tiền cho họ trước.`,
      lockedNames: paid.map((s) => s.full_name),
    };
  }

  if (pending.length > 0) {
    // Cancelling would drop money someone says they sent (Plan AR): the payer answers each report first.
    return {
      canEditFully: false,
      canEditBasics: true,
      canCancel: false,
      lockedReason: `${pending.length} người đã báo chuyển, chờ xác nhận: chưa đổi được số tiền hay huỷ khoản.`,
      lockedNames: pending.map((s) => s.full_name),
    };
  }

  return { canEditFully: true, canEditBasics: true, canCancel: true };
}

/** What the bill page offers for its mail (Plan Y): the same rule the action enforces. */
function mailFlags(actor: Me, bill: BillRow, approver: boolean): Pick<BillDetail, 'canRemind' | 'canResend' | 'remindBlocked'> {
  if (bill.status !== 'OPEN') return { canRemind: false, canResend: false };
  const who = { memberId: actor.memberId, approver };
  const today = vnDate(Date.now());
  const remind = billMailRule(who, bill, 'REMIND_UNPAID', today);
  const resend = billMailRule(who, bill, 'RESEND_ALL', today);
  return { canRemind: !remind.forbidden, canResend: !resend.forbidden, ...(remind.wait ? { remindBlocked: remind.wait } : {}) };
}

/**
 * Who may read a khoản: anyone on it (its people, its payer, its creator), an approver, a holder of bills.viewAll
 * (Plan BV: Thu/Chi, Toàn CLB, read only), and whoever pays the fund back for a reimbursement (fund.pay, Plan AR).
 */
function mayReadBill(actor: Me, bill: { paid_by_member_id: number | string; created_by: number | string; kind: string }, memberIds: Array<number | string>): boolean {
  const me = String(actor.memberId);
  return (
    memberIds.some((id) => String(id) === me) ||
    String(bill.paid_by_member_id) === me ||
    String(bill.created_by) === me ||
    can(actor, 'bills.approve') ||
    can(actor, 'bills.viewAll') ||
    (bill.kind === 'reimburse' && can(actor, 'fund.pay'))
  );
}

/**
 * The same check as the khoản's dialog, for a link to it (Plan CK): two small reads, not the whole detail the dialog
 * reads right after. True when the khoản exists and the actor may read it.
 */
export async function canReadBill(env: Env, actor: Me, billId: number): Promise<boolean> {
  const [bill, people] = await env.DB.batch([
    env.DB.prepare('SELECT paid_by_member_id, created_by, kind FROM bills WHERE id = ?').bind(billId),
    env.DB.prepare('SELECT member_id FROM splits WHERE bill_id = ?').bind(billId),
  ]);
  const row = (bill?.results?.[0] ?? null) as { paid_by_member_id: number; created_by: number; kind: string } | null;
  if (!row) return false;
  return mayReadBill(actor, row, ((people?.results ?? []) as Array<{ member_id: number }>).map((p) => p.member_id));
}

export async function getBillDetail(env: Env, actor: Me, billId: number): Promise<BillDetail> {
  // Everything the dialog shows in one D1 round trip (Plan CO 2, 28/11/2026): it was the bill, then its people, then
  // five reads side by side, then the proof and the club's name, each waiting on the last (297 ms on staging, the
  // slowest read). What the caller may not see is read too and dropped below; nothing of it leaves unless allowed.
  const db = env.DB;
  type Names = TagRow & {
    payer: string; payer_active: number; creator: string; reimbursed_by_name: string | null; approver: string | null; canceller: string | null;
    bank_code: string | null; bank_number: string | null; bank_owner: string | null;
  };
  const [read, pause] = await Promise.all([
    db.batch([
      db.prepare('SELECT * FROM bills WHERE id = ?').bind(billId),
      db.prepare(`
        SELECT s.member_id, m.full_name, s.amount, s.paid_status, s.paid_date, s.claimed_at
        FROM splits s JOIN members m ON m.id = s.member_id
        WHERE s.bill_id = ? ORDER BY m.full_name`).bind(billId),
      db.prepare(`
        SELECT p.full_name AS payer, p.active AS payer_active, p.bank_code, p.bank_number, p.bank_owner, c.full_name AS creator,
               r.full_name AS reimbursed_by_name, ap.full_name AS approver, cx.full_name AS canceller, ${TAG_COLUMNS}
        FROM bills b JOIN members p ON p.id = b.paid_by_member_id JOIN members c ON c.id = b.created_by
        LEFT JOIN members r ON r.id = b.reimbursed_by LEFT JOIN members ap ON ap.id = b.approved_by
        LEFT JOIN members cx ON cx.id = b.cancelled_by ${TAG_JOINS}
        WHERE b.id = ?`).bind(billId),
      db.prepare(`
        SELECT h.rejected_at, h.reason, m.full_name, h.rejected_by FROM rejection_history h JOIN members m ON m.id = h.rejected_by
        WHERE h.bill_id = ? ORDER BY h.id`).bind(billId),
      billEventsQuery(db, billId),
      attachmentsQuery(db, billId),
      billMailStatusQuery(db, billId),
      db.prepare("SELECT value FROM system_config WHERE key = 'CLUB_NAME'"),
    ]),
    env.CACHE.get(MAIL_PAUSE_KEY),
  ]);
  const rows = <T,>(i: number) => (read[i]?.results ?? []) as T[];
  const bill = rows<BillRow & { cancelled_at: string | null; cancel_reason: string | null }>(0)[0];
  if (!bill) throw notFound(`Không tìm thấy Khoản #${billId}.`);
  const splits = rows<SplitRowWithName>(1);
  const names = rows<Names>(2)[0] ?? null;
  const rejected = { results: rows<{ rejected_at: string; reason: string; full_name: string; rejected_by: number }>(3) };
  const events = rows<BillEventRow>(4);
  const attachmentRows = rows<AttachmentRow>(5);
  const attachments = toAttachments(attachmentRows);

  // Anyone on the bill may look at it; only the creator or an admin gets
  // action flags set.
  const isPayer = String(bill.paid_by_member_id) === String(actor.memberId);
  const isCreator = String(bill.created_by) === String(actor.memberId);
  const approver = can(actor, 'bills.approve');
  if (!mayReadBill(actor, bill, splits.map((s) => s.member_id))) throw forbidden(`khoản #${billId}`);

  const mayEdit = isCreator || approver;
  const perms = permissions(bill, splits);

  // The bill's mail (Plan BM): its creator, its payer and approvers see who got it.
  const seesMail = isCreator || isPayer || approver;
  const mail = seesMail && bill.kind === 'split' ? summariseRounds(rows<StatusRow>(6), Number(pause ?? 0)) : null;
  const clubName = rows<{ value: string }>(7)[0]?.value || 'HBAC';

  const live = bill.status === 'OPEN' || bill.status === 'DONE';
  const pending = bill.status === 'PENDING_APPROVAL';
  const ownProblem = approver && pending ? ownReimbursementProblem(actor, bill) : null;
  // Paying the club's money back is fund.pay ("Chi quỹ CLB", Plan AR), with the transfer attached first.
  const funder = can(actor, 'fund.pay');
  const canMarkReimbursed = funder && bill.kind === 'reimburse' && bill.status === 'OPEN' && !ownReimbursementProblem(actor, bill);
  const needsProof = canMarkReimbursed && !attachmentRows.some((a) => String(a.uploaded_by) === String(actor.memberId));
  const canUndoReimburse = funder && bill.kind === 'reimburse' && bill.status === 'DONE' && undoReimburseOpen(bill.reimbursed_at, Date.now());
  // An approver records shares for a payer whose account is locked (Plan AR).
  const onBehalf = approver && live && names?.payer_active === 0;
  let refund: BillDetail['refund'];
  if (canMarkReimbursed && names) {
    const club = clubName;
    const bank = { bankCode: names.bank_code ?? '', bankNumber: names.bank_number ?? '', bankOwner: names.bank_owner ?? '' };
    const content = transferContent(club, bill.id, names.payer);
    refund = { ...bank, qrUrl: vietQrUrl(bank, bill.total_amount, content), transferContent: content };
  }

  const detail: Omit<BillDetail, 'actions'> = {
    billId: bill.id,
    kind: bill.kind,
    tag: names ? toTag(names) : null,
    attachments,
    canAttach: mayAttach(actor, bill),
    ...(bill.reimbursed_at ? { reimbursedAt: vnIso(bill.reimbursed_at), reimbursedByName: names?.reimbursed_by_name ?? '' } : {}),
    canMarkReimbursed,
    ...(needsProof ? { reimburseNeedsProof: true } : {}),
    ...(canUndoReimburse ? { canUndoReimburse: true } : {}),
    ...(refund ? { refund } : {}),
    ...mailFlags(actor, bill, approver),
    ...(mail && mail.length > 0 ? { mail } : {}),
    canRetryMail: seesMail && bill.status === 'OPEN' && Boolean(mail?.some((r) => r.failed > 0)),
    description: bill.description,
    total: bill.total_amount,
    date: bill.bill_date,
    status: bill.status,
    splitType: (bill.split_type === 2 ? 2 : 1) as 1 | 2,
    payerId: String(bill.paid_by_member_id),
    payerName: names?.payer ?? '',
    createdByName: names?.creator ?? '',
    createdById: String(bill.created_by),
    createdAt: vnIso(bill.created_at),
    ...(bill.approved_at ? { approvedAt: vnIso(bill.approved_at) } : {}),
    ...(names?.approver ? { approvedByName: names.approver, ...(bill.approved_by != null ? { approvedById: String(bill.approved_by) } : {}) } : {}),
    canApprove: approver && pending && !ownProblem,
    canReject: approver && pending,
    ...(ownProblem ? { approveBlocked: ownProblem } : {}),
    timeline: buildTimeline({
      createdAt: bill.created_at, createdByName: names?.creator ?? '', createdById: bill.created_by,
      approvedAt: bill.approved_at, approvedByName: names?.approver, approvedById: bill.approved_by,
      rejections: rejected.results.map((r) => ({ at: r.rejected_at, byName: r.full_name, byId: r.rejected_by, reason: r.reason })),
      events: events.map((e) => ({ kind: e.kind, at: e.at, memberId: e.member_id, memberName: e.member_name, actorName: e.actor_name, actorId: e.actor_id, note: e.note })),
      payerId: bill.paid_by_member_id, payerName: names?.payer ?? '',
      splits: splits.map((s) => ({ memberId: s.member_id, memberName: s.full_name, status: s.paid_status, claimedAt: s.claimed_at, paidDate: s.paid_date })),
      reimbursedAt: bill.reimbursed_at, reimbursedByName: names?.reimbursed_by_name, reimbursedById: bill.reimbursed_by,
      cancelledAt: bill.cancelled_at, cancelledByName: names?.canceller, cancelledById: bill.cancelled_by, cancelReason: bill.cancel_reason,
    }),
    splits: splits.map<BillSplitDetail>((s) => {
      const others = String(s.member_id) !== String(bill.paid_by_member_id);
      const share: Omit<BillSplitDetail, 'actions'> = {
        memberId: String(s.member_id),
        memberName: s.full_name,
        amount: s.amount,
        paidStatus: s.paid_status,
        ...(s.paid_date ? { paidDate: s.paid_date } : {}),
        ...(s.claimed_at && s.paid_status !== 'UNPAID' ? { claimedAt: vnIso(s.claimed_at) } : {}),
        ...(isPayer && live && others && s.paid_status === 'PENDING' ? { canReview: true } : {}),
        ...(isPayer && live && others && s.paid_status === 'UNPAID' ? { canSettle: true } : {}),
        ...(live && others && s.paid_status === 'PAID' && !revokeRule({ isPayer, approver }, s.paid_date) ? { canRevoke: true } : {}),
        ...(onBehalf && others && s.paid_status !== 'PAID' ? { canSettleOnBehalf: true } : {}),
      };
      return { ...share, actions: shareActions(share) };
    }),
    canEditFully: mayEdit && perms.canEditFully,
    canEditBasics: mayEdit && perms.canEditBasics,
    canCancel: mayEdit && perms.canCancel,
    ...(perms.lockedReason ? { lockedReason: perms.lockedReason } : {}),
    ...('lockedNames' in perms && perms.lockedNames?.length ? { lockedNames: perms.lockedNames } : {}),
    ...(bill.cancel_reason ? { cancelReason: bill.cancel_reason } : {}),
  };
  // The list the screen draws (Plan CY 1), from the same rules as the flags; the actions themselves check again.
  return { ...detail, actions: billActions(detail, { canDelete: can(actor, 'bills.delete') }) };
}

export async function updateBill(
  env: Env,
  actor: Me,
  billId: number,
  data: UpdateBillInput,
): Promise<{ success: true }> {
  const { bill, splits } = await loadBill(env, billId);
  assertMayEdit(bill, actor);

  const perms = permissions(bill, splits);
  if (!perms.canEditBasics) throw badRequest(perms.lockedReason ?? 'Khoản này không sửa được.');

  const { description, date } = sanitizeBillBasics(data?.description, data?.date);

  // Money changes only when the total, the payer or someone's share actually
  // differs: re-sending the same figures with a new description is not one.
  const wantsAmountChange =
    (data.totalAmount !== undefined || data.selectedMembers !== undefined || data.paidByMemberId !== undefined) &&
    moneyDiffers(bill, splits, data);

  if (wantsAmountChange && !perms.canEditFully) {
    throw badRequest(perms.lockedReason ?? 'Không đổi được số tiền khi đã có người thanh toán.');
  }
  // Alumni settle old bills; re-splitting one is starting a new debt, which createBill refuses them.
  if (wantsAmountChange && actor.status === 'alumni') {
    throw badRequest('Cựu thành viên chỉ sửa được nội dung và ngày của khoản, không đổi số tiền hay người chia.');
  }

  const before = `"${bill.description}" ${bill.total_amount} ${bill.bill_date}`;
  const wasLive = bill.status === 'OPEN' || bill.status === 'DONE';
  // A rejected khoản, once edited, is sent for approval again (Plan AR); its earlier rejections stay in the history.
  const resubmit = bill.status === 'REJECTED';

  if (!wantsAmountChange) {
    await env.DB.prepare(`UPDATE bills SET description = ?, bill_date = ?${resubmit ? ", status = 'PENDING_APPROVAL'" : ''} WHERE id = ?`)
      .bind(description, date, billId)
      .run();
    if (resubmit) {
      await logEvent(env.DB, 'INFO', 'RESUBMIT_BILL', `#${billId} ${before} → "${description}" ${date}`, actor.fullName);
      await recordBillEvent(env.DB, { billId, kind: 'edited', actorId: Number(actor.memberId), note: 'Sửa sau khi bị từ chối, gửi duyệt lại' });
      await billPendingApproval(env, billId);
      return { success: true };
    }
    await logEvent(env.DB, 'INFO', 'UPDATE_BILL', `#${billId} ${before} → "${description}" ${date}`, actor.fullName);
    if (description !== bill.description || date !== bill.bill_date) await recordBillEvent(env.DB, { billId, kind: 'edited', actorId: Number(actor.memberId), note: 'Sửa nội dung hoặc ngày' });
    await billChanged(env, billId, actor.memberId, wasLive);
    return { success: true };
  }

  // A reimbursement has no splits: only its total changes, and a new total on an
  // approved one goes back to approval (its owner can never approve it).
  if (bill.kind === 'reimburse') {
    const total = Math.round(Number(data.totalAmount ?? bill.total_amount));
    if (!Number.isFinite(total) || total <= 0) throw fieldError('amount', 'Số tiền phải lớn hơn 0.');
    // A new total always goes back to approval (Plan AR), whoever edits it, and a rejected one is sent again.
    const status = bill.status === 'OPEN' || resubmit ? 'PENDING_APPROVAL' : bill.status;
    await env.DB.prepare('UPDATE bills SET description = ?, bill_date = ?, total_amount = ?, status = ? WHERE id = ?')
      .bind(description, date, total, status, billId)
      .run();
    await logEvent(env.DB, 'INFO', 'UPDATE_REIMBURSE', `#${billId} ${before} → "${description}" ${total} ${date}${status !== bill.status ? ', chờ duyệt lại' : ''}`, actor.fullName);
    await recordBillEvent(env.DB, { billId, kind: 'edited', actorId: Number(actor.memberId), note: `Đổi số tiền${status !== bill.status ? ', chờ duyệt lại' : ''}` });
    if (status !== bill.status) await billPendingApproval(env, billId);
    return { success: true };
  }

  // Full edit: revalidate exactly as creation does, then replace the splits.
  const total = Math.round(Number(data.totalAmount));
  const memberIds = [...new Set((data.selectedMembers ?? []).map(String))];
  const splitType = data.splitType === 2 ? 2 : 1;
  const payerId = String(data.paidByMemberId ?? bill.paid_by_member_id);
  // A new payer is checked like one on a new bill; the one already on it may stay.
  if (payerId !== String(bill.paid_by_member_id)) {
    const payer = await env.DB.prepare('SELECT full_name, status, active, bank_code, bank_number, bank_owner FROM members WHERE id = ?')
      .bind(Number(payerId))
      .first<PayerRow>();
    if (!payer) throw fieldError('payer', 'Người ứng tiền không tồn tại.');
    if (ineligibleForNewBill([payer]).length > 0) throw fieldError('payer', `${payer.full_name} không còn là thành viên nên không ứng tiền được.`);
    assertPayerBank(payer);
  }
  // New amounts or people on an approved bill go back through approval, whoever edits it (Plan AR: an approver no
  // longer re-opens their own change), and a rejected one is sent again. Otherwise a 50k bill, once approved, could
  // be turned into any debt at all.
  const status = bill.status === 'OPEN' || resubmit ? 'PENDING_APPROVAL' : bill.status;

  if (!Number.isFinite(total) || total <= 0) throw fieldError('amount', 'Số tiền phải lớn hơn 0.');
  if (memberIds.length === 0) throw fieldError('members', 'Chưa chọn thành viên nào.');

  let amounts: Map<string, number>;
  if (splitType === 2) {
    amounts = new Map(memberIds.map((id) => [id, Math.round(Number(data.customAmounts?.[id]) || 0)]));
    const sum = [...amounts.values()].reduce((a, b) => a + b, 0);
    if (sum !== total) {
      throw fieldError('members', `Tổng chia (${formatMoney(sum)}) khác tổng khoản (${formatMoney(total)}).`);
    }
  } else {
    amounts = splitEqually(total, memberIds);
  }
  const zero = zeroShareProblem(amounts);
  if (zero) throw fieldError('members', zero);

  const { results: memberRows } = await env.DB.prepare(
    `SELECT id, full_name, status, active FROM members WHERE id IN (${memberIds.map(() => '?').join(',')})`,
  ).bind(...memberIds.map(Number)).all<{ id: number; full_name: string; status: string; active: number }>();
  if (memberRows.length !== memberIds.length) throw fieldError('members', 'Có thành viên không tồn tại.');
  // Someone already on the bill may stay on it; nobody new who has left the club may be added.
  const onBill = new Set(splits.map((s) => String(s.member_id)));
  const offBill = ineligibleForNewBill(memberRows.filter((r) => !onBill.has(String(r.id))));
  if (offBill.length > 0) throw fieldError('members', `Không thể thêm cựu thành viên hoặc tài khoản bị khoá vào khoản: ${offBill.join(', ')}.`);

  const club = await getConfigValue(env.DB, 'CLUB_NAME', 'HBAC');
  const nameById = new Map(memberRows.map((r) => [String(r.id), r.full_name]));

  // The shares it had stay for the reports (Plan U), kept first in the same batch.
  const oldShares = await archiveStatement(env.DB, 'bill_splits', billId, {
    splits: { sql: 'SELECT member_id, amount, paid_status, paid_date, claimed_at FROM splits WHERE bill_id = ?', bind: [billId] },
    bill: { sql: 'SELECT total_amount, paid_by_member_id, split_type, status FROM bills WHERE id = ?', bind: [billId] },
  }, Number(actor.memberId));
  // Bill row, split removal and split recreation in one batch: a half-applied
  // edit would leave a bill whose parts no longer sum to its total.
  await env.DB.batch([
    ...(oldShares ? [oldShares] : []),
    env.DB.prepare('UPDATE bills SET description = ?, total_amount = ?, bill_date = ?, paid_by_member_id = ?, split_type = ?, status = ? WHERE id = ?')
      .bind(description, total, date, Number(payerId), splitType, status, billId),
    env.DB.prepare('DELETE FROM splits WHERE bill_id = ?').bind(billId),
    ...memberIds.map((id) =>
      env.DB.prepare(
        `INSERT INTO splits (bill_id, member_id, amount, transfer_content, paid_status) VALUES (?, ?, ?, ?, ?)`,
      ).bind(
        billId,
        Number(id),
        amounts.get(id) ?? 0,
        transferContent(club, billId, nameById.get(id) ?? ''),
        String(id) === payerId ? 'PAID' : 'UNPAID',
      ),
    ),
  ]);

  await logEvent(
    env.DB,
    'INFO',
    'UPDATE_BILL',
    `#${billId} ${before} → "${description}" ${total} ${date} (${memberIds.length} người)${status !== bill.status ? ', chờ duyệt lại' : ''}`,
    actor.fullName,
  );
  await recordBillEvent(env.DB, { billId, kind: 'edited', actorId: Number(actor.memberId), note: `Đổi số tiền, người ứng hoặc người chia${status !== bill.status ? ', chờ duyệt lại' : ''}` });
  await billChanged(env, billId, actor.memberId, wasLive);
  if (status !== bill.status) await billPendingApproval(env, billId);
  return { success: true };
}

export async function cancelBill(
  env: Env,
  actor: Me,
  billId: number,
  reason: string,
): Promise<{ success: true }> {
  const { bill, splits } = await loadBill(env, billId);
  assertMayEdit(bill, actor);

  const perms = permissions(bill, splits);
  if (!perms.canCancel) throw badRequest(perms.lockedReason ?? 'Khoản này không huỷ được.');

  const text = String(reason ?? '').trim();
  if (!text) throw badRequest('Cần nêu lý do huỷ.');
  if (text.length > REASON_MAX) throw badRequest(`Lý do dài tối đa ${REASON_MAX} ký tự.`);

  // Soft cancel. The splits stay so the history remains readable; every debt
  // query whitelists OPEN/DONE, so a cancelled bill drops out of the ledger
  // and out of the reminder sweep without any of them needing to change.
  await env.DB.prepare(
    `UPDATE bills SET status = 'CANCELLED', cancelled_at = datetime('now', '+7 hours'), cancelled_by = ?, cancel_reason = ?
     WHERE id = ? AND status IN ('OPEN', 'DONE', 'PENDING_APPROVAL')`,
  ).bind(Number(actor.memberId), text, billId).run();

  await logEvent(
    env.DB,
    'WARN',
    'CANCEL_BILL',
    `#${billId} "${bill.description}" ${bill.total_amount}, ${splits.length} người, lý do: ${text}`,
    actor.fullName,
  );
  await billCancelled(env, billId, text, actor.memberId, bill.status !== 'PENDING_APPROVAL');
  return { success: true };
}
