/**
 * Generations ("gen", khoá) and the membership lifecycle across them.
 *
 * Once a year the club moves to a new gen: new members join, some members stay
 * (possibly in new roles), some leave. A member who leaves becomes an ALUMNUS:
 * still able to sign in to settle old debts and confirm money they are owed,
 * but off new bills, without roles, and out of club-wide announcements.
 */

/** 'active' = current member; 'alumni' = left the club. Independent of `active` (the login lock). */
export type MemberStatus = 'active' | 'alumni';

export interface Generation {
  id: number;
  name: string;
  /** Free label, e.g. "2026–2027". */
  term: string;
  /** 'YYYY-MM-DD'. */
  startedAt: string;
  endedAt: string | null;
  status: 'current' | 'archived';
  /** Members who joined in this gen (any status). */
  memberCount: number;
}

export interface GenerationInput {
  name: string;
  term: string;
}

/** Money still open around one member, in both directions. */
export interface MemberStanding {
  memberId: string;
  /** Unsettled shares this member owes on live bills (UNPAID + PENDING). */
  owes: number;
  owesBills: number;
  /** Unsettled shares others owe this member on bills they fronted. */
  owed: number;
  owedBills: number;
  /** Unfinished tasks assigned to them, in projects still open: leaving takes them off. */
  openTasks: number;
  /** Open projects they are in: leaving takes them out. */
  projects: number;
}

export interface HandoverNewMember {
  fullName: string;
  email: string;
}

export interface HandoverPlan {
  gen: { name: string; term: string; startedAt: string };
  newMembers: HandoverNewMember[];
  leaving: Array<{ memberId: string; reason: string }>;
  /**
   * The complete role set each person will hold in the new gen. Existing
   * members by id; new members by the email given in `newMembers`. Anyone not
   * listed keeps their current roles (leavers always lose theirs).
   */
  roles: Array<{ memberId?: string; email?: string; roleIds: number[] }>;
  /** Send each new member an email with a code to set their password. */
  sendInvites: boolean;
  /** Optional welcome text announced to every active member. */
  welcome: string;
}

export interface HandoverIssue {
  /** Machine-readable, for tests and UI grouping. */
  code: string;
  message: string;
  memberId?: string;
}

export interface HandoverPreview {
  /** Blocking: the handover will be refused while any remain. */
  errors: HandoverIssue[];
  /** Worth reading, not blocking (e.g. a leaver who still owes money). */
  warnings: HandoverIssue[];
  summary: {
    newMembers: number;
    staying: number;
    leaving: number;
    roleChanges: number;
  };
}

export interface HandoverResult {
  generation: Generation;
  created: number;
  leftCount: number;
  roleChanges: number;
  invitesSent: number;
  invitesFailed: number;
}

/** Everything the wizard needs, in one read. */
export interface HandoverContext {
  current: Generation;
  generations: Generation[];
  members: Array<{
    memberId: string;
    fullName: string;
    email: string;
    genName: string | null;
    roleIds: number[];
    standing: MemberStanding;
  }>;
}

export interface RoleHistoryEntry {
  roleName: string;
  genName: string | null;
  action: 'grant' | 'keep' | 'revoke';
  at: string;
  byName: string | null;
}

export interface MemberProfile {
  memberId: string;
  fullName: string;
  email: string;
  status: MemberStatus;
  genName: string | null;
  leftAt: string | null;
  leftReason: string;
  roles: Array<{ id: number; name: string; isSystem: boolean }>;
  roleHistory: RoleHistoryEntry[];
}

export interface HandoverNote {
  genId: number;
  genName: string;
  content: string;
  updatedByName: string | null;
  updatedAt: string;
}

export interface RoleHandoverNotes {
  roleId: number;
  roleName: string;
  /** True when the caller may write this role's note for the current gen. */
  canEdit: boolean;
  currentGenId: number;
  /** Newest gen first. */
  notes: HandoverNote[];
}

/**
 * Parses a pasted list of new members, one per line: "Họ tên, email",
 * "Họ tên <email>" or tab-separated (a copy from a spreadsheet). Lines that
 * cannot be read are returned separately so the UI can point at them.
 */
export function parseMemberList(text: string): { members: HandoverNewMember[]; invalid: string[] } {
  const members: HandoverNewMember[] = [];
  const invalid: string[] = [];
  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const angle = /^(.*?)<\s*([^>\s]+@[^>\s]+)\s*>\s*$/.exec(line);
    let fullName = '';
    let email = '';
    if (angle) {
      fullName = angle[1]!.trim().replace(/[,;\t]+$/, '').trim();
      email = angle[2]!.trim();
    } else {
      const parts = line.split(/[,;\t]/).map((p) => p.trim()).filter(Boolean);
      const at = parts.findIndex((p) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p));
      if (at >= 0) {
        email = parts[at]!;
        fullName = parts.filter((_, i) => i !== at).join(' ').trim();
      }
    }
    if (fullName && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) members.push({ fullName, email: email.toLowerCase() });
    else invalid.push(line);
  }
  return { members, invalid };
}
