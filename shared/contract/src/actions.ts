/**
 * THE API CONTRACT — single source of truth for every call between frontend and API.
 *
 * Three consumers read this file:
 *   1. frontend/src/api/client.ts — generates the typed `api` object
 *   2. api/src/routes/registry.ts — registers the Hono routes
 *   3. api/test + CI              — asserts every declared route exists
 *
 * Adding an endpoint means editing THIS FILE and writing the handler. Nothing
 * else is maintained by hand.
 *
 * ## Auth
 *
 * The session token travels in `Authorization: Bearer <token>`, never as an
 * argument. The Apps Script version had to pass it positionally — first for
 * most actions, last for the older admin ones, and inside the payload for
 * createBill — because Apps Script's doPost had no access to request headers.
 * Workers do, so that inconsistency is gone.
 */

import type {
  AppData, Bank, BankUpdate, BillAction, BillActionResult, BillDetail, CreateBillInput, CreateBillResult,
  DashboardData, LogFilter, LogsResult, MailSettings, MailSettingsInput, MailTestResult,
  Member, MemberDebts, MyCreatedBill, NewMemberInput, Ok,
  AdminPost, PasswordChanged, PendingBill, PendingCounts, PendingPayment, PostCategory,
  PostInput, PostListResult, PublicPostDetail, Role, Session, Settings,
  UnpaidDebtSummaryRow, UnsettledShare, UpdateBillInput,
} from './types.js';

/** public = no credential. session = any signed-in member. admin = role admin. */
export type AuthLevel = 'public' | 'session' | 'admin';

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export interface ActionSpec {
  readonly method: HttpMethod;
  /**
   * Route path. `:name` segments are filled from the leading arguments, in
   * order; whatever is left becomes the JSON body (POST/PATCH) or the query
   * string (GET/DELETE).
   */
  readonly path: string;
  /** Parameter names, in wire order. */
  readonly args: readonly string[];
  readonly auth: AuthLevel;
}

/** Extracts the `:param` names from a path, in order. */
export function pathParams(path: string): string[] {
  return (path.match(/:[A-Za-z_][A-Za-z0-9_]*/g) ?? []).map((s) => s.slice(1));
}

export const ACTIONS = {
  // --- Auth (public) ---
  login:                { method: 'POST', path: '/auth/login',           args: ['email', 'password'],            auth: 'public' },
  requestPasswordCode:  { method: 'POST', path: '/auth/request-code',    args: ['email'],                        auth: 'public' },
  setPasswordWithCode:  { method: 'POST', path: '/auth/set-password',    args: ['email', 'code', 'newPassword'], auth: 'public' },

  // --- Public site: articles. The ONLY unauthenticated reads in the system. ---
  listPublishedPosts:   { method: 'GET', path: '/public/posts',        args: ['filter'], auth: 'public' },
  getPublishedPost:     { method: 'GET', path: '/public/posts/:slug',  args: ['slug'],   auth: 'public' },

  // --- Session: own account ---
  getData:              { method: 'GET',   path: '/app-data',            args: [],                                  auth: 'session' },
  getMyProfile:         { method: 'GET',   path: '/me',                  args: [],                                  auth: 'session' },
  getMyDebts:           { method: 'GET',   path: '/me/debts',            args: [],                                  auth: 'session' },
  changePassword:       { method: 'POST',  path: '/me/password',         args: ['oldPassword', 'newPassword'],      auth: 'session' },
  updateMyBank:         { method: 'PATCH', path: '/me/bank',             args: ['bank'],                            auth: 'session' },
  confirmMyPayment:     { method: 'POST',  path: '/bills/:billId/confirm-payment', args: ['billId'],                auth: 'session' },
  getMyCreatedBills:    { method: 'GET',   path: '/me/bills',            args: [],                                  auth: 'session' },

  // --- Session: approvals the caller is entitled to (owner or admin, checked in-handler) ---
  getPendingPaymentsForOwner: { method: 'GET', path: '/approvals/payments/mine', args: [],                          auth: 'session' },
  getPendingCounts:     { method: 'GET',   path: '/approvals/counts',    args: [],                                  auth: 'session' },
  reviewPayment:        { method: 'POST',  path: '/bills/:billId/payments/:memberId/review', args: ['billId', 'memberId', 'approve'], auth: 'session' },
  // Unsettled shares on bills the caller paid for, and the payer's own way to
  // settle one directly (cash, or a member who never opens the app).
  getUnsettledShares:   { method: 'GET',   path: '/me/bills/unsettled', args: [],                                auth: 'session' },
  settlePayment:        { method: 'POST',  path: '/bills/:billId/payments/:memberId/settle', args: ['billId', 'memberId', 'settled'], auth: 'session' },

  // --- Admin: members ---
  setMemberRole:        { method: 'PATCH',  path: '/members/:memberId/role',   args: ['memberId', 'role'],          auth: 'admin' },
  addMember:            { method: 'POST',   path: '/members',                  args: ['info'],                      auth: 'admin' },
  setMemberActive:      { method: 'PATCH',  path: '/members/:memberId/active', args: ['memberId', 'active'],        auth: 'admin' },
  updateMemberInfo:     { method: 'PATCH',  path: '/members/:memberId',        args: ['memberId', 'fullName', 'email'], auth: 'admin' },
  adminInviteReset:     { method: 'POST',   path: '/members/:memberId/invite', args: ['memberId'],                  auth: 'admin' },

  // --- Admin: bill approvals ---
  getPendingBills:      { method: 'GET',  path: '/approvals/bills',       args: [],                                 auth: 'admin' },
  approveBill:          { method: 'POST', path: '/bills/:billId/approve', args: ['billId'],                         auth: 'admin' },
  rejectBill:           { method: 'POST', path: '/bills/:billId/reject',  args: ['billId', 'reason'],               auth: 'admin' },
  getAllPendingPayments:{ method: 'GET',  path: '/approvals/payments',    args: [],                                 auth: 'admin' },

  // --- Bills ---
  createBill:           { method: 'POST',  path: '/bills',                args: ['data'],                           auth: 'session' },
  getBillDetail:        { method: 'GET',   path: '/bills/:billId',        args: ['billId'],                         auth: 'session' },
  updateBill:           { method: 'PATCH', path: '/bills/:billId',        args: ['billId', 'data'],                 auth: 'session' },
  cancelBill:           { method: 'POST',  path: '/bills/:billId/cancel', args: ['billId', 'reason'],               auth: 'session' },

  // --- Admin: operations ---
  getDashboardData:     { method: 'GET',   path: '/dashboard',            args: [],                                 auth: 'admin' },
  updateSettings:       { method: 'PATCH', path: '/settings',             args: ['settings'],                       auth: 'admin' },
  getLogs:              { method: 'GET',   path: '/logs',                 args: ['filter'],                         auth: 'admin' },
  toggleReminderTrigger:{ method: 'POST',  path: '/settings/auto-reminder', args: ['enable'],                       auth: 'admin' },
  toggleApprovalReport: { method: 'POST',  path: '/settings/approval-report', args: ['enable'],                     auth: 'admin' },
  getUnpaidDebtSummary: { method: 'GET',   path: '/reports/unpaid-debts', args: [],                                 auth: 'admin' },

  // --- Admin: email configuration ---
  // --- Admin: articles ---
  listAllPosts:         { method: 'GET',    path: '/posts',            args: [],                                 auth: 'admin' },
  getPostForEdit:       { method: 'GET',    path: '/posts/:postId',    args: ['postId'],                         auth: 'admin' },
  createPost:           { method: 'POST',   path: '/posts',            args: ['data'],                           auth: 'admin' },
  updatePost:           { method: 'PATCH',  path: '/posts/:postId',    args: ['postId', 'data'],                 auth: 'admin' },
  setPostStatus:        { method: 'POST',   path: '/posts/:postId/status', args: ['postId', 'published'],        auth: 'admin' },
  deletePost:           { method: 'DELETE', path: '/posts/:postId',    args: ['postId'],                         auth: 'admin' },

  getMailSettings:      { method: 'GET',   path: '/settings/mail',        args: [],                                 auth: 'admin' },
  updateMailSettings:   { method: 'PATCH', path: '/settings/mail',        args: ['settings'],                       auth: 'admin' },
  sendTestEmail:        { method: 'POST',  path: '/settings/mail/test',   args: [],                                 auth: 'admin' },
  triggerBillAction:    { method: 'POST',  path: '/bills/:billId/action', args: ['billId', 'action'],               auth: 'admin' },
} as const satisfies Record<string, ActionSpec>;

export type ActionName = keyof typeof ACTIONS;

export const ACTION_NAMES = Object.keys(ACTIONS) as ActionName[];

/**
 * Wire signature per action: argument tuple -> result.
 *
 * This is hand-written on purpose. Deriving it from ACTIONS would only recover
 * arity, not the types, and arity alone is what we already have at runtime.
 */
export interface ApiSignatures {
  listPublishedPosts: [[filter: { category?: PostCategory; limit?: number; offset?: number }], PostListResult];
  getPublishedPost: [[slug: string], PublicPostDetail];

  listAllPosts: [[], AdminPost[]];
  getPostForEdit: [[postId: number], AdminPost];
  createPost: [[data: PostInput], { id: number; slug: string }];
  updatePost: [[postId: number, data: PostInput], Ok];
  setPostStatus: [[postId: number, published: boolean], Ok];
  deletePost: [[postId: number], Ok];

  login: [[email: string, password: string], Session];
  requestPasswordCode: [[email: string], Ok];
  setPasswordWithCode: [[email: string, code: string, newPassword: string], Session];

  getData: [[], AppData];
  getMyProfile: [[], Member];
  getMyDebts: [[], MemberDebts];
  changePassword: [[oldPassword: string, newPassword: string], PasswordChanged];
  updateMyBank: [[bank: BankUpdate], Member];
  confirmMyPayment: [[billId: number], Ok];
  getMyCreatedBills: [[], MyCreatedBill[]];

  getPendingPaymentsForOwner: [[], PendingPayment[]];
  getPendingCounts: [[], PendingCounts];
  reviewPayment: [[billId: number, memberId: string, approve: boolean], Ok];
  getUnsettledShares: [[], UnsettledShare[]];
  settlePayment: [[billId: number, memberId: string, settled: boolean], Ok];

  setMemberRole: [[memberId: string, role: Role], Ok];
  addMember: [[info: NewMemberInput], Member];
  setMemberActive: [[memberId: string, active: boolean], Ok];
  updateMemberInfo: [[memberId: string, fullName: string, email: string], Ok];
  adminInviteReset: [[memberId: string], Ok];

  getPendingBills: [[], PendingBill[]];
  approveBill: [[billId: number], Ok];
  rejectBill: [[billId: number, reason: string], Ok];
  getAllPendingPayments: [[], PendingPayment[]];

  createBill: [[data: CreateBillInput], CreateBillResult];
  getBillDetail: [[billId: number], BillDetail];
  updateBill: [[billId: number, data: UpdateBillInput], Ok];
  cancelBill: [[billId: number, reason: string], Ok];

  getDashboardData: [[], DashboardData];
  updateSettings: [[settings: Record<string, unknown>], Ok];
  getLogs: [[filter: LogFilter], LogsResult];
  toggleReminderTrigger: [[enable: boolean], Ok];
  toggleApprovalReport: [[enable: boolean], Ok];
  getUnpaidDebtSummary: [[], UnpaidDebtSummaryRow[]];

  getMailSettings: [[], MailSettings];
  updateMailSettings: [[settings: MailSettingsInput], Ok];
  sendTestEmail: [[], MailTestResult];
  triggerBillAction: [[billId: number, action: BillAction], BillActionResult];
}

export type ArgsOf<A extends ActionName> = ApiSignatures[A][0];
export type ResultOf<A extends ActionName> = ApiSignatures[A][1];

/** Wire envelope returned by doPost. */
export type ApiResponse<T> = { success: true; data: T } | { success: false; error: string };

/** Referenced by types.ts consumers that only import actions.ts. */
export type { Bank, Settings, LogsResult };

/**
 * Compile-time completeness guard. Adding an action to ACTIONS without a matching
 * ApiSignatures entry fails the build here, naming the missing action in the error —
 * which is the whole point of keeping both in one file.
 */
type AssertSignaturesComplete =
  Exclude<ActionName, keyof ApiSignatures> extends never
    ? Exclude<keyof ApiSignatures, ActionName> extends never
      ? true
      : ['signature for an action that does not exist:', Exclude<keyof ApiSignatures, ActionName>]
    : ['missing ApiSignatures entry for:', Exclude<ActionName, keyof ApiSignatures>];

const _signaturesAreComplete: AssertSignaturesComplete = true;
void _signaturesAreComplete;
