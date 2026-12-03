import { BILL_WORK_PATH, billWorkLink, type Audience } from '@hbac/contract';
import { formatMoney } from '@hbac/contract';
import { logEvent } from '../db/log';
import { activeHoldersOf } from '../db/notification-delivery';
import type { Env } from '../env';
import { deliver, deliverEach } from './inbox';

/**
 * Turning what just happened into in-app notifications.
 *
 * The in-app twin of notify.ts (which does email). Every function here is
 * called AFTER the change it describes has committed, and none of them throws:
 * a notification that fails to arrive must never undo, or appear to undo, a
 * payment or a bill.
 */

const vnd = formatMoney;

interface BillFacts {
  id: number;
  public_id: string;
  kind: 'split' | 'reimburse';
  description: string;
  total_amount: number;
  paid_by_member_id: number;
  created_by: number;
  status: string;
  payer_name: string;
  creator_name: string;
}

async function facts(env: Env, billId: number): Promise<BillFacts | null> {
  return env.DB.prepare(
    `SELECT b.id, b.public_id, b.kind, b.description, b.total_amount, b.paid_by_member_id, b.created_by, b.status,
            p.full_name AS payer_name, c.full_name AS creator_name
     FROM bills b JOIN members p ON p.id = b.paid_by_member_id JOIN members c ON c.id = b.created_by
     WHERE b.id = ?`,
  )
    .bind(billId)
    .first<BillFacts>();
}

/** Everyone with a share on the bill, the payer excluded (they owe themselves nothing). */
async function participants(env: Env, bill: BillFacts): Promise<Array<{ member_id: number; amount: number; paid_status: string }>> {
  const { results } = await env.DB.prepare(
    `SELECT s.member_id, s.amount, s.paid_status FROM splits s JOIN members m ON m.id = s.member_id
     WHERE s.bill_id = ? AND s.member_id != ? AND m.active = 1`,
  )
    .bind(bill.id, bill.paid_by_member_id)
    .all<{ member_id: number; amount: number; paid_status: string }>();
  return results;
}

/** Runs an event, swallowing and logging any failure. */
async function safely(env: Env, label: string, fn: () => Promise<void>): Promise<void> {
  try {
    await fn();
  } catch (e) {
    try {
      await logEvent(env.DB, 'WARN', 'NOTIFY_INAPP_FAILED', `${label}: ${String(e)}`);
    } catch {
      // Nothing left to do.
    }
  }
}

const except = (ids: number[], ...excluded: Array<number | string>) =>
  ids.filter((id) => !excluded.map(Number).includes(id));

/** A bill went live: each participant learns what they owe and to whom. */
export function billOpened(env: Env, billId: number): Promise<void> {
  return safely(env, `billOpened #${billId}`, async () => {
    const bill = await facts(env, billId);
    if (!bill) return;
    const owed = (await participants(env, bill)).filter((p) => p.paid_status === 'UNPAID');
    await deliverEach(
      env,
      owed.map((p) => ({
        memberId: p.member_id,
        kind: 'BILL_NEW' as const,
        title: `Khoản cần trả: ${bill.description}`,
        body: `Bạn cần trả ${vnd(p.amount)} cho ${bill.payer_name}. Mở để xem mã QR chuyển khoản.`,
        link: `/home?bill=${bill.public_id}`,
      })),
    );
  });
}

/** A bill entered the approval queue: everyone who can approve it hears about it. */
export function billPendingApproval(env: Env, billId: number): Promise<void> {
  return safely(env, `billPendingApproval #${billId}`, async () => {
    const bill = await facts(env, billId);
    if (!bill) return;
    const approvers = except(await activeHoldersOf(env.DB, 'bills.approve'), bill.created_by);
    await deliver(env, approvers, {
      kind: 'BILL_PENDING_APPROVAL',
      title: bill.kind === 'reimburse' ? `Hoàn ứng chờ duyệt: ${bill.description}` : `Khoản chờ duyệt: ${bill.description}`,
      body:
        bill.kind === 'reimburse'
          ? `${bill.creator_name} đề nghị quỹ CLB hoàn ${vnd(bill.total_amount)} cho ${bill.payer_name}.`
          : `${bill.creator_name} tạo khoản ${vnd(bill.total_amount)}, cần duyệt trước khi chia tiền.`,
      // The khoản itself on Duyệt (Plan CL 3): the mail's button and the bell open where it is approved.
      link: billWorkLink(bill.public_id),
    });
  });
}

export function billApproved(env: Env, billId: number, actorId: string): Promise<void> {
  return safely(env, `billApproved #${billId}`, async () => {
    const bill = await facts(env, billId);
    if (!bill) return;
    await deliver(env, except([bill.created_by], actorId), {
      kind: 'BILL_APPROVED',
      title: bill.kind === 'reimburse' ? `Khoản hoàn ứng đã được duyệt: ${bill.description}` : `Khoản đã được duyệt: ${bill.description}`,
      body:
        bill.kind === 'reimburse'
          ? `${vnd(bill.total_amount)} sẽ được quỹ CLB chuyển khoản hoàn lại cho ${bill.payer_name}.`
          : `Khoản #${bill.id} (${vnd(bill.total_amount)}) đã được duyệt và chia tiền cho mọi người.`,
      link: BILL_WORK_PATH,
    });
    await billOpened(env, billId);
  });
}

export function billRejected(env: Env, billId: number, reason: string, actorId: string): Promise<void> {
  return safely(env, `billRejected #${billId}`, async () => {
    const bill = await facts(env, billId);
    if (!bill) return;
    await deliver(env, except([bill.created_by], actorId), {
      kind: 'BILL_REJECTED',
      title: bill.kind === 'reimburse' ? `Khoản hoàn ứng bị từ chối: ${bill.description}` : `Khoản bị từ chối: ${bill.description}`,
      body: `Lý do: ${reason}`,
      link: BILL_WORK_PATH,
    });
  });
}

/** Only for a live bill: participants of a pending one were never told it existed. */
export function billChanged(env: Env, billId: number, actorId: string, wasLive: boolean): Promise<void> {
  if (!wasLive) return Promise.resolve();
  return safely(env, `billChanged #${billId}`, async () => {
    const bill = await facts(env, billId);
    if (!bill) return;
    const who = except((await participants(env, bill)).map((p) => p.member_id), actorId);
    await deliver(env, who, {
      kind: 'BILL_CHANGED',
      title: `Khoản đã được sửa: ${bill.description}`,
      body: `Khoản #${bill.id} vừa được cập nhật. Kiểm tra lại số tiền của bạn.`,
      link: `/home?bill=${bill.public_id}`,
    });
  });
}

export function billCancelled(env: Env, billId: number, reason: string, actorId: string, wasLive: boolean): Promise<void> {
  return safely(env, `billCancelled #${billId}`, async () => {
    const bill = await facts(env, billId);
    if (!bill) return;
    const who = wasLive ? (await participants(env, bill)).map((p) => p.member_id) : [bill.created_by];
    await deliver(env, except(who, actorId), {
      kind: 'BILL_CANCELLED',
      title: `Khoản đã huỷ: ${bill.description}`,
      body: `Khoản #${bill.id} đã bị huỷ, bạn không cần thanh toán khoản này. Lý do: ${reason}`,
      link: '/home',
    });
  });
}

/** A member says they transferred: the payer has something to confirm. */
export function paymentClaimed(env: Env, billId: number, memberId: string, memberName: string): Promise<void> {
  return safely(env, `paymentClaimed #${billId}`, async () => {
    const bill = await facts(env, billId);
    if (!bill) return;
    const share = await env.DB.prepare('SELECT amount FROM splits WHERE bill_id = ? AND member_id = ?')
      .bind(billId, Number(memberId))
      .first<{ amount: number }>();
    await deliver(env, [bill.paid_by_member_id], {
      kind: 'PAYMENT_CLAIMED',
      title: `${memberName} báo đã chuyển tiền`,
      body: `${share ? vnd(share.amount) : 'Một khoản'} cho "${bill.description}". Kiểm tra tài khoản rồi xác nhận.`,
      link: BILL_WORK_PATH,
    });
  });
}

export function paymentReviewed(env: Env, billId: number, memberId: string, approved: boolean, reason?: string): Promise<void> {
  return safely(env, `paymentReviewed #${billId}`, async () => {
    const bill = await facts(env, billId);
    if (!bill) return;
    await deliver(env, [Number(memberId)], approved
      ? {
          kind: 'PAYMENT_APPROVED',
          title: `Đã xác nhận thanh toán: ${bill.description}`,
          body: `${bill.payer_name} đã xác nhận nhận được tiền của bạn.`,
          link: '/home',
        }
      : {
          kind: 'PAYMENT_REJECTED',
          title: `Chưa nhận được tiền: ${bill.description}`,
          body: reason
            ? `${bill.payer_name} chưa thấy khoản chuyển của bạn. Lý do: ${reason}`
            : `${bill.payer_name} chưa thấy khoản chuyển của bạn. Kiểm tra lại giao dịch hoặc liên hệ họ.`,
          link: `/home?bill=${bill.public_id}`,
        });
  });
}

/** The payer took back a confirmation: the member is told, with the reason, and the share is waiting or unpaid again. */
export function paymentRevoked(env: Env, billId: number, memberId: string, reason: string): Promise<void> {
  return safely(env, `paymentRevoked #${billId}`, async () => {
    const bill = await facts(env, billId);
    if (!bill) return;
    await deliver(env, [Number(memberId)], {
      kind: 'PAYMENT_UNSETTLED',
      title: `Người ứng thu hồi xác nhận: ${bill.description}`,
      body: `${bill.payer_name} thu hồi xác nhận đã nhận tiền của bạn. Lý do: ${reason}`,
      link: `/home?bill=${bill.public_id}`,
    });
  });
}

export function paymentSettled(env: Env, billId: number, memberId: string, settled: boolean): Promise<void> {
  return safely(env, `paymentSettled #${billId}`, async () => {
    const bill = await facts(env, billId);
    if (!bill) return;
    await deliver(env, [Number(memberId)], settled
      ? {
          kind: 'PAYMENT_SETTLED',
          title: `Đã ghi nhận bạn trả: ${bill.description}`,
          body: `${bill.payer_name} ghi nhận đã nhận tiền của bạn (tiền mặt hoặc chuyển trực tiếp).`,
          link: '/home',
        }
      : {
          kind: 'PAYMENT_UNSETTLED',
          title: `Khoản đã trả bị huỷ ghi nhận: ${bill.description}`,
          body: `${bill.payer_name} bỏ ghi nhận khoản này; nó lại hiện là chưa trả.`,
          link: `/home?bill=${bill.public_id}`,
        });
  });
}

/**
 * An approver opened a khoản that benefits them (Plan AR, option c, decided 01/10/2026): it is not stopped, every other
 * approver is told at once with a way to look at it. Who created or fronted it is "them".
 */
export function billSelfApproved(env: Env, billId: number, actorId: string, actorName: string, how: 'created' | 'approved'): Promise<void> {
  return safely(env, `billSelfApproved #${billId}`, async () => {
    const bill = await facts(env, billId);
    if (!bill) return;
    const others = except(await activeHoldersOf(env.DB, 'bills.approve'), actorId);
    await deliver(env, others, {
      kind: 'BILL_SELF_APPROVED',
      title: `Khoản có lợi cho người duyệt: ${bill.description}`,
      body: `${actorName} ${how === 'created' ? 'tạo và mở ngay' : 'tự duyệt'} khoản ${vnd(bill.total_amount)} do ${bill.payer_name} ứng. Mở để xem lại.`,
      link: billWorkLink(bill.public_id),
    });
  });
}

/** An approver recorded a share for a payer whose account is locked (Plan AR): the member and the payer are told why. */
export function settledOnBehalf(env: Env, billId: number, memberId: string, actorName: string, reason: string): Promise<void> {
  return safely(env, `settledOnBehalf #${billId}`, async () => {
    const bill = await facts(env, billId);
    if (!bill) return;
    await deliver(env, [Number(memberId), bill.paid_by_member_id], {
      kind: 'SETTLED_ON_BEHALF',
      title: `Đã ghi nhận thay người ứng: ${bill.description}`,
      body: `${actorName} ghi nhận phần chia đã trả thay ${bill.payer_name} (tài khoản đang khoá). Lý do: ${reason}`,
      link: `/home?bill=${bill.public_id}`,
    });
  });
}

/**
 * Some of a bill's mail failed for the last time (Plan BM): its creator learns who is not told,
 * and the bill says why and offers to send again.
 */
export function billMailFailed(env: Env, billId: number, count: number): Promise<void> {
  return safely(env, `billMailFailed #${billId}`, async () => {
    const bill = await facts(env, billId);
    if (!bill) return;
    await deliver(env, [bill.created_by], {
      kind: 'BILL_MAIL_FAILED',
      title: `Mail chưa đến ${count} người: ${bill.description}`,
      body: `Hệ thống đã thử gửi 3 lần nhưng chưa được. Mở khoản #${bill.id} để xem lý do và gửi lại.`,
      link: billWorkLink(bill.public_id),
    });
  });
}

/** Someone answered a campaign (Plan CG 7): its creator is told, the reply opens on the mail screen. */
export function mailReplied(env: Env, r: { threadId: number; campaignName: string; from: string; to: number }): Promise<void> {
  return safely(env, `mailReplied #${r.threadId}`, async () => {
    await deliver(env, [r.to], {
      kind: 'MAIL_REPLY',
      title: `${r.from} trả lời: ${r.campaignName}`,
      body: 'Mở để đọc và trả lời ngay trên web.',
      link: `/mail?tab=replies&thread=${r.threadId}`,
    });
  });
}

/** Mail sent straight to the club's inbox (Plan CL 4): whoever reads the club's mail hears of it. */
export function mailArrived(env: Env, m: { threadId: number; from: string; subject: string }): Promise<void> {
  return safely(env, `mailArrived #${m.threadId}`, async () => {
    await deliver(env, await activeHoldersOf(env.DB, 'mail.campaigns'), {
      kind: 'MAIL_REPLY',
      title: `Thư mới từ ${m.from}`,
      body: m.subject ? `${m.subject}. Mở để đọc và trả lời ngay trên web.` : 'Mở để đọc và trả lời ngay trên web.',
      link: `/mail?tab=replies&box=direct&thread=${m.threadId}`,
    });
  });
}

/** A campaign set to go out could not (Plan CA): its creator is told, it does not just sit there. */
export function campaignNotStarted(env: Env, c: { id: number; publicId: string; name: string; createdBy: number }, why: string): Promise<void> {
  return safely(env, `campaignNotStarted #${c.id}`, async () => {
    await deliver(env, [c.createdBy], {
      kind: 'CAMPAIGN_NOT_STARTED',
      title: `Đợt gửi chưa chạy được: ${c.name}`,
      body: `Đến giờ hẹn nhưng chưa gửi được: ${why} Sửa xong, mở đợt gửi và bấm Gửi tiếp.`,
      link: `/mail/${c.publicId}`,
    });
  });
}

export function debtReminded(
  env: Env,
  billId: number,
  due: Array<{ memberId: number; amount: number; daysOverdue: number }>,
): Promise<void> {
  return safely(env, `debtReminded #${billId}`, async () => {
    const bill = await facts(env, billId);
    if (!bill) return;
    await deliverEach(
      env,
      due.map((d) => ({
        memberId: d.memberId,
        kind: 'DEBT_REMINDER' as const,
        title: `Nhắc thanh toán: ${bill.description}`,
        body: d.daysOverdue > 0 ? `Bạn cần thanh toán ${vnd(d.amount)} cho ${bill.payer_name}, quá hạn ${d.daysOverdue} ngày.` : `Bạn cần thanh toán ${vnd(d.amount)} cho ${bill.payer_name}, nhờ bạn chuyển khoản sớm.`,
        link: `/home?bill=${bill.public_id}`,
      })),
    );
  });
}

// --- Plan CN 2: what touches other people tells them ------------------------------------------------------------

/** A stored wall-clock start ("2026-11-28T19:00" or with a space) as "19:00 28/11/2026". */
export function eventWhen(startsAt: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(startsAt);
  return m ? `${m[4]}:${m[5]} ${m[3]}/${m[2]}/${m[1]}` : startsAt;
}

export interface EventFacts { title: string; startsAt: string; location: string | null; /** Plan DV: who it is for; the whole club lets it reach the club's channels. */ audience?: Audience }

const where = (e: EventFacts) => (e.location ? `, tại ${e.location}` : '');

/** A new event: the people invited. The creator is never told about their own. Members open it from Cá nhân, "Sắp tới". */
export function eventCreated(env: Env, e: EventFacts, invited: number[], actorId: string): Promise<void> {
  return safely(env, `eventCreated "${e.title}"`, async () => {
    await deliver(env, except(invited, actorId), {
      kind: 'EVENT_NEW',
      title: `Sự kiện mới: ${e.title}`,
      body: `Bạn được mời tham dự lúc ${eventWhen(e.startsAt)}${where(e)}. Xem trong Cá nhân, mục Sắp tới.`,
      link: '/home',
      ...(e.audience ? { audience: e.audience } : {}),
    });
  });
}

/** Time or place changed: the people invited now. */
export function eventChanged(env: Env, e: EventFacts, invited: number[], actorId: string): Promise<void> {
  return safely(env, `eventChanged "${e.title}"`, async () => {
    await deliver(env, except(invited, actorId), {
      kind: 'EVENT_CHANGED',
      title: `Sự kiện đổi lịch: ${e.title}`,
      body: `Sự kiện nay diễn ra lúc ${eventWhen(e.startsAt)}${where(e)}. Kiểm tra lại lịch của bạn trong Cá nhân, mục Sắp tới.`,
      link: '/home',
      ...(e.audience ? { audience: e.audience } : {}),
    });
  });
}

/** Cancelled: the people who were invited (read before it was deleted). */
export function eventCancelled(env: Env, e: EventFacts, invited: number[], actorId: string): Promise<void> {
  return safely(env, `eventCancelled "${e.title}"`, async () => {
    await deliver(env, except(invited, actorId), {
      kind: 'EVENT_CANCELLED',
      title: `Sự kiện bị huỷ: ${e.title}`,
      body: `Sự kiện dự kiến lúc ${eventWhen(e.startsAt)} đã bị huỷ, bạn không cần tham dự.`,
      link: '/home',
      ...(e.audience ? { audience: e.audience } : {}),
    });
  });
}

/** Someone else marked a member present or took it back. */
export function attendanceSet(env: Env, e: EventFacts, memberId: number, present: boolean, actorId: string): Promise<void> {
  return safely(env, `attendanceSet "${e.title}"`, async () => {
    await deliver(env, except([memberId], actorId), {
      kind: 'ATTENDANCE_CHANGED',
      title: present ? `Bạn đã được điểm danh: ${e.title}` : `Điểm danh của bạn đã bị bỏ: ${e.title}`,
      body: present
        ? `Người tổ chức đã ghi bạn có mặt ở sự kiện lúc ${eventWhen(e.startsAt)}.`
        : `Người tổ chức đã bỏ ghi có mặt của bạn ở sự kiện lúc ${eventWhen(e.startsAt)}. Nếu bạn có mặt, hãy báo lại cho người tổ chức.`,
      link: '/home',
    });
  });
}

/** An administrator deleted a khoản for good: everyone on it, the payer and its creator, read before the delete. */
export function billDeleted(env: Env, b: { id: number; description: string; reason: string }, people: number[], actorId: string): Promise<void> {
  return safely(env, `billDeleted #${b.id}`, async () => {
    await deliver(env, except([...new Set(people)], actorId), {
      kind: 'BILL_DELETED',
      title: `Khoản đã bị xoá: ${b.description}`,
      body: `Quản trị viên đã xoá hẳn khoản #${b.id}. Lý do: ${b.reason} Khoản này không còn trong số bạn cần trả hay cần nhận.`,
      link: '/bills',
    });
  });
}

/** Moved into a Ban or out of any. */
export function teamMoved(env: Env, memberIds: number[], teamName: string | null, actorId: string): Promise<void> {
  return safely(env, 'teamMoved', async () => {
    await deliver(env, except(memberIds, actorId), {
      kind: 'TEAM_MOVED',
      title: teamName ? `Bạn đã vào ${teamName}` : 'Bạn không còn thuộc ban nào',
      body: teamName ? `Bạn được chuyển vào ${teamName}. Ban chỉ để nhóm thành viên, quyền của bạn không đổi.` : 'Bạn đã được bỏ khỏi ban cũ. Quyền của bạn không đổi.',
      link: '/home',
    });
  });
}

/** A scheduled article went up: its author. */
export function postPublished(env: Env, p: { title: string; slug: string; authorId: number }): Promise<void> {
  return safely(env, `postPublished ${p.slug}`, async () => {
    await deliver(env, [p.authorId], {
      kind: 'POST_PUBLISHED',
      title: `Bài hẹn giờ đã đăng: ${p.title}`,
      body: 'Bài viết của bạn đã đến giờ hẹn và đang hiện trên trang tin. Mở để xem như người đọc.',
      link: `/news/${p.slug}`,
    });
  });
}

/** Report new issues once per form and processing round, excluding addresses from the notice. */
export function mailFormIssues(env: Env, counts: ReadonlyMap<number, number>, issue: 'address' | 'delivery'): Promise<void> {
  return safely(env, 'mailFormIssues', async () => {
    if (counts.size === 0) return;
    const { results } = await env.DB.prepare(
      `SELECT f.id, f.name, f.created_by FROM mail_forms f JOIN members m ON m.id = f.created_by
       WHERE f.id IN (SELECT value FROM json_each(?)) AND m.active = 1 AND m.status = 'active'`,
    ).bind(JSON.stringify([...counts.keys()])).all<{ id: number; name: string; created_by: number }>();
    await deliverEach(env, results.map((f) => ({
      memberId: f.created_by,
      kind: 'MAIL_FORM_ISSUE',
      title: `Form cần kiểm tra: ${f.name}`,
      body: issue === 'address'
        ? `${counts.get(f.id)} câu trả lời mới có email không hợp lệ. Kiểm tra cột email trong Sheet.`
        : `${counts.get(f.id)} thư gửi lỗi. Mở form để xem lý do và gửi lại.`,
      link: `/mail?tab=forms&form=${f.id}${issue === 'delivery' ? '&failures=1' : ''}`,
    })));
  });
}

interface CampaignFacts { publicId: string; name: string; createdBy: number }

/** A campaign has nobody left to mail. */
export function campaignDone(env: Env, c: CampaignFacts, failed: number): Promise<void> {
  return safely(env, `campaignDone ${c.publicId}`, async () => {
    await deliver(env, [c.createdBy], {
      kind: 'CAMPAIGN_DONE',
      title: `Đợt gửi đã xong: ${c.name}`,
      body: failed > 0 ? `Đã gửi xong, ${failed} người gửi lỗi. Mở đợt gửi để xem lý do và bấm Gửi lại người lỗi.` : 'Đã gửi xong cho mọi người trong danh sách.',
      link: `/mail/${c.publicId}`,
    });
  });
}

/** A campaign stopped on its own (failures in a row, the account's limit, the day's budget). */
export function campaignPaused(env: Env, c: CampaignFacts, why: string): Promise<void> {
  return safely(env, `campaignPaused ${c.publicId}`, async () => {
    await deliver(env, [c.createdBy], {
      kind: 'CAMPAIGN_PAUSED',
      title: `Đợt gửi tạm dừng: ${c.name}`,
      body: `${why} Mở đợt gửi để xem, khi sẵn sàng bấm Gửi tiếp.`,
      link: `/mail/${c.publicId}`,
    });
  });
}

/** Plan CL 5: a campaign asks for approval; every holder of mail.approve but the one asking hears of it. */
export function campaignPending(env: Env, c: CampaignFacts & { requestedBy: number; requestedByName: string; total: number }): Promise<void> {
  return safely(env, `campaignPending ${c.publicId}`, async () => {
    await deliver(env, except(await activeHoldersOf(env.DB, 'mail.campaigns'), c.requestedBy), {
      kind: 'CAMPAIGN_PENDING',
      title: `Đợt gửi chờ duyệt: ${c.name}`,
      body: `${c.requestedByName} soạn, gửi tới ${c.total} người. Xem nội dung rồi duyệt hoặc từ chối.`,
      link: `/mail/${c.publicId}`,
    });
  });
}

/** Plan CL 5: the one who asked hears the decision; refused, with why and what to do. */
export function campaignDecided(env: Env, c: CampaignFacts & { requestedBy: number; approved: boolean; note: string; by: string; actorId: string }): Promise<void> {
  return safely(env, `campaignDecided ${c.publicId}`, async () => {
    await deliver(env, except([c.requestedBy], c.actorId), c.approved
      ? { kind: 'CAMPAIGN_APPROVED', title: `Đợt gửi được duyệt: ${c.name}`, body: `${c.by} đã duyệt. Mail đang được gửi đi hoặc gửi đúng giờ đã hẹn.`, link: `/mail/${c.publicId}` }
      : { kind: 'CAMPAIGN_REJECTED', title: `Đợt gửi bị từ chối: ${c.name}`, body: `${c.by}: ${c.note} Sửa lại rồi gửi duyệt lần nữa.`, link: `/mail/${c.publicId}` });
  });
}

/** Plan CL 5 (decided 27/11/2026): an approver sends their own campaign without approval; the other approvers are told. */
export function campaignSelfSent(env: Env, c: CampaignFacts & { by: string; actorId: string; total: number }): Promise<void> {
  return safely(env, `campaignSelfSent ${c.publicId}`, async () => {
    await deliver(env, except(await activeHoldersOf(env.DB, 'mail.campaigns'), c.actorId), {
      kind: 'CAMPAIGN_SELF_SENT',
      title: `${c.by} tự gửi đợt: ${c.name}`,
      body: `Gửi tới ${c.total} người, không qua duyệt vì người gửi có quyền duyệt.`,
      link: `/mail/${c.publicId}`,
    });
  });
}

