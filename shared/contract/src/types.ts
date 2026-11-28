import type { UploadBytes } from './media.js';
import type { Team } from './teams.js';
/**
 * Domain types shared by frontend, backend router codegen and the mailer.
 *
 * These describe the API responses shared by the frontend and Worker.
 */

import type { MemberStatus } from './generations.js';
import type { Permission, RoleRef } from './permissions.js';

/** Bill lifecycle. PENDING_APPROVAL only ever applies to member-created bills. */
export type BillStatus = 'OPEN' | 'DONE' | 'PENDING_APPROVAL' | 'REJECTED' | 'CANCELLED';

/** Per-member share state. PENDING = member said they paid, owner has not confirmed. */
export type PaidStatus = 'PAID' | 'UNPAID' | 'PENDING';

export type SplitType = 1 | 2; // 1 = equal, 2 = custom

export type LogLevel = 'INFO' | 'WARN' | 'ERROR';

/**
 * A member as the API exposes it. Password hashes are deliberately absent.
 */
export interface Member {
  memberId: string;
  /** Stable UUIDv4 for profile links; memberId is the internal database key. */
  publicId: string;
  fullName: string;
  email: string;
  bankCode: string;
  bankNumber: string;
  bankOwner: string;
  /** Empty for an ordinary member. Permissions are the union over these. */
  roles: RoleRef[];
  /** False = locked out (cannot sign in). Independent of `status`. */
  active: boolean;
  /** 'alumni' = left the club: can sign in to settle up, but is off new bills and holds no roles. */
  status: MemberStatus;
  /** The gen this member joined in. */
  genName: string | null;
  /** Every gen they have been in, oldest first (Plan CD): ids of `AppData.generations`. Joined in 5 and stayed: [5, 6]. */
  genIds: string[];
  /**
   * Bank details complete enough to be paid by QR (bankComplete). Sent for
   * everyone, unlike the details themselves, so the create-bill screen offers
   * only payers who can be paid.
   */
  bankReady: boolean;
  /** Same-origin path of their picture, or null: the UI then shows their initial. */
  avatarUrl: string | null;
  /** Their Ban (Plan AL), or null. A way to group people, never a permission. */
  teamId: number | null;
}

/**
 * The signed-in member's own profile: a Member plus what they may do.
 *
 * Permissions are resolved on the server for every request, so this list is
 * only what the UI uses to decide what to SHOW. It is refreshed periodically,
 * which is how a role change reaches an open tab without a re-login.
 */
export interface Me extends Member {
  permissions: Permission[];
}

export interface Bank {
  code: string;
  name: string;
}

/** A bank as the admin list shows it: with its VietQR BIN and how many members use it. */
export interface BankAdminRow extends Bank {
  /** NAPAS BIN (6 digits), '' when unknown. */
  vietqrId: string;
  /** Members (any status) whose account is at this bank. A bank in use cannot be deleted. */
  memberCount: number;
}

export interface BankInput {
  /** Short code used in transfer QR codes, e.g. "VCB". Fixed once created. */
  code: string;
  name: string;
  vietqrId: string;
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
  /** Who fronted it: shares to the same person are paid in one transfer (Plan CE A2). */
  payerId: string;
  /** The payer's account, to copy or to open a bank app with (Plan BZ): what `qrUrl` already carries. Absent once settled, and when they have none. */
  payerBank?: { bankCode: string; bankNumber: string; bankOwner: string };
  date: string;
  /** Days since the khoản's date (what decides a reminder). The screen says `dueDate` and `daysPastDue` instead. */
  daysOverdue: number;
  /** The khoản's date plus REMINDER_DAYS_THRESHOLD, 'YYYY-MM-DD' (Plan CE A4): the day it is due. */
  dueDate: string;
  /** Whole days after `dueDate`, 0 while not yet due: the "quá hạn N ngày" every screen and reminder says. */
  daysPastDue: number;
  /** Member confirmed the transfer; awaiting bill-owner approval. */
  pending: boolean;
  paidDate?: string;
}

export interface MemberDebts {
  totalDebt: number;
  debts: DebtItem[];
  /** Capped at the 200 most recent settled shares, paged on the screen (Plan BK). */
  paidHistory: DebtItem[];
}

/** One month of billing activity, for the trend chart. */
export type ReportGroup = 'day' | 'week' | 'month';

export interface ReportRange {
  from: string;
  to: string;
  group?: ReportGroup;
}

export interface DashboardFilter extends ReportRange {
  group: ReportGroup;
}

export interface MonthlyPoint {
  /** 'YYYY-MM'. */
  month: string;
  /** Total split across members for bills dated in this month. */
  billed: number;
  /** Total settled during this month, regardless of when the bill was raised. */
  collected: number;
}

/**
 * Outstanding money grouped by how overdue it is.
 *
 * Ordered buckets, worst last. This is the one view that says whether the
 * club has a recent problem or a chronic one — a total alone cannot.
 */
export interface AgingBucket {
  key: 'current' | 'd1_7' | 'd8_30' | 'd30_plus';
  label: string;
  amount: number;
  count: number;
}

export interface DashboardData {
  stats: {
    totalDebt: number;
    /** Unpaid shares, all of them (Plan BF: "31 khoản"). */
    debtCount: number;
    /** Shares past the reminder threshold: how many and how much (no longer capped by the list below). */
    overdueCount: number;
    overdueAmount: number;
    paidAmount: number;
    /** Shares paid this month. */
    paidCount: number;
    /** Current members, for "14 trên 48 người". */
    members: number;
  };
  overdueDebts: Array<{
    billId: number;
    memberName: string;
    amount: number;
    description: string;
    daysOverdue: number;
  }>;
  byMember: Array<{ memberId: string; memberName: string; totalDebt: number }>;
  /** Oldest first, most recent last. Up to 6 months. */
  monthly: MonthlyPoint[];
  aging: AgingBucket[];
  /** The club fund's reimbursements: approved and not yet paid back, and paid back this month. */
  reimburse: { owed: number; owedCount: number; paidThisMonth: number };
  /** Money per event or project (bills and reimbursements that are live or done), biggest first. */
  byTag: Array<BillTag & { total: number; bills: number }>;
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
  /** Every Ban, archived ones included (members may still point at none of them). */
  teams: Team[];
  settings: Settings;
  banks: Bank[];
  /** Every gen, oldest first (Plan CD): what `Member.genIds` point at, so a gen's name is not repeated per member. */
  generations?: GenRef[];
}

/** A gen as a label needs it (Plan CD). */
export interface GenRef {
  id: string;
  name: string;
  current: boolean;
}

export interface Session {
  token: string;
  profile: Me;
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
  from?: string;
  to?: string;
  /** Server clamps this; do not rely on large values being honoured. */
  limit?: number;
  level?: LogLevel | '';
  search?: string;
}

/**
 * Payload of the create-bill form.
 *
 * The session token is NOT here — it travels in the Authorization header like
 * every other authenticated call.
 *
 * `customAmounts` is only read when splitType is 2 (custom); for an equal split
 * the server divides totalAmount across selectedMembers itself.
 */
/** 'split': shared among members. 'reimburse': the club fund pays the payer back (no splits). */
export type BillKind = 'split' | 'reimburse';

/** What a bill was spent on: an event or a project, for costs per event. */
export interface BillTag {
  kind: 'event' | 'project';
  id: number;
  name: string;
}

export interface CreateBillInput {
  /** Defaults to 'split'. A reimbursement ignores selectedMembers, splitType and customAmounts. */
  kind?: BillKind;
  /** Optional link to an event or a project (one of the two). */
  eventId?: number | null;
  projectId?: number | null;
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
  /** Plan AR: the person was told an identical khoản was made in the last five minutes and means it. */
  allowDuplicate?: boolean;
}

export interface CreateBillResult {
  billId: number;
  /** OPEN when the creator holds bills.approve, PENDING_APPROVAL otherwise. */
  status: BillStatus;
  /**
   * The email notice was asked for and the bill is live: one mail per member owing is queued with
   * the bill (Plan BM). The creator's screen sends them in rounds (sendBillMail) and shows the
   * progress; the 5-minute job sends whatever the screen did not, so a closed tab loses nothing.
   */
  mailToSend?: boolean;
}

export type BillMailKind = 'notice' | 'remind';

/** One kind of a bill's mail (Plan BM): who got it, who is still to, who failed and why. */
export interface BillMailRound {
  kind: BillMailKind;
  total: number;
  sent: number;
  failed: number;
  /** Nothing to tell any more when its turn came (paid, the bill closed, the account locked). */
  skipped: number;
  pending: number;
  /** When the last mail of the round went or failed. */
  lastAt?: string;
  /** Failed mails; `willRetry` while the system still tries again by itself (3 tries in all). */
  failures: Array<{ memberId: string; memberName: string; error: string; willRetry: boolean }>;
  skips: Array<{ memberId: string; memberName: string; reason: string }>;
  /** The account's sending limit was reached: why the rest waits. */
  paused?: string;
}

/**
 * A bill awaiting approval. `billId` remains a string in this read model;
 * other bill read models use a number for the same internal database key.
 */
export interface PendingBill {
  billId: string;
  kind: BillKind;
  tag: BillTag | null;
  attachmentCount: number;
  description: string;
  total: number;
  payerName: string;
  date: string;
  createdByName: string;
  members: Array<{ name: string; amount: number }>;
}

export interface PendingPayment {
  billId: number;
  memberId: string;
  memberName: string;
  description: string;
  amount: number;
  /** Owner of the bill — shown to admins reviewing someone else's bill. */
  payerName: string;
  payerId: string;
  /** The bill's day, 'YYYY-MM-DD'. */
  billDate: string;
  /** When the member said they transferred (ISO, +07:00); null for a claim made before 17/10/2026. */
  claimedAt: string | null;
}

/**
 * A bill the signed-in user created, in any state.
 *
 * Deliberately NOT an extension of PendingBill: getMyCreatedBills returns a
 * narrower row with no member breakdown, no payerName and no createdByName.
 * Modelling it as an extension would let a screen render fields the server
 * never sends.
 */
export interface MyCreatedBill {
  billId: string;
  kind: BillKind;
  description: string;
  total: number;
  date: string;
  status: BillStatus;
  /**
   * Why an admin rejected it. Present only for REJECTED bills.
   *
   * The reason was already being recorded and emailed, but never shown in the
   * app — the creator saw a bare "Đã từ chối" badge and had to go hunting
   * through their inbox to find out what to fix.
   */
  rejectionReason?: string;
  /** Mails of this bill that failed for good (Plan BM): Bill tôi tạo marks it, the bill says who. */
  mailFailed?: number;
  /** Plan BV: the list holds the khoản the member created or fronted, so each says who did which. */
  payerName: string;
  createdByName: string;
  /** Members other than the payer who have not paid their share yet (0 once it is all in). */
  unpaid: number;
  /** Of those, the ones who reported paying and wait on the viewer to confirm; 0 unless the viewer fronted it (Plan CE A5). */
  toConfirm?: number;
}

/** Drives the red dot on the Duyệt tab. */
/**
 * An unsettled share on a bill the caller paid for.
 *
 * These were previously invisible: the Duyệt screen only listed PENDING, so a
 * member who paid in cash — or who simply never opens the app — left a share
 * stuck at UNPAID with nowhere for the payer to act on it.
 */
export interface UnsettledShare {
  billId: number;
  memberId: string;
  memberName: string;
  description: string;
  amount: number;
  /** PENDING means the member has claimed they transferred; UNPAID means nothing yet. */
  paidStatus: 'UNPAID' | 'PENDING';
  daysOverdue: number;
}

/** Duyệt (Plan BV): what is waiting on the caller, or what the caller has dealt with. */
export type ApprovalView = 'todo' | 'done';
/** Waiting on the caller: approve a new khoản, confirm shares reported as paid, or pay a club reimbursement back. */
export type ApprovalTodo = 'approve' | 'confirm' | 'refund';
/** Dealt with by the caller: approved, refused, confirmed shares, paid a reimbursement back. */
export type ApprovalDone = 'approved' | 'rejected' | 'confirmed' | 'reimbursed';

/** One khoản in Duyệt, with the one thing the caller did or has to do about it. */
export interface MyApprovalRow {
  billId: number;
  kind: BillKind;
  status: BillStatus;
  description: string;
  date: string;
  payerName: string;
  createdByName: string;
  what: ApprovalTodo | ApprovalDone;
  /** Shares involved, for confirm and confirmed. */
  shares?: number;
  /** The money the row is about: the khoản's total, or the shares' sum. */
  amount: number;
  /** Done: when the caller did it (ISO, or a calendar day when only the day is known). */
  at?: string;
}

export interface MyApprovalsQuery {
  view: ApprovalView;
  /** One of the `what` values, or all when empty. */
  chip?: ApprovalTodo | ApprovalDone;
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface MyApprovals {
  rows: MyApprovalRow[];
  /** Rows matching the chip and search, before paging. */
  total: number;
  /** Rows per kind under the search only, for the chips. */
  counts: Partial<Record<ApprovalTodo | ApprovalDone, number>>;
  /** Every row of this view, whatever the chip and search. */
  all: number;
}

export interface PendingCounts {
  /** Shares the caller still needs to pay. */
  unpaidForMe?: number;
  /** Notices still waiting for explicit acknowledgement. */
  acknowledgements?: number;
  /** Campaigns waiting for the caller to review, for mail.approve only. */
  campaignsToApprove?: number;
  /** Payments awaiting approval by the caller as bill owner. */
  ownerPending: number;
  /** Bills awaiting approval (holders of bills.approve only; 0 otherwise). */
  pendingBills: number;
  /** All pending payments club-wide (holders of bills.approve only; 0 otherwise). */
  adminPending: number;
  /** Unread notifications in the caller's own inbox. Rides this poll to avoid a second one. */
  unreadNotifications: number;
  /** Tasks waiting on the caller: assigned and not yet submitted, plus their own tasks awaiting review. */
  tasksForMe: number;
  /** Approved reimbursements the club still has to pay back (holders of bills.approve only; 0 otherwise). */
  reimbursePending: number;
  /**
   * A short fingerprint of the caller's own profile and access (Plan AU 2): the
   * page reads its profile again only when this changes, instead of polling it.
   */
  profileStamp: string;
}

/** A receipt or other proof on a bill. The bytes are fetched with getBillAttachment. */
export interface BillAttachment {
  id: number;
  name: string;
  contentType: string;
  size: number;
  uploadedByName: string;
  createdAt: string;
}

export interface UploadAttachmentInput {
  filename: string;
  /** The file's bytes (UploadBytes: base64, or sent as multipart). Images are shrunk in the browser first. */
  dataBase64: UploadBytes;
}

export interface AttachmentFile {
  name: string;
  contentType: string;
  dataBase64: string;
}

/**
 * An approved reimbursement the club fund still owes, as the treasurer sees it:
 * with the transfer details into the requester's account (the one place a
 * member's bank details reach someone else, and only holders of bills.approve).
 */
export interface Reimbursement {
  billId: number;
  description: string;
  amount: number;
  date: string;
  requesterId: string;
  requesterName: string;
  bankCode: string;
  bankNumber: string;
  bankOwner: string;
  /** '' when the requester has not filled in their bank details. */
  qrUrl: string;
  transferContent: string;
  tag: BillTag | null;
  attachmentCount: number;
}

export interface UnpaidDebtSummaryRow {
  memberId: string;
  /** Note: this endpoint returns `fullName`, while DashboardData.byMember
   *  returns the same person as `memberName`. Kept faithful to the backend. */
  fullName: string;
  totalDebt: number;
}

/**
 * Result of a manual admin action on a bill. `success: false` with a message is
 * a real, expected outcome here (e.g. "Unknown Action") — not a thrown error.
 */
export interface BillActionResult {
  success: boolean;
  message: string;
  /** Mails put in the bill's queue by this action: the screen sends them next (sendBillMail). */
  queued?: number;
}

export interface NewMemberInput {
  fullName: string;
  email: string;
}

/** One round of password-reset mails (Plan AG): per member, sent or why not. */
export interface PasswordResetRound {
  results: Array<{ memberId: string; ok: boolean; error?: string }>;
  /** The mail provider's quota ran out: the rest of the list was not tried. */
  quotaHit: boolean;
}

/**
 * Whether a member can be deleted for good (19/11/2026): what keeps their name (each stops it), what goes with them,
 * and a refusal that is not about records (oneself, the last administrator).
 */
export interface MemberDeletion {
  memberId: string;
  fullName: string;
  email: string;
  blockers: Array<{ what: string; count: number }>;
  removes: Array<{ what: string; count: number }>;
  refused?: string;
  canDelete: boolean;
}

/** A CSV list added in one batch: who was added, and every row left out with why. */
export interface ImportMembersResult {
  added: Array<{ memberId: string; fullName: string; email: string }>;
  skipped: Array<{ row: number; fullName: string; email: string; reason: string }>;
}

/** The most rows one import takes (D1 bound-parameter and query caps). */
export const IMPORT_MAX_ROWS = 300;

/**
 * Manual actions an admin can fire against a live (OPEN) bill.
 * These two strings are the only ones triggerBillAction recognises; anything
 * else comes back as { success: false, message: 'Unknown Action' }.
 */
export interface BillSplitDetail {
  memberId: string;
  memberName: string;
  amount: number;
  paidStatus: PaidStatus;
  paidDate?: string;
  /** When this person said they had paid (ISO, Vietnam time), while that is still known. Plan BV. */
  claimedAt?: string;
  /** The caller, the payer, may confirm or refuse this person's reported payment (status PENDING). */
  canReview?: boolean;
  /** The caller, the payer, may record this person as having paid although they have not said so (cash). */
  canSettle?: boolean;
  /** The caller may take back the confirmation of this person (status PAID), saying why: the payer for 30 days, then an approver (Plan AR). */
  canRevoke?: boolean;
  /** The caller, an approver, may record this person as paid for a payer whose account is locked, saying why (Plan AR). */
  canSettleOnBehalf?: boolean;
}

/** One line of a khoản's history, oldest first. `day` marks a time that is only known as a calendar day. */
export interface BillTimelineEntry {
  kind: 'created' | 'approved' | 'rejected' | 'claimed' | 'confirmed' | 'refused' | 'recorded' | 'revoked' | 'edited' | 'reimbursed' | 'cancelled';
  at: string;
  day?: boolean;
  /** Who did it, when that is known. */
  byName?: string;
  /** The member it concerns (a share reported or confirmed). */
  subjectName?: string;
  /** A reason (rejected, cancelled). */
  note?: string;
}

/** Where a club reimbursement is paid: the requester's account, for the person who pays it back. */
export interface BillRefundTarget {
  bankCode: string;
  bankNumber: string;
  bankOwner: string;
  /** '' when the requester has not filled in their bank details. */
  qrUrl: string;
  transferContent: string;
}

/**
 * One bill, in full.
 *
 * The `can*` flags are computed on the server from the bill's state and the
 * caller's identity. The UI renders them rather than re-deriving the rules, so
 * the button someone can see and the action the server will accept cannot
 * disagree.
 */
export interface BillDetail {
  billId: number;
  kind: BillKind;
  tag: BillTag | null;
  attachments: BillAttachment[];
  /** The caller may add receipts. */
  canAttach: boolean;
  /** Reimbursement paid back: when and by whom. */
  reimbursedAt?: string;
  reimbursedByName?: string;
  /** The caller (fund.pay, Plan AR) may mark this reimbursement as paid back. */
  canMarkReimbursed: boolean;
  /** Paying it back needs the transfer attached by the caller first (Plan AR). */
  reimburseNeedsProof?: boolean;
  /** The caller may take a payment back within 24 hours, saying why (Plan AR). */
  canUndoReimburse?: boolean;
  /** The caller may email the unpaid a reminder now: an approver, or the payer once a day (Plan Y). */
  canRemind: boolean;
  /** Why the payer cannot remind right now (already reminded today), when that is the only reason. */
  remindBlocked?: string;
  /** The caller may send everyone the bill's email again (approvers). */
  canResend: boolean;
  /** The bill's mail, for its creator, its payer and approvers (Plan BM); absent for anyone else. */
  mail?: BillMailRound[];
  /** The caller may put failed mails back in the queue (creator, payer, approvers, while the bill is open). */
  canRetryMail: boolean;
  description: string;
  total: number;
  date: string;
  status: BillStatus;
  splitType: SplitType;
  payerId: string;
  payerName: string;
  createdByName: string;
  /** Plan BV: when it was made, and who approved it and when (empty if it never waited for approval or the log could not tell). */
  createdAt: string;
  approvedAt?: string;
  approvedByName?: string;
  /** The caller may approve it (an approver, while it waits; never their own reimbursement). */
  canApprove: boolean;
  /** The caller may refuse it while it waits for approval. */
  canReject: boolean;
  /** Why the caller cannot approve it, when that is the only reason. */
  approveBlocked?: string;
  /** The requester's account, only for the person who may pay the reimbursement back (and only then). */
  refund?: BillRefundTarget;
  /** The khoản's history, oldest first. */
  timeline: BillTimelineEntry[];
  splits: BillSplitDetail[];
  /** Amounts and membership may change: nobody has paid or claimed to. */
  canEditFully: boolean;
  /** Description and date only: money has started moving. */
  canEditBasics: boolean;
  canCancel: boolean;
  /** Why editing or cancelling is blocked, when it is: one short sentence, no names in it. */
  lockedReason?: string;
  /** Who it is about (paid, or reported and waiting), for the screen to show a few and "và N người khác". */
  lockedNames?: string[];
  cancelReason?: string;
}

/** Fields beyond description/date are only honoured when canEditFully. */
export interface UpdateBillInput {
  description: string;
  date: string;
  totalAmount?: number;
  paidByMemberId?: string;
  selectedMembers?: string[];
  splitType?: SplitType;
  customAmounts?: Record<string, number>;
}

/** NOTIFY_NEW: the first notice of a bill just created, sent once by its creator's screen (17/10/2026). */
/**
 * RESEND_ALL and REMIND_UNPAID queue a round of mail; RETRY_FAILED puts the failed ones back in the
 * queue (Plan BM). NOTIFY_NEW is what screens before Plan BM ask after creating: it sends a round.
 */
export type BillAction = 'RESEND_ALL' | 'REMIND_UNPAID' | 'NOTIFY_NEW' | 'RETRY_FAILED';

export type MailProviderName = 'smtp' | 'resend';

/**
 * Mail configuration as the admin screen sees it.
 *
 * Secrets are never returned — `hasPassword` / `hasApiKey` say whether one is
 * stored, which is all the UI needs to render "•••• (đã lưu)" versus an empty
 * field.
 */
export interface MailSettings {
  enabled?: boolean;
  provider: MailProviderName;
  fromAddress: string;
  fromName: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  hasPassword: boolean;
  hasApiKey: boolean;
  /** Which account this is (Plan CG 3): 1 the main one, 2 the one used when the first is out. */
  account: number;
  /** Saved with a sending address (account 1 also counts the deployment secrets). */
  configured: boolean;
  /** Mails this account may send in a rolling 24 hours (Gmail allows 500). */
  dailyBudget: number;
  /** Plan CG 7, on the main account's settings: the address Email Routing hands to the Worker, '' while off. */
  replyInbox?: string;
  /** Where each reply is also forwarded (verified in Email Routing); '' for nowhere. */
  replyForwardTo?: string;
  /**
   * True when the values shown come from deployment secrets rather than the
   * database — i.e. nothing has been configured through this screen yet.
   */
  usingEnvFallback: boolean;
}

/** Omitted secret fields mean "keep what is stored"; empty string means "clear". */
export interface MailSettingsInput {
  enabled?: boolean;
  provider: MailProviderName;
  fromAddress: string;
  fromName: string;
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpPassword?: string;
  resendApiKey?: string;
  /** Which account is saved (Plan CG 3); absent: the main one. */
  account?: number;
  /** Mails a rolling 24 hours; absent keeps what is stored. */
  dailyBudget?: number;
  /** Plan CG 7, saved with the main account: absent keeps what is stored, '' turns replies off. */
  replyInbox?: string;
  replyForwardTo?: string;
}

/** Outcome of a real send, including the provider's own error text. */
export interface MailTestResult {
  ok: boolean;
  provider: string;
  /** Always the caller's own address — a test never mails anyone else. */
  to: string;
  error?: string;
  quotaExceeded?: boolean;
}

// --- Public site: articles ------------------------------------------------

export type PostCategory = 'tin-tuc' | 'thong-bao' | 'su-kien';
export type PostStatus = 'DRAFT' | 'PUBLISHED';

export const POST_CATEGORY_LABELS: Record<PostCategory, string> = {
  'tin-tuc': 'Tin tức',
  'thong-bao': 'Thông báo',
  'su-kien': 'Sự kiện',
};

/**
 * An article as the PUBLIC site sees it.
 *
 * There is no author email, no member id — only a display name. This shape is
 * the boundary: anything not on it cannot leak to an unauthenticated visitor.
 */
export interface PublicPost {
  slug: string;
  title: string;
  excerpt: string;
  coverUrl: string | null;
  category: PostCategory;
  publishedAt: string;
  authorName: string;
}

/** A single article, with its Markdown body. */
export interface PublicPostDetail extends PublicPost {
  body: string;
}

export interface PostListResult {
  posts: PublicPost[];
  total: number;
}

/** The admin view: includes drafts and the fields needed to edit. */
export interface AdminPost extends PublicPostDetail {
  id: number;
  publicId: string;
  status: PostStatus;
  /** A draft due to go public on the hour (Vietnam time, ISO +07:00), Plan Z. */
  scheduledAt?: string;
}

/** The editor's working copy, as saved on the server while writing (Plan Z). */
export interface PostDraftData {
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  coverUrl: string;
  category: PostCategory;
}

export interface ServerPostDraft {
  data: PostDraftData;
  /** Vietnam time, ISO +07:00. */
  savedAt: string;
}

/** The bill being written, saved on the account as the member goes (Plan BM). Money is whole dong. */
export interface BillDraftData {
  kind: BillKind;
  desc: string;
  amount: number;
  /** YYYY-MM-DD. */
  date: string;
  payer: string;
  /** Member ids in the order they were ticked: the server gives any remainder to the first ones. */
  selected: string[];
  /** 1 = split equally, 2 = custom amounts. */
  mode: 1 | 2;
  custom: Record<string, number>;
  /** '', 'event:12' or 'project:4'. */
  tag: string;
  sendEmail: boolean;
  /** The step the member was on (1 to 6). */
  step: number;
}

export interface ServerBillDraft {
  data: BillDraftData;
  /** Vietnam time, ISO +07:00. */
  savedAt: string;
}

export interface PostInput {
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  coverUrl?: string;
  category: PostCategory;
}

export interface Ok {
  success: true;
}

/**
 * Changing a password bumps the member's token version, which revokes every
 * existing token including the caller's. The server therefore hands back a
 * freshly signed one so the current session survives the change.
 */
export interface PasswordChanged extends Ok {
  token: string;
}
