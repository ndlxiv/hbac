/**
 * Domain types shared by frontend, backend router codegen and the mailer.
 *
 * These mirror the Google Sheet columns declared in `backend/src/00_config.js`
 * (CONFIG.COLS). When a column moves, this file and CONFIG must move together —
 * that pairing is the whole reason the types live outside both apps.
 */

export type Role = 'admin' | 'member';

/** Bill lifecycle. PENDING_APPROVAL only ever applies to member-created bills. */
export type BillStatus = 'OPEN' | 'DONE' | 'PENDING_APPROVAL' | 'REJECTED';

/** Per-member share state. PENDING = member said they paid, owner has not confirmed. */
export type PaidStatus = 'PAID' | 'UNPAID' | 'PENDING';

export type SplitType = 1 | 2; // 1 = equal, 2 = custom

export type LogLevel = 'INFO' | 'WARN' | 'ERROR';

/**
 * A member as the API exposes it. PASSWORD_HASH (Data column 8) is deliberately
 * absent — `getAllMembers` never reads that column, and adding it here would be
 * the first step toward leaking it.
 */
export interface Member {
  memberId: string;
  fullName: string;
  email: string;
  bankCode: string;
  bankNumber: string;
  bankOwner: string;
  role: Role;
  active: boolean;
}

export interface Bank {
  code: string;
  name: string;
}

export interface BankUpdate {
  bankCode: string;
  bankNumber: string;
  bankOwner: string;
}

/** One member's share of one bill, as shown in the member portal. */
export interface DebtItem {
  billId: number;
  description: string;
  amount: number;
  qrUrl: string;
  transferContent: string;
  payerName: string;
  date: string;
  daysOverdue: number;
  /** Member confirmed the transfer; awaiting bill-owner approval. */
  pending: boolean;
  paidDate?: string;
}

export interface MemberDebts {
  totalDebt: number;
  debts: DebtItem[];
  /** Capped at the 20 most recent settled shares. */
  paidHistory: DebtItem[];
}

export interface DashboardData {
  stats: { totalDebt: number; overdueCount: number; paidAmount: number };
  overdueDebts: Array<{
    billId: number;
    memberName: string;
    amount: number;
    description: string;
    daysOverdue: number;
  }>;
  byMember: Array<{ memberId: string; memberName: string; totalDebt: number }>;
}

/** Runtime config keys mirrored from CONFIG.DEFAULT_CONFIG. */
export interface ConfigEntry {
  key: string;
  value: string | number | boolean;
}

export interface Settings {
  configs: ConfigEntry[];
  triggers: { autoReminder: boolean; adminReport: boolean };
}

export interface AppData {
  members: Member[];
  settings: Settings;
  banks: Bank[];
}

export interface Session {
  token: string;
  profile: Member;
  /**
   * The full app payload, piggybacked on login so the client does not need a
   * second getData round-trip. Null when that read failed — the client must
   * fall back to calling getData rather than assuming it is present.
   */
  appData: AppData | null;
}

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  action: string;
  details: string;
  user: string;
}

export interface LogsResult {
  logs: LogEntry[];
  statistics: { totalLogs: number };
}

export interface LogFilter {
  /** Server clamps this; do not rely on large values being honoured. */
  limit?: number;
  level?: LogLevel | '';
  search?: string;
}

/**
 * Payload of the create-bill form.
 *
 * `token` travels inside the object here, unlike every other action which passes
 * it positionally — see ACTIONS.createBillFromFormImproved.tokenArg.
 *
 * `customAmounts` is only read when splitType is 2 (custom); for an equal split
 * the server divides totalAmount across selectedMembers itself.
 */
export interface CreateBillInput {
  token: string;
  description: string;
  totalAmount: number;
  /** ISO yyyy-mm-dd, as produced by <input type="date">. */
  date: string;
  paidByMemberId: string;
  selectedMembers: string[];
  splitType: SplitType;
  sendEmail: boolean;
  /** memberId -> amount. Ignored for an equal split. */
  customAmounts: Record<string, number>;
}

export interface CreateBillResult {
  billId: number;
  /** OPEN when an admin created it, PENDING_APPROVAL when a member did. */
  status: BillStatus;
}

export interface PendingBill {
  billId: number;
  description: string;
  totalAmount: number;
  createdBy: string;
  creatorName: string;
  date: string;
  members: Array<{ memberId: string; memberName: string; amount: number }>;
}

export interface PendingPayment {
  billId: number;
  memberId: string;
  memberName: string;
  description: string;
  amount: number;
  paidDate: string;
}

export interface PendingCounts {
  bills: number;
  payments: number;
}

export interface UnpaidDebtSummaryRow {
  memberId: string;
  memberName: string;
  totalDebt: number;
}

export interface NewMemberInput {
  fullName: string;
  email: string;
  role?: Role;
}

/** Manual actions an admin can fire against a live bill. */
export type BillAction = 'SEND_EMAILS' | 'REMIND_UNPAID' | 'DELETE' | 'CLOSE';

export interface Ok {
  success: true;
}
