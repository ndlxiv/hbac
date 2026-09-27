import {
  isEmail, type HandoverIssue, type HandoverPlan, type HandoverPreview, type MemberStanding, type MemberStatus,
  type Permission, type RoleSummary,
} from '@hbac/contract';
import { changedRoleIds, missingToGrant } from './rbac';

/**
 * The membership lifecycle across generations: the pure half.
 *
 * Everything here decides from a snapshot of the database and never touches
 * D1, so every rule is unit-tested. domain/generations.ts loads the snapshot,
 * calls these, and writes the result in one batch.
 */

export interface SnapshotMember {
  id: string;
  fullName: string;
  email: string;
  status: MemberStatus;
  /** Can sign in (members.active = 1). */
  active: boolean;
  roleIds: number[];
}

export interface HandoverSnapshot {
  members: SnapshotMember[];
  roles: RoleSummary[];
  genNames: string[];
  standings: Map<string, MemberStanding>;
  /** Roles with a non-empty handover note for the current gen. Optional: absent means "unknown", no warning. */
  rolesWithNote?: Set<number>;
}

export interface Actor {
  memberId: string;
  permissions: readonly Permission[];
}

/** A role change for one person, as the batch will apply it. */
export interface RoleChange {
  /** Existing member id, or null for a new member (identified by email). */
  memberId: string | null;
  email: string | null;
  before: number[];
  after: number[];
}

export interface EvaluatedHandover extends HandoverPreview {
  clean: {
    gen: { name: string; term: string; startedAt: string };
    newMembers: Array<{ fullName: string; email: string }>;
    leaving: Array<{ memberId: string; reason: string }>;
    roleChanges: RoleChange[];
    /** Existing members who stay and keep at least one role: their roles carry into the new gen. */
    keeping: Array<{ memberId: string; roleIds: number[] }>;
    sendInvites: boolean;
    welcome: string;
  };
}

const vnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')}đ`;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function validDate(s: string): boolean {
  if (!DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

const sameSet = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((x) => b.includes(x));

/**
 * Checks a gen-change plan against the current state.
 *
 * Errors block the handover; warnings are shown in the review step. The same
 * function backs the preview and the execution, so what the wizard shows is
 * exactly what the server will enforce.
 */
export function evaluateHandover(raw: HandoverPlan, snap: HandoverSnapshot, actor: Actor): EvaluatedHandover {
  const errors: HandoverIssue[] = [];
  const warnings: HandoverIssue[] = [];
  const err = (code: string, message: string, memberId?: string) => errors.push({ code, message, memberId });
  const warn = (code: string, message: string, memberId?: string) => warnings.push({ code, message, memberId });

  const plan = (raw ?? {}) as Partial<HandoverPlan>;
  const byId = new Map(snap.members.map((m) => [m.id, m]));
  const roleById = new Map(snap.roles.map((r) => [r.id, r]));
  const systemRole = snap.roles.find((r) => r.isSystem);

  // --- The new gen ---
  const gen = {
    name: String(plan.gen?.name ?? '').trim().replace(/\s+/g, ' '),
    term: String(plan.gen?.term ?? '').trim(),
    startedAt: String(plan.gen?.startedAt ?? '').trim(),
  };
  if (!gen.name) err('GEN_NAME_REQUIRED', 'Chưa đặt tên gen mới.');
  else if (gen.name.length > 40) err('GEN_NAME_TOO_LONG', 'Tên gen tối đa 40 ký tự.');
  else if (snap.genNames.some((n) => n.toLowerCase() === gen.name.toLowerCase())) {
    err('GEN_NAME_TAKEN', `Đã có gen tên "${gen.name}".`);
  }
  if (gen.term.length > 40) err('GEN_TERM_TOO_LONG', 'Nhiệm kỳ tối đa 40 ký tự.');
  if (!validDate(gen.startedAt)) err('GEN_DATE_INVALID', 'Ngày bắt đầu gen không hợp lệ.');

  // --- New members ---
  const rawNew = Array.isArray(plan.newMembers) ? plan.newMembers : [];
  if (rawNew.length > 200) err('TOO_MANY_NEW', 'Tối đa 200 thành viên mới mỗi lần.');
  const existingEmails = new Map(snap.members.map((m) => [m.email.toLowerCase(), m]));
  const seenEmails = new Set<string>();
  const newMembers: Array<{ fullName: string; email: string }> = [];
  rawNew.forEach((n, i) => {
    const fullName = String(n?.fullName ?? '').trim().replace(/\s+/g, ' ');
    const email = String(n?.email ?? '').trim().toLowerCase();
    const where = `Thành viên mới #${i + 1}${fullName ? ` (${fullName})` : ''}`;
    if (!fullName) return err('NEW_NAME_REQUIRED', `${where}: thiếu họ tên.`);
    if (fullName.length > 80) return err('NEW_NAME_TOO_LONG', `${where}: họ tên tối đa 80 ký tự.`);
    if (!isEmail(email)) return err('NEW_EMAIL_INVALID', `${where}: email không hợp lệ.`);
    if (seenEmails.has(email)) return err('NEW_EMAIL_DUPLICATE', `${where}: email ${email} bị nhập hai lần.`);
    const clash = existingEmails.get(email);
    if (clash) {
      return err(
        'NEW_EMAIL_EXISTS',
        clash.status === 'alumni'
          ? `${where}: ${email} là cựu thành viên ${clash.fullName}. Kích hoạt lại người đó thay vì thêm mới.`
          : `${where}: ${email} đã là thành viên (${clash.fullName}).`,
      );
    }
    seenEmails.add(email);
    newMembers.push({ fullName, email });
  });

  // --- Leavers ---
  const leaving: Array<{ memberId: string; reason: string }> = [];
  const leavingIds = new Set<string>();
  for (const l of Array.isArray(plan.leaving) ? plan.leaving : []) {
    const id = String(l?.memberId ?? '');
    const m = byId.get(id);
    if (!m) {
      err('LEAVER_UNKNOWN', `Không tìm thấy thành viên #${id}.`);
      continue;
    }
    if (m.status === 'alumni') {
      err('LEAVER_ALREADY_ALUMNI', `${m.fullName} đã là cựu thành viên.`, id);
      continue;
    }
    if (leavingIds.has(id)) continue;
    const reason = String(l?.reason ?? '').trim();
    if (reason.length > 200) err('LEAVER_REASON_TOO_LONG', `${m.fullName}: lý do tối đa 200 ký tự.`, id);
    leavingIds.add(id);
    leaving.push({ memberId: id, reason });

    const s = snap.standings.get(id);
    if (s && s.owes > 0) {
      warn('LEAVER_OWES', `${m.fullName} còn nợ ${vnd(s.owes)} trên ${s.owesBills} khoản. Vẫn đăng nhập được với tư cách cựu thành viên để trả.`, id);
    }
    if (s && s.owed > 0) {
      warn('LEAVER_OWED', `${m.fullName} còn được nợ ${vnd(s.owed)} trên ${s.owedBills} khoản. Vẫn xác nhận được khi nhận tiền.`, id);
    }
    if (s && (s.openTasks > 0 || s.projects > 0)) {
      warn(
        'LEAVER_TASKS',
        `${m.fullName} sẽ được gỡ khỏi ${s.projects} dự án${s.openTasks > 0 ? ` và ${s.openTasks} task chưa xong; task không còn ai làm sẽ được báo cho quản lý dự án để giao lại` : ''}.`,
        id,
      );
    }
    if (id === actor.memberId) {
      warn('SELF_LEAVING', 'Bạn đang tự chuyển mình thành cựu thành viên: sau bước này bạn mất mọi vai trò.', id);
    }
  }

  // --- Final role sets ---
  const newEmails = new Set(newMembers.map((n) => n.email));
  const finalById = new Map<string, number[]>();
  const finalByEmail = new Map<string, number[]>();
  const seenTargets = new Set<string>();
  for (const entry of Array.isArray(plan.roles) ? plan.roles : []) {
    const ids = [...new Set((Array.isArray(entry?.roleIds) ? entry.roleIds : []).map(Number))];
    const unknownRole = ids.find((rid) => !roleById.has(rid));
    if (unknownRole !== undefined) {
      err('ROLE_UNKNOWN', `Vai trò #${unknownRole} không tồn tại.`);
      continue;
    }
    if (entry?.memberId !== undefined && entry.memberId !== null && entry.memberId !== '') {
      const id = String(entry.memberId);
      const m = byId.get(id);
      if (!m) {
        err('ROLE_TARGET_UNKNOWN', `Không tìm thấy thành viên #${id} để gán vai trò.`);
        continue;
      }
      if (seenTargets.has(`id:${id}`)) {
        err('ROLE_TARGET_DUPLICATE', `${m.fullName} được gán vai trò hai lần.`, id);
        continue;
      }
      seenTargets.add(`id:${id}`);
      if (leavingIds.has(id) || m.status === 'alumni') {
        if (ids.length > 0) err('ROLE_FOR_ALUMNI', `${m.fullName} rời CLB nên không giữ vai trò được.`, id);
        continue;
      }
      finalById.set(id, ids);
    } else {
      const email = String(entry?.email ?? '').trim().toLowerCase();
      if (!newEmails.has(email)) {
        err('ROLE_TARGET_UNKNOWN', `Không có thành viên mới nào với email ${email || '(trống)'}.`);
        continue;
      }
      if (seenTargets.has(`email:${email}`)) {
        err('ROLE_TARGET_DUPLICATE', `${email} được gán vai trò hai lần.`);
        continue;
      }
      seenTargets.add(`email:${email}`);
      finalByEmail.set(email, ids);
    }
  }

  const roleChanges: RoleChange[] = [];
  const keeping: Array<{ memberId: string; roleIds: number[] }> = [];
  for (const m of snap.members) {
    if (m.status === 'alumni') continue;
    const after = leavingIds.has(m.id) ? [] : (finalById.get(m.id) ?? m.roleIds);
    if (!sameSet(m.roleIds, after)) roleChanges.push({ memberId: m.id, email: null, before: m.roleIds, after });
    const kept = after.filter((rid) => m.roleIds.includes(rid));
    if (!leavingIds.has(m.id) && kept.length > 0) keeping.push({ memberId: m.id, roleIds: kept });
  }
  for (const n of newMembers) {
    const after = finalByEmail.get(n.email) ?? [];
    if (after.length > 0) roleChanges.push({ memberId: null, email: n.email, before: [], after });
  }

  // Escalation guard: every role granted or taken away needs the actor to hold all of its permissions.
  const blocked = new Map<number, Permission[]>();
  for (const c of roleChanges) {
    for (const rid of changedRoleIds(c.before, c.after)) {
      const role = roleById.get(rid)!;
      const missing = missingToGrant(actor.permissions, role);
      if (missing.length > 0) blocked.set(rid, missing);
    }
  }
  for (const [rid, missing] of blocked) {
    err('ROLE_ESCALATION', `Bạn không đủ quyền để cấp hoặc thu vai trò "${roleById.get(rid)!.name}" (thiếu: ${missing.join(', ')}).`);
  }

  // Lockout guard: someone who can already sign in must still hold the system role.
  if (systemRole) {
    const admins = snap.members.filter((m) => {
      if (m.status === 'alumni' || !m.active || leavingIds.has(m.id)) return false;
      return (finalById.get(m.id) ?? m.roleIds).includes(systemRole.id);
    });
    if (admins.length === 0) {
      err(
        'NO_ADMIN_LEFT',
        `Sau khi chuyển gen phải còn ít nhất một thành viên cũ, ở lại và đăng nhập được, giữ vai trò "${systemRole.name}". Thành viên mới chưa đặt mật khẩu nên chưa tính.`,
      );
    }
  }

  // Roles that had holders and would end up with none.
  for (const role of snap.roles) {
    if (role.isSystem) continue;
    const hadHolder = snap.members.some((m) => m.status === 'active' && m.roleIds.includes(role.id));
    if (!hadHolder) continue;
    const holders =
      snap.members.filter((m) => m.status === 'active' && !leavingIds.has(m.id) && (finalById.get(m.id) ?? m.roleIds).includes(role.id))
        .length + [...finalByEmail.values()].filter((ids) => ids.includes(role.id)).length;
    if (holders === 0) warn('ROLE_EMPTY', `Vai trò "${role.name}" sẽ không còn ai giữ ở gen mới.`);
  }

  // A role changing hands should come with a handover note from the outgoing holder,
  // written BEFORE the change: afterwards they no longer hold the role and cannot.
  if (snap.rolesWithNote) {
    const changing = new Set<number>();
    for (const c of roleChanges) for (const rid of c.before.filter((r) => !c.after.includes(r))) changing.add(rid);
    for (const rid of changing) {
      const role = roleById.get(rid);
      if (role && !role.isSystem && !snap.rolesWithNote.has(rid)) {
        warn('NOTE_MISSING', `Vai trò "${role.name}" đổi người nhưng chưa có ghi chú bàn giao cho gen hiện tại. Nên nhờ người đang giữ viết trước khi chuyển.`);
      }
    }
  }

  const welcome = String(plan.welcome ?? '').trim();
  if (welcome.length > 1000) err('WELCOME_TOO_LONG', 'Lời chào tối đa 1000 ký tự.');

  const staying = snap.members.filter((m) => m.status === 'active' && !leavingIds.has(m.id)).length;
  return {
    errors,
    warnings,
    summary: { newMembers: newMembers.length, staying, leaving: leaving.length, roleChanges: roleChanges.length },
    clean: { gen, newMembers, leaving, roleChanges, keeping, sendInvites: Boolean(plan.sendInvites), welcome },
  };
}

/**
 * Who may be put on a NEW bill: current members who can sign in. Alumni and
 * locked accounts are off new bills; their old bills are untouched. Returns
 * the names to refuse, empty when everyone is eligible.
 */
export function ineligibleForNewBill(rows: ReadonlyArray<{ full_name: string; status: string; active: number }>): string[] {
  return rows.filter((r) => r.status !== 'active' || r.active !== 1).map((r) => r.full_name);
}

/**
 * One member leaving (→ alumni) outside a gen change. Returns the refusal
 * message, or null when allowed. They lose every role, so the same
 * escalation and lockout rules as a handover apply.
 */
export function checkLeave(member: SnapshotMember, snap: Pick<HandoverSnapshot, 'members' | 'roles'>, actor: Actor): string | null {
  if (member.status === 'alumni') return `${member.fullName} đã là cựu thành viên.`;
  const roleById = new Map(snap.roles.map((r) => [r.id, r]));
  for (const rid of member.roleIds) {
    const role = roleById.get(rid);
    if (role && missingToGrant(actor.permissions, role).length > 0) {
      return `Bạn không đủ quyền để thu vai trò "${role.name}" của ${member.fullName}.`;
    }
  }
  const system = snap.roles.find((r) => r.isSystem);
  if (system && member.roleIds.includes(system.id)) {
    const others = snap.members.filter(
      (m) => m.id !== member.id && m.status === 'active' && m.active && m.roleIds.includes(system.id),
    );
    if (others.length === 0) return `${member.fullName} là "${system.name}" cuối cùng. Gán vai trò này cho người khác trước.`;
  }
  return null;
}
