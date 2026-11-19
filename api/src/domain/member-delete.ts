import type { Me, MemberDeletion } from '@hbac/contract';
import { logEvent } from '../db/log';
import { batchKeepingAnAdmin, otherActiveAdministrators } from '../db/roles';
import type { Env } from '../env';
import { badRequest, notFound } from '../lib/errors';
import { kickFromTasks } from '../live/task-push';
import { assertMayManageMember } from './roles';

/**
 * Deleting a member for good (19/11/2026, docs/decisions.md): for someone who should never have been there (added
 * by mistake, twice, a test account). Leaving the club stays a soft delete (alumni, roles taken): a member whose
 * name is on records the club keeps (money above all) cannot be deleted, and is told what holds them, since
 * deleting would either fail on the foreign keys or, worse, take that history with them.
 */

/** Records that keep a member's name: each stops a deletion. `?1` is the member. */
const BLOCKERS: Array<[string, string]> = [
  ['khoản đã tạo, ứng tiền, duyệt, hoàn hoặc huỷ', 'SELECT COUNT(*) FROM bills WHERE ?1 IN (created_by, paid_by_member_id, approved_by, reimbursed_by, cancelled_by)'],
  ['phần chia trong khoản', 'SELECT COUNT(*) FROM splits WHERE member_id = ?1'],
  ['mục trong lịch sử khoản (thanh toán, minh chứng, mail, từ chối)', `SELECT (SELECT COUNT(*) FROM bill_events WHERE ?1 IN (actor_id, member_id))
    + (SELECT COUNT(*) FROM bill_attachments WHERE uploaded_by = ?1) + (SELECT COUNT(*) FROM bill_mails WHERE member_id = ?1)
    + (SELECT COUNT(*) FROM rejection_history WHERE rejected_by = ?1)`],
  ['bài viết, tài liệu, ảnh hoặc nội dung trang công khai', `SELECT (SELECT COUNT(*) FROM posts WHERE author_id = ?1) + (SELECT COUNT(*) FROM docs WHERE ?1 IN (created_by, updated_by))
    + (SELECT COUNT(*) FROM media WHERE uploaded_by = ?1) + (SELECT COUNT(*) FROM site_content WHERE updated_by = ?1)`],
  ['thông báo đã gửi, sự kiện, đợt gửi mail hoặc form', `SELECT (SELECT COUNT(*) FROM announcements WHERE created_by = ?1) + (SELECT COUNT(*) FROM events WHERE created_by = ?1)
    + (SELECT COUNT(*) FROM mail_campaigns WHERE created_by = ?1) + (SELECT COUNT(*) FROM mail_forms WHERE created_by = ?1)`],
  ['dự án, công việc hoặc bình luận', `SELECT (SELECT COUNT(*) FROM projects WHERE created_by = ?1) + (SELECT COUNT(*) FROM tasks WHERE created_by = ?1)
    + (SELECT COUNT(*) FROM task_activity WHERE member_id = ?1)`],
  // What they did to others (their own rows go with them, so they do not count).
  ['lượt điểm danh, chuyển ban hoặc phân vai trò cho người khác', `SELECT (SELECT COUNT(*) FROM event_checkins WHERE by_member_id = ?1 AND member_id != ?1)
    + (SELECT COUNT(*) FROM team_members WHERE by_member_id = ?1 AND member_id != ?1) + (SELECT COUNT(*) FROM role_history WHERE by_member_id = ?1 AND member_id != ?1)`],
];

/** What goes with them (ON DELETE CASCADE): said before, so nothing is lost by surprise. */
const REMOVED: Array<[string, string]> = [
  ['lượt điểm danh', 'SELECT COUNT(*) FROM event_checkins WHERE member_id = ?1'],
  ['thông báo trong hộp thư', 'SELECT COUNT(*) FROM notifications WHERE member_id = ?1'],
  ['vai trò', 'SELECT COUNT(*) FROM member_roles WHERE member_id = ?1'],
  ['lịch sử vai trò', 'SELECT COUNT(*) FROM role_history WHERE member_id = ?1'],
  ['lịch sử ban', 'SELECT COUNT(*) FROM team_members WHERE member_id = ?1'],
  ['gen đã ở', 'SELECT COUNT(*) FROM member_gens WHERE member_id = ?1'],
  ['chỗ trong dự án và công việc được giao', 'SELECT (SELECT COUNT(*) FROM project_members WHERE member_id = ?1) + (SELECT COUNT(*) FROM task_assignees WHERE member_id = ?1)'],
  ['bản nháp', 'SELECT (SELECT COUNT(*) FROM bill_drafts WHERE member_id = ?1) + (SELECT COUNT(*) FROM post_drafts WHERE member_id = ?1)'],
  // Plan U: what the analysis kept about them.
  ['dữ liệu phân tích (được mời sự kiện, lượt đăng nhập, khoá xuất dữ liệu)', `SELECT (SELECT COUNT(*) FROM event_invitees WHERE member_id = ?1)
    + (SELECT COUNT(*) FROM activity_events WHERE member_id = ?1) + (SELECT COUNT(*) FROM export_keys WHERE member_id = ?1)`],
];

async function counts(env: Env, memberId: number, list: Array<[string, string]>): Promise<Array<{ what: string; count: number }>> {
  const results = await env.DB.batch<Record<string, number>>(list.map(([, sql]) => env.DB.prepare(`SELECT (${sql}) AS n`).bind(memberId)));
  return list.map(([what], i) => ({ what, count: Number(results[i]?.results[0]?.n ?? 0) })).filter((x) => x.count > 0);
}

/** Whether the member can be deleted, and what holds them or goes with them. Read by the dialog before it asks. */
export async function checkMemberDeletion(env: Env, actor: Me, memberId: number): Promise<MemberDeletion> {
  const target = await env.DB.prepare('SELECT id, full_name, email FROM members WHERE id = ?').bind(memberId).first<{ id: number; full_name: string; email: string }>();
  if (!target) throw notFound('Không tìm thấy thành viên.');
  // One batch, one round trip to D1, for both lists.
  const all = await counts(env, memberId, [...BLOCKERS, ...REMOVED]);
  const held = new Set(BLOCKERS.map(([what]) => what));
  const blockers = all.filter((x) => held.has(x.what));
  const removes = all.filter((x) => !held.has(x.what));
  let refused: string | undefined;
  if (String(memberId) === actor.memberId) refused = 'Không tự xoá tài khoản của mình.';
  else {
    const holdsSystem = await env.DB.prepare('SELECT 1 FROM member_roles mr JOIN roles r ON r.id = mr.role_id WHERE mr.member_id = ? AND r.is_system = 1').bind(memberId).first();
    if (holdsSystem && (await otherActiveAdministrators(env.DB, memberId)) === 0) refused = 'Đây là Quản trị viên cuối cùng.';
  }
  return {
    memberId: String(target.id),
    fullName: target.full_name,
    email: target.email,
    blockers,
    removes,
    ...(refused ? { refused } : {}),
    canDelete: !refused && blockers.length === 0,
  };
}

/**
 * Deletes the member, after the same checks, the escalation guard, and their email typed back. One statement:
 * what is theirs alone goes with them (CASCADE), and a record we did not foresee makes D1 refuse it whole.
 */
export async function deleteMember(env: Env, actor: Me, memberId: number, confirmEmail: unknown): Promise<{ success: true }> {
  await assertMayManageMember(env, actor, memberId);
  const check = await checkMemberDeletion(env, actor, memberId);
  if (check.refused) throw badRequest(check.refused);
  if (check.blockers.length > 0) {
    throw badRequest(`Không xoá hẳn được: còn ${check.blockers.map((b) => `${b.count} ${b.what}`).join(', ')}. Hãy chuyển thành cựu thành viên hoặc khoá tài khoản.`);
  }
  if (String(confirmEmail ?? '').trim().toLowerCase() !== check.email.trim().toLowerCase()) throw badRequest('Email gõ lại không khớp.');
  const avatar = await env.DB.prepare('SELECT avatar_key FROM members WHERE id = ?').bind(memberId).first<{ avatar_key: string | null }>();
  // Their open screens stop hearing the club at once.
  await kickFromTasks(env, [memberId]);
  try {
    // An administrator deleted must leave another who can sign in (Plan BU): checked inside the same batch.
    await batchKeepingAnAdmin(env.DB, [env.DB.prepare('DELETE FROM members WHERE id = ?').bind(memberId)]);
  } catch (e) {
    if (String(e).includes('FOREIGN KEY')) throw badRequest('Còn dữ liệu gắn với thành viên này, không xoá hẳn được. Hãy chuyển thành cựu thành viên.');
    throw e;
  }
  // The picture goes once nobody points at it (keys are content hashes).
  if (avatar?.avatar_key) {
    const used = await env.DB.prepare('SELECT 1 FROM members WHERE avatar_key = ? LIMIT 1').bind(avatar.avatar_key).first();
    if (!used) await env.MEDIA.delete(avatar.avatar_key).catch(() => undefined);
  }
  await logEvent(env.DB, 'WARN', 'DELETE_MEMBER', `#${memberId} ${check.fullName} <${check.email}>`, actor.fullName);
  return { success: true };
}
