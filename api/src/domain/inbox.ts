import { noteActivity } from '../db/archive';
import { getConfigValue } from '../db/config';
import { drainOutbox, enqueue, sendNow } from './outbox';
import {
  MAIL_NOTIFY_KEY, MAIL_SCREEN_ROUND, mailedKinds, safeInternalLink, type Announcement, type AnnouncementInput, type AnnouncementReceipts, type Audience, type EmailRound, type Me, type NotificationFilter,
  type NotificationKind, type NotificationPage, type Ok, type RoleSummary, type LiveNotification } from '@hbac/contract';
import { logEvent } from '../db/log';
import {
  announcementSender, deleteAnnouncementRow, emailCounts, getAnnouncementText, insertAnnouncement, insertNotifications, insertNotificationsEach, listAnnouncementRows,
  listReceipts,
  resolveAudience, type NewNotification,
} from '../db/notification-delivery';
import { countUnread, listInbox, markRead } from '../db/notifications';
import { listRoleSummaries } from '../db/roles';
import { listTeams } from '../db/teams';
import { notifyLive } from '../live/task-push';
import type { Env } from '../env';
import { badRequest, forbidden, notFound } from '../lib/errors';
import { mailProblem } from '../mail/send';
import { dropQueuedWebhooks, groupSources, queueWebhooks } from './webhooks';

// --- The caller's inbox ------------------------------------------------------

export function clampLimit(raw: unknown): number {
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n) || n <= 0) return 20;
  return Math.min(n, 50);
}

export async function listMyNotifications(env: Env, me: Me, filter: NotificationFilter): Promise<NotificationPage> {
  const memberId = Number(me.memberId);
  const before = Number(filter?.before);
  const [page, unread] = await Promise.all([
    listInbox(env.DB, memberId, {
      before: Number.isInteger(before) && before > 0 ? before : undefined,
      unreadOnly: Boolean(filter?.unreadOnly),
      limit: clampLimit(filter?.limit),
    }),
    countUnread(env.DB, memberId),
  ]);
  return { ...page, unread };
}

export function sanitizeIds(raw: unknown): number[] | 'all' {
  if (raw === 'all') return 'all';
  if (!Array.isArray(raw)) throw badRequest('Danh sách thông báo không hợp lệ.');
  const ids = raw.map(Number);
  if (ids.some((n) => !Number.isInteger(n) || n <= 0)) throw badRequest('Danh sách thông báo không hợp lệ.');
  // D1 binds at most 100 parameters per statement, one of which is member_id.
  if (ids.length > 90) throw badRequest('Quá nhiều thông báo trong một lần.');
  return [...new Set(ids)];
}

export async function markNotificationsRead(env: Env, me: Me, raw: unknown): Promise<{ unread: number }> {
  const memberId = Number(me.memberId);
  const ids = sanitizeIds(raw);
  await markRead(env.DB, memberId, ids);
  // One notification read is one opened (a press on it); "mark all" and a choice of several are not (Plan U).
  if (ids !== 'all' && ids.length === 1) await noteActivity(env, memberId, 'open_notification', ids[0]!);
  return { unread: await countUnread(env.DB, memberId) };
}


// --- Delivery ----------------------------------------------------------------

/**
 * Puts a notification in each recipient's inbox. NEVER throws.
 *
 * Called after the real work (a bill, a payment) has committed. A failure to
 * notify must not turn a successful payment into an error the member retries —
 * so it is logged and swallowed. Email is a separate channel and does not
 * depend on this.
 */
export async function deliver(env: Env, memberIds: number[], n: NewNotification): Promise<void> {
  try {
    const link = safeInternalLink(n.link);
    const rows = await insertNotifications(env.DB, memberIds, { ...n, link });
    // Plan AM: each recipient sees it at once (a pop-up, the bell), not at the next poll.
    const msg = liveOf({ ...n, link });
    await notifyLive(env, [...new Set(memberIds)].map((id) => [id, msg]));
    // Plan DV: one message for the club's channels per delivery, not one per recipient. Never throws.
    if (rows[0]) await queueWebhooks(env, [{ key: `n:${rows[0].id}`, kind: n.kind, title: n.title, body: n.webhookBody ?? n.body, link, ...(n.audience ? { audience: n.audience } : {}) }]);
    await mailToo(env, n.kind, rows);
  } catch (e) {
    try {
      await logEvent(env.DB, 'WARN', 'NOTIFY_INAPP_FAILED', `${n.kind} → ${memberIds.length} người: ${String(e)}`);
    } catch {
      // Logging is best-effort too.
    }
  }
}

/**
 * Plan CL 3: the kinds that also go by mail are queued in the outbox, one row per inbox row, and sent at once in the
 * background. The mail fails on its own: the notification is already delivered.
 */
/** Mails sent at once after a notification; more wait for the minute job. */
const OUTBOX_NOW = 50;

async function mailToo(env: Env, kind: NotificationKind, rows: Array<{ id: number; member_id: number }>): Promise<void> {
  if (rows.length === 0) return;
  // What the club mails is the administrator's choice (Cài đặt → Thông báo tự động), the defaults chosen 27/11/2026 until then.
  if (!mailedKinds(await getConfigValue(env.DB, MAIL_NOTIFY_KEY, '')).includes(kind)) return;
  await enqueue(env, rows.map((r) => ({ kind: 'notification' as const, refId: r.id, memberId: r.member_id })));
  // The first rows at once (a list of ids binds one parameter each, D1 takes 100); the minute job sends the rest.
  await sendNow(env, { kind: 'notification', refIds: rows.slice(0, OUTBOX_NOW).map((r) => r.id) }, OUTBOX_NOW);
}

/** What the live channel carries for one notification: nothing its recipient would not read in their inbox. */
const liveOf = (n: NewNotification): LiveNotification => ({ kind: 'notification', notificationKind: n.kind, title: n.title, body: n.body, link: n.link });

/** Like deliver(), with different content per recipient. NEVER throws. */
export async function deliverEach(env: Env, items: Array<{ memberId: number } & NewNotification>): Promise<void> {
  try {
    const clean = items.map((n) => ({ ...n, link: safeInternalLink(n.link) }));
    const rows = await insertNotificationsEach(env.DB, clean);
    await notifyLive(env, clean.map((n) => [n.memberId, liveOf(n)]));
    // Plan DV: the same notice written for many people is one message, keyed by its first inbox row.
    const idsByMember = new Map<number, number[]>();
    for (const { id, member_id } of [...rows].sort((a, b) => b.id - a.id)) {
      const ids = idsByMember.get(member_id) ?? [];
      ids.push(id);
      idsByMember.set(member_id, ids);
    }
    await queueWebhooks(
      env,
      groupSources(clean, (n) => {
        const id = idsByMember.get(n.memberId)?.pop();
        return id ? `n:${id}` : null;
      }).map(({ item, key }) => ({ key: item.webhookKey ?? key, kind: item.kind, title: item.title, body: item.webhookBody ?? item.body, link: item.link, ...(item.audience ? { audience: item.audience } : {}) })),
    );
    if (items[0]) await mailToo(env, items[0].kind, rows);
  } catch (e) {
    try {
      await logEvent(env.DB, 'WARN', 'NOTIFY_INAPP_FAILED', `${items[0]?.kind ?? '?'} → ${items.length} người: ${String(e)}`);
    } catch {
      // Logging is best-effort too.
    }
  }
}

// --- Announcements -----------------------------------------------------------

const TITLE_MAX = 120;
const BODY_MAX = 2000;

export function sanitizeAnnouncement(raw: unknown): AnnouncementInput {
  const data = (raw ?? {}) as Partial<Record<keyof AnnouncementInput, unknown>>;
  const title = String(data.title ?? '').trim();
  const body = String(data.body ?? '').trim();
  if (!title) throw badRequest('Thông báo cần có tiêu đề.');
  if (title.length > TITLE_MAX) throw badRequest(`Tiêu đề tối đa ${TITLE_MAX} ký tự.`);
  if (body.length > BODY_MAX) throw badRequest(`Nội dung tối đa ${BODY_MAX} ký tự.`);
  return { title, body, audience: sanitizeAudience(data.audience), requireAck: data.requireAck === true, sendEmail: data.sendEmail === true };
}

export function sanitizeAudience(raw: unknown): Audience {
  const a = (raw ?? {}) as { kind?: unknown; memberIds?: unknown; roleIds?: unknown; teamIds?: unknown };
  if (a.kind === 'all') return { kind: 'all' };
  const ids = (v: unknown) => (Array.isArray(v) ? [...new Set(v.map(Number))] : []);
  if (a.kind === 'members') {
    const memberIds = ids(a.memberIds);
    if (memberIds.length === 0 || memberIds.some((n) => !Number.isInteger(n) || n <= 0)) {
      throw badRequest('Chọn ít nhất một người nhận.');
    }
    if (memberIds.length > 90) throw badRequest('Quá nhiều người nhận; hãy gửi cho cả CLB hoặc theo vai trò.');
    return { kind: 'members', memberIds: memberIds.map(String) };
  }
  if (a.kind === 'roles') {
    const roleIds = ids(a.roleIds);
    if (roleIds.length === 0 || roleIds.some((n) => !Number.isInteger(n) || n <= 0)) {
      throw badRequest('Chọn ít nhất một vai trò.');
    }
    return { kind: 'roles', roleIds };
  }
  if (a.kind === 'teams') {
    const teamIds = ids(a.teamIds);
    if (teamIds.length === 0 || teamIds.some((n) => !Number.isInteger(n) || n <= 0)) throw badRequest('Chọn ít nhất một ban.');
    return { kind: 'teams', teamIds };
  }
  throw badRequest('Người nhận không hợp lệ.');
}

export function audienceLabel(a: Audience, roles: Pick<RoleSummary, 'id' | 'name'>[], teams: Array<{ id: number; name: string }> = []): string {
  if (a.kind === 'all') return 'Cả CLB';
  if (a.kind === 'members') return `${a.memberIds.length} thành viên`;
  if (a.kind === 'teams') return `Ban: ${a.teamIds.map((id) => teams.find((t) => t.id === id)?.name ?? `#${id} (đã xoá)`).join(', ')}`;
  const names = a.roleIds.map((id) => roles.find((r) => r.id === id)?.name ?? `#${id} (đã xoá)`);
  return `Vai trò: ${names.join(', ')}`;
}

export async function listAnnouncements(env: Env): Promise<Announcement[]> {
  const [rows, roles, teams] = await Promise.all([listAnnouncementRows(env.DB), listRoleSummaries(env.DB), listTeams(env.DB)]);
  return rows.map((r) => ({ ...r, audienceLabel: audienceLabel(r.audience, roles, teams) }));
}

export async function sendAnnouncement(env: Env, me: Me, raw: unknown): Promise<Announcement> {
  const input = sanitizeAnnouncement(raw);
  const recipients = await resolveAudience(env.DB, input.audience);
  if (recipients.length === 0) throw badRequest('Không có thành viên đang hoạt động nào thuộc nhóm người nhận này.');

  const id = await insertAnnouncement(env.DB, {
    ...input,
    recipientCount: recipients.length,
    createdBy: Number(me.memberId),
    requireAck: input.requireAck === true,
  });

  // Unlike event notifications, delivery IS the action here, so a failure
  // surfaces — and the empty announcement record is removed with it.
  let rows: Array<{ id: number; member_id: number }> = [];
  try {
    rows = await insertNotifications(env.DB, recipients, {
      kind: 'ANNOUNCEMENT',
      title: input.title,
      body: input.body,
      link: '/notifications',
      announcementId: id,
      requiresAck: input.requireAck === true,
      emailPending: input.sendEmail === true,
    });
  } catch (e) {
    await deleteAnnouncementRow(env.DB, id);
    throw e;
  }
  // Gửi kèm email goes through the outbox (Plan CL 3, part 3): it starts at once in the background and goes on with
  // the minute job, so closing the tab no longer stops it; the screen's rounds only show it moving.
  if (input.sendEmail === true && rows.length) {
    await enqueue(env, rows.map((r) => ({ kind: 'notification' as const, refId: r.id, memberId: r.member_id })));
    await sendNow(env, { announcementId: id }, EMAIL_ROUND);
  }
  // Plan DV: an announcement to the whole club also goes to the club's channels (one message, keyed by the announcement).
  await queueWebhooks(env, [{ key: `a:${id}`, kind: 'ANNOUNCEMENT', title: input.title, body: input.body, link: '/notifications', audience: input.audience }]);
  // Plan AM: every recipient sees it at once, like any other notification.
  await notifyLive(env, recipients.map((m) => [m, liveOf({ kind: 'ANNOUNCEMENT', title: input.title, body: input.body, link: '/notifications' })]));

  await logEvent(env.DB, 'INFO', 'SEND_ANNOUNCEMENT', `"${input.title}" → ${recipients.length} người`, me.fullName);
  const created = (await listAnnouncements(env)).find((a) => a.id === id);
  if (!created) throw notFound('Không tìm thấy thông báo vừa gửi.');
  return created;
}

/**
 * An announcement belongs to its sender (and the administrators): only they
 * withdraw it, see who has read it and send its emails. Everyone holding
 * notifications.send sees the list; nobody acts on someone else's.
 */
async function mustOwnAnnouncement(env: Env, me: Me, id: number): Promise<void> {
  const sender = await announcementSender(env.DB, id);
  if (sender === null) throw notFound('Không tìm thấy thông báo.');
  if (String(sender) !== me.memberId && !me.roles.some((r) => r.isSystem)) {
    throw forbidden(`announcement #${id} do thành viên ${sender} gửi`);
  }
}

export async function deleteAnnouncement(env: Env, me: Me, id: number): Promise<Ok> {
  await mustOwnAnnouncement(env, me, id);
  const row = await deleteAnnouncementRow(env.DB, id, Number(me.memberId));
  if (!row) throw notFound('Không tìm thấy thông báo.');
  // Plan DX 3: a message still waiting for a club channel is withdrawn with it.
  await dropQueuedWebhooks(env, `a:${id}`);
  await logEvent(env.DB, 'INFO', 'DELETE_ANNOUNCEMENT', `"${row.title}"`, me.fullName);
  return { success: true };
}

export async function getAnnouncementReceipts(env: Env, me: Me, id: number): Promise<AnnouncementReceipts> {
  await mustOwnAnnouncement(env, me, id);
  const receipts = await listReceipts(env.DB, id);
  if (!receipts) throw notFound('Không tìm thấy thông báo.');
  return receipts;
}

/**
 * One send, not rounds of 15 (asked 28/11/2026): a run takes up to as many as a campaign's screen round and sends until
 * its time is nearly up (the outbox's RUN_MS, about 20 s, which keeps it inside the platform's limit after the answer),
 * then hands the rest back. The first run starts with the announcement, the minute job and an open screen carry on;
 * the reader sees one progress, and closing the window stops nothing.
 */
const EMAIL_ROUND = MAIL_SCREEN_ROUND;

export async function emailAnnouncement(env: Env, me: Me, id: number): Promise<EmailRound> {
  await mustOwnAnnouncement(env, me, id);
  // One row: each round used to read the last 100 announcements with four counts apiece to find this one.
  const announcement = await getAnnouncementText(env.DB, id);
  if (!announcement) throw notFound('Không tìm thấy thông báo.');

  // Not configured: stop without touching anyone, so it can carry on once it is.
  const problem = await mailProblem(env);
  if (problem) return { ...(await emailCounts(env.DB, id)), stopped: problem };

  const run = await drainOutbox(env, { announcementId: id, limit: EMAIL_ROUND });
  const counts = await emailCounts(env.DB, id);
  let stopped: string | null = null;
  if (run.paused) stopped = 'Đã hết hạn mức gửi email trong ngày của tài khoản gửi. Hệ thống tự gửi tiếp khi có lượt, hoặc bấm "Gửi tiếp email" sau.';
  else if (counts.pending > 0 && run.sent + run.failed + run.skipped === 0) {
    // Nothing this call could take. Either it waits for its retry (a few minutes after it failed), said so; or another
    // run holds it right now (the one started with the announcement, staging 28/11/2026: "chờ gửi lại" was shown for a
    // mail on its way): no stop, the screen asks again in a moment and sees it sent.
    const retrying = await env.DB.prepare(
      `SELECT COUNT(*) AS n FROM mail_outbox o JOIN notifications n ON n.id = o.ref_id
       WHERE o.kind = 'notification' AND n.announcement_id = ? AND o.status = 'failed'`,
    ).bind(id).first<{ n: number }>();
    if ((retrying?.n ?? 0) > 0) stopped = `Còn ${retrying!.n} email đang chờ gửi lại. Hệ thống tự gửi tiếp, bạn có thể đóng cửa sổ này.`;
  }
  if (run.sent || run.failed) {
    await logEvent(env.DB, 'INFO', 'EMAIL_ANNOUNCEMENT', `#${id} sent=${run.sent} failed=${run.failed}`, me.fullName);
  }
  return { ...counts, stopped };
}
