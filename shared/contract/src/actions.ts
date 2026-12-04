import type { HomeProject, HomeActivityPage } from './home.js';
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
 * argument.
 */

import type { TempGrant, TempGrantKind, TempGrantList } from './temp-grants.js';
import type { ClubBill, MemberDeletion, AppData, Bank, BankAdminRow, BankInput, BankUpdate, BillAction, BillActionResult, BillDetail, BillMailRound, CreateBillInput, CreateBillResult, DashboardData, LogFilter, LogsResult, MailSettings, MailSettingsInput, MailTestResult, ImportMembersResult, Member, MemberDebts, OutstandingPayments, PaymentHistoryPage, PaymentHistoryQuery, MyCreatedBill, NewMemberInput, Ok, PasswordResetRound, AdminPost, MyApprovals, MyApprovalsQuery, PasswordChanged, PendingCounts, PostCategory, BillDraftData, Me, PostDraftData, PostInput, PostListResult, PublicPostDetail, ServerBillDraft, ServerPostDraft, Session, Settings, UnpaidDebtSummaryRow, UnsettledShare, UpdateBillInput, AttachmentFile, BillAttachment, BillTag, UploadAttachmentInput } from './types.js';
import type { Permission, RoleInput, RoleSummary } from './permissions.js';
import type { MyAction } from './my-actions.js';
import type { Announcement, AnnouncementInput, AnnouncementReceipts, EmailRound, MailGroup, NotificationFilter, NotificationPage } from './notifications.js';
import type { CheckInResult, ClubEvent, EventDetail, EventInput, MyAttendanceRow, MyCalendar, MyUpcoming, PresentState } from './events.js';
import type { MediaItem, UploadImageInput } from './media.js';
import type { AvatarInput } from './avatar.js';
import type { Project, ProjectInput, TaskBoard, TaskDeleted, TaskDetailPoll, TaskHistoryPage, TaskInput, TaskMove, TaskSaved } from './tasks.js';
import type { Team, TeamInput, TeamMoveResult } from './teams.js';
import type { ExportKey, ExportStatus, NewExportKey, Period, PeriodInput } from './analytics.js';
import type { ActivityOverview, ActivityPeriod, ClubActivityRow, MemberActivity } from './activity.js';
import type { Doc, DocInput, DocSummary } from './docs.js';
import type { ScheduleRun } from './schedules.js';
import type { CampaignRound, MailThread, MailThreadList, CampaignDetail, CampaignInput, CampaignRecipientsPage, CampaignSummary, GoogleSettings, GoogleStatus, MailForm, MailFormFailure, MailFormInput, MailPreview, RecipientsQuery, RecipientsResult, SheetCheck, MailTemplate, MailTemplateInput, MailHtmlCheck, MailStyle, MailBudget } from './mail.js';
import type { TelegramChat, WebhookChannel, WebhookChannelList, WebhookChannelInput, WebhookDraft, WebhookTestResult } from './webhooks.js';
import type { Generation, GenerationInput, HandoverContext, HandoverPlan, HandoverPreview, HandoverResult, MemberProfile, MemberStatus } from './generations.js';

/**
 * public = no credential. session = any signed-in member. A Permission = a
 * signed-in member holding that permission through one of their roles.
 */
export type AuthLevel = 'public' | 'session' | Permission;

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
  // `captcha`: the Cloudflare Turnstile token from the login screen (see api/src/lib/turnstile.ts).
  login:                { method: 'POST', path: '/auth/login',           args: ['email', 'password', 'captcha'],            auth: 'public' },
  requestPasswordCode:  { method: 'POST', path: '/auth/request-code',    args: ['email', 'captcha'],                        auth: 'public' },
  setPasswordWithCode:  { method: 'POST', path: '/auth/set-password',    args: ['email', 'code', 'newPassword', 'captcha'], auth: 'public' },

  // --- Public site: articles. The ONLY unauthenticated reads in the system. ---
  listPublishedPosts:   { method: 'GET', path: '/public/posts',        args: ['filter'], auth: 'public' },
  getPublishedPost:     { method: 'GET', path: '/public/posts/:slug',  args: ['slug'],   auth: 'public' },
  // The link in a password-reset mail (Plan AG): new password only, 15 minutes, once. Reads KV and members by id.
  resetPasswordWithLink: { method: 'POST', path: '/auth/reset-password', args: ['token', 'newPassword', 'captcha'], auth: 'public' },

  // --- Session: own account ---
  getData:              { method: 'GET',   path: '/app-data',            args: [],                                  auth: 'session' },
  getMyProfile:         { method: 'GET',   path: '/me',                  args: [],                                  auth: 'session' },
  getMyOutstandingPayments: { method: 'GET', path: '/me/payments/outstanding', args: [], auth: 'session' },
  getMyPaymentHistory: { method: 'GET', path: '/me/payments/history', args: ['query'], auth: 'session' },
  getMyDebts:           { method: 'GET',   path: '/me/debts',            args: [],                                  auth: 'session' },
  changePassword:       { method: 'POST',  path: '/me/password',         args: ['oldPassword', 'newPassword'],      auth: 'session' },
  updateMyBank:         { method: 'PATCH', path: '/me/bank',             args: ['bank'],                            auth: 'session' },
  /** The groups of notifications the caller does not want by mail (Plan CL 3, Cài đặt → Thông báo). */
  getMyMailPrefs:       { method: 'GET',   path: '/me/mail-prefs',       args: [],                                  auth: 'session' },
  setMyMailPrefs:       { method: 'PATCH', path: '/me/mail-prefs',       args: ['off'],                             auth: 'session' },
  // Only ever the caller's own picture (decided 29/09/2026): no memberId argument to get wrong.
  setMyAvatar:          { method: 'POST',  path: '/me/avatar',           args: ['data'],                            auth: 'session' },
  removeMyAvatar:       { method: 'DELETE', path: '/me/avatar',          args: [],                                  auth: 'session' },
  confirmMyPayment:     { method: 'POST',  path: '/bills/:billId/confirm-payment', args: ['billId'],                auth: 'session' },
  getMyCreatedBills:    { method: 'GET',   path: '/me/bills',            args: [],                                  auth: 'session' },
  /** Việc của bạn (Plan CN 1): everything waiting on the caller, most pressing first. */
  getMyActions:         { method: 'GET',   path: '/me/actions',          args: [],                                  auth: 'session' },
  resolvePublicLink:    { method: 'GET',   path: '/links/:table/:ref',   args: ['table', 'ref'],                    auth: 'session' },

  // --- Session: approvals the caller is entitled to (bill owner, checked in-handler) ---
  getPendingCounts:     { method: 'GET',   path: '/approvals/counts',    args: [],                                  auth: 'session' },
  // Duyệt (Plan BV): one row per khoản. The record decides what each caller sees (their own to-do, their own done).
  getMyApprovals:       { method: 'GET',   path: '/approvals/mine',      args: ['query'],                           auth: 'session' },
  reviewPayment:        { method: 'POST',  path: '/bills/:billId/payments/:memberId/review', args: ['billId', 'memberId', 'approve', 'reason'], auth: 'session' },
  // Plan AR: an approver records a share for a payer whose account is locked, always with a reason.
  settleOnBehalf:       { method: 'POST',  path: '/bills/:billId/payments/:memberId/on-behalf', args: ['billId', 'memberId', 'reason'], auth: 'bills.approve' },
  // Unsettled shares on bills the caller paid for, and the payer's own way to
  // settle one directly (cash, or a member who never opens the app).
  getUnsettledShares:   { method: 'GET',   path: '/me/bills/unsettled', args: [],                                auth: 'session' },
  settlePayment:        { method: 'POST',  path: '/bills/:billId/payments/:memberId/settle', args: ['billId', 'memberId', 'settled'], auth: 'session' },
  // The payer takes back a confirmation they gave; the reason is required and goes in the khoản's history.
  revokePayment:        { method: 'POST',  path: '/bills/:billId/payments/:memberId/revoke', args: ['billId', 'memberId', 'reason'], auth: 'session' },

  // --- Members ---
  // Assigning roles is further limited in-handler: you can only grant or
  // remove a role whose permissions you hold yourself.
  setMemberRoles:       { method: 'PATCH',  path: '/members/:memberId/roles',  args: ['memberId', 'roleIds'],       auth: 'members.manage' },
  addMember:            { method: 'POST',   path: '/members',                  args: ['info'],                      auth: 'members.manage' },
  setMemberActive:      { method: 'PATCH',  path: '/members/:memberId/active', args: ['memberId', 'active'],        auth: 'members.manage' },
  updateMemberInfo:     { method: 'PATCH',  path: '/members/:memberId',        args: ['memberId', 'fullName', 'email', 'genIds'], auth: 'members.manage' },
  checkMemberDeletion:  { method: 'GET',    path: '/members/:memberId/deletion', args: ['memberId'],               auth: 'members.delete' },
  deleteMember:         { method: 'DELETE', path: '/members/:memberId',        args: ['memberId', 'confirmEmail'],    auth: 'members.delete' },
  // A link that sets a new password, 15 minutes, at most 15 people a call (the Worker's subrequest limit).
  sendPasswordResetLinks: { method: 'POST', path: '/members/password-resets', args: ['memberIds'],          auth: 'members.resetPassword' },
  // A list from a CSV file, checked again row by row, added in one batch.
  addMembers:           { method: 'POST',   path: '/members/import',           args: ['rows'],                      auth: 'members.manage' },

  // --- Bill approvals ---
  approveBill:          { method: 'POST', path: '/bills/:billId/approve', args: ['billId'],                         auth: 'bills.approve' },
  rejectBill:           { method: 'POST', path: '/bills/:billId/reject',  args: ['billId', 'reason'],               auth: 'bills.approve' },

  // --- Bills ---
  /** Thu/Chi → Toàn CLB (Plan DK 1): every khoản of the club, read only. A path of its own: /bills/club would be swallowed by /bills/:billId. */
  getClubBills:         { method: 'GET',   path: '/club/bills',          args: [],                                  auth: 'bills.viewAll' },
  createBill:           { method: 'POST',  path: '/bills',                args: ['data'],                           auth: 'session' },
  getBillDetail:        { method: 'GET',   path: '/bills/:billId',        args: ['billId'],                         auth: 'session' },
  updateBill:           { method: 'PATCH', path: '/bills/:billId',        args: ['billId', 'data'],                 auth: 'session' },
  cancelBill:           { method: 'POST',  path: '/bills/:billId/cancel', args: ['billId', 'reason'],               auth: 'session' },
  deleteBill:           { method: 'DELETE', path: '/bills/:billId',       args: ['billId', 'confirm', 'reason'],    auth: 'bills.delete' },

  // --- Generations and the membership lifecycle ---
  listGenerations:      { method: 'GET',   path: '/generations',                   args: [],                                  auth: 'session' },
  updateGeneration:     { method: 'PATCH', path: '/generations/:genId',            args: ['genId', 'data'],                   auth: 'generations.manage' },
  getHandoverContext:   { method: 'GET',   path: '/generations/handover/context',  args: [],                                  auth: 'generations.manage' },
  previewHandover:      { method: 'POST',  path: '/generations/handover/preview',  args: ['plan'],                            auth: 'generations.manage' },
  startNewGeneration:   { method: 'POST',  path: '/generations/handover',          args: ['plan'],                            auth: 'generations.manage' },
  // One member leaving (→ alumni) or coming back, outside a gen change.
  setMemberStatus:      { method: 'PATCH', path: '/members/:memberId/status',      args: ['memberId', 'status', 'reason'],    auth: 'members.manage' },
  // Directory profile: any member may look up any other (no bank details).
  getMemberProfile:     { method: 'GET',   path: '/members/:memberId/profile',     args: ['memberId'],                        auth: 'session' },
  // Handover notes: role holders and generation managers, checked in-handler.

  // --- Roles. Listing is open to every member: role names are not secret,
  //     and the members screen needs them to render chips. ---
  listRoles:            { method: 'GET',    path: '/roles',              args: [],                                 auth: 'session' },
  createRole:           { method: 'POST',   path: '/roles',              args: ['data'],                           auth: 'roles.manage' },
  updateRole:           { method: 'PATCH',  path: '/roles/:roleId',      args: ['roleId', 'data'],                 auth: 'roles.manage' },
  deleteRole:           { method: 'DELETE', path: '/roles/:roleId',      args: ['roleId'],                         auth: 'roles.manage' },
  // Plan DG C: one-time grants; who may give which is decided by the record (permission, Ban).
  listTempGrants:       { method: 'GET',    path: '/grants',             args: [],                                 auth: 'session' },
  grantTemp:            { method: 'POST',   path: '/grants',             args: ['memberId', 'kind'],               auth: 'session' },
  revokeTemp:           { method: 'DELETE', path: '/grants/:grantId',    args: ['grantId'],                        auth: 'session' },

  // --- Notifications: the caller's own inbox. Every query is scoped to the
  //     caller in SQL; there is no way to name another member's inbox. ---
  listMyNotifications:  { method: 'GET',    path: '/me/notifications',                  args: ['filter'],          auth: 'session' },
  markNotificationsRead:{ method: 'POST',   path: '/me/notifications/read',             args: ['ids'],             auth: 'session' },

  // --- Announcements: hand-written notifications ---
  listAnnouncements:    { method: 'GET',    path: '/announcements',                     args: [],                  auth: 'notifications.send' },
  sendAnnouncement:     { method: 'POST',   path: '/announcements',                     args: ['data'],            auth: 'notifications.send' },
  deleteAnnouncement:   { method: 'DELETE', path: '/announcements/:announcementId',     args: ['announcementId'],  auth: 'notifications.send' },
  getAnnouncementReceipts: { method: 'GET', path: '/announcements/:announcementId/receipts', args: ['announcementId'], auth: 'notifications.send' },
  /** Emails the next few recipients still pending; the screen calls it until none are left. */
  emailAnnouncement:    { method: 'POST',   path: '/announcements/:announcementId/email',  args: ['announcementId'],  auth: 'notifications.send' },

  // --- Events & QR check-in (Plan J) ---
  listEvents:           { method: 'GET',    path: '/events',                            args: [],                           auth: 'events.manage' },
  createEvent:          { method: 'POST',   path: '/events',                            args: ['data'],                     auth: 'events.manage' },
  updateEvent:          { method: 'PATCH',  path: '/events/:eventId',                   args: ['eventId', 'data'],          auth: 'events.manage' },
  deleteEvent:          { method: 'DELETE', path: '/events/:eventId',                   args: ['eventId'],                  auth: 'events.manage' },
  getEvent:             { method: 'GET',    path: '/events/:eventId',                   args: ['eventId'],                  auth: 'events.manage' },
  /** live=true opens or keeps the presentation (every few seconds); false closes it. */
  presentEvent:         { method: 'POST',   path: '/events/:eventId/present',           args: ['eventId', 'live'],          auth: 'events.manage' },
  checkIn:              { method: 'POST',   path: '/events/:eventId/checkin',           args: ['eventId', 'code'],          auth: 'session' },
  /** Check someone in by hand (present=true) or undo a check-in (false). */
  setAttendance:        { method: 'POST',   path: '/events/:eventId/attendance/:memberId', args: ['eventId', 'memberId', 'present'], auth: 'events.manage' },
  getMyAttendance:      { method: 'GET',    path: '/me/attendance',                     args: [],                           auth: 'session' },
  getMyUpcoming:        { method: 'GET',    path: '/me/upcoming',                       args: [],                           auth: 'session' },
  getMyProjects:       { method: 'GET',    path: '/me/home/projects', args: [], auth: 'session' },
  getHomeActivity:     { method: 'GET',    path: '/me/home/activity', args: ['cursor'], auth: 'session' },
  getMyCalendar:        { method: 'GET',    path: '/me/calendar',                       args: ['month'],                    auth: 'session' },

  // --- Ban (teams, Plan AL): grouping members, never a permission. Read through getData. ---
  createTeam:           { method: 'POST',   path: '/teams',                             args: ['data'],                     auth: 'teams.manage' },
  updateTeam:           { method: 'PATCH',  path: '/teams/:teamId',                     args: ['teamId', 'data'],           auth: 'teams.manage' },
  archiveTeam:          { method: 'POST',   path: '/teams/:teamId/archive',             args: ['teamId', 'archived'],       auth: 'teams.manage' },
  deleteTeam:           { method: 'DELETE', path: '/teams/:teamId',                     args: ['teamId'],                   auth: 'teams.manage' },
  /** Moves members into one team, or out of any (teamId null). */
  setMembersTeam:       { method: 'POST',   path: '/teams/members',                     args: ['memberIds', 'teamId'],      auth: 'teams.manage' },
  // --- Data for the club's analysis (Plan U, parts 2 and 3): periods, export keys, the nightly CSV build. The CSVs
  //     themselves are read at /api/export/<table>.csv?key=… (hand-registered, a key not a session). ---
  listPeriods:          { method: 'GET',    path: '/analytics/periods',                 args: [],                           auth: 'analytics.manage' },
  createPeriod:         { method: 'POST',   path: '/analytics/periods',                 args: ['data'],                     auth: 'analytics.manage' },
  updatePeriod:         { method: 'PATCH',  path: '/analytics/periods/:periodId',       args: ['periodId', 'data'],         auth: 'analytics.manage' },
  deletePeriod:         { method: 'DELETE', path: '/analytics/periods/:periodId',       args: ['periodId'],                 auth: 'analytics.manage' },
  listExportKeys:       { method: 'GET',    path: '/analytics/keys',                    args: [],                           auth: 'analytics.manage' },
  createExportKey:      { method: 'POST',   path: '/analytics/keys',                    args: ['name'],                     auth: 'analytics.manage' },
  revokeExportKey:      { method: 'DELETE', path: '/analytics/keys/:keyId',             args: ['keyId'],                    auth: 'analytics.manage' },
  getExportStatus:      { method: 'GET',    path: '/analytics/export',                  args: [],                           auth: 'analytics.manage' },
  buildExportNow:       { method: 'POST',   path: '/analytics/export',                  args: [],                           auth: 'analytics.manage' },

  // --- Projects and tasks: the Kanban board (Plans L, M). Current members read every
  //     project; what they may change depends on their role in it, checked per project. ---
  createProject:        { method: 'POST',   path: '/projects',                          args: ['data'],                     auth: 'projects.create' },
  updateProject:        { method: 'PATCH',  path: '/projects/:projectId',               args: ['projectId', 'data'],        auth: 'session' },
  deleteProject:        { method: 'DELETE', path: '/projects/:projectId',               args: ['projectId'],                auth: 'session' },
  archiveProject:       { method: 'POST',   path: '/projects/:projectId/archive',       args: ['projectId', 'archived'],    auth: 'session' },
  /** `since`: the revision the caller already has; the cards come back only if the board changed. */
  listTasks:            { method: 'GET',    path: '/tasks',                             args: ['since'],                    auth: 'session' },
  getTask:              { method: 'GET',    path: '/tasks/:taskId',                     args: ['taskId', 'since'],          auth: 'session' },
  listProjectHistory:   { method: 'GET',    path: '/projects/:projectId/history',      args: ['projectId', 'before'],      auth: 'session' },
  createTask:           { method: 'POST',   path: '/projects/:projectId/tasks',         args: ['projectId', 'data'],        auth: 'session' },
  updateTask:           { method: 'PATCH',  path: '/tasks/:taskId',                     args: ['taskId', 'data'],           auth: 'session' },
  deleteTask:           { method: 'DELETE', path: '/tasks/:taskId',                     args: ['taskId'],                   auth: 'session' },
  claimTask:            { method: 'POST',   path: '/tasks/:taskId/claim',               args: ['taskId'],                   auth: 'session' },
  editTaskComment:      { method: 'PATCH',  path: '/tasks/:taskId/comments/:activityId', args: ['taskId', 'activityId', 'body'], auth: 'session' },
  deleteTaskComment:    { method: 'DELETE', path: '/tasks/:taskId/comments/:activityId', args: ['taskId', 'activityId'],   auth: 'session' },
  moveTask:             { method: 'POST',   path: '/tasks/:taskId/status',              args: ['taskId', 'move'],           auth: 'session' },
  commentTask:          { method: 'POST',   path: '/tasks/:taskId/comments',            args: ['taskId', 'body'],           auth: 'session' },

  // --- Operations: reports, settings, logs ---
  getDashboardData:     { method: 'GET',   path: '/dashboard',            args: [],                                 auth: 'reports.view' },
  // --- Reimbursements and receipts (Plan R). Receipts are private: read through
  //     getBillAttachment (JSON, signed-in, per-bill check), never a public URL. ---
  /** Events and projects a new bill can be linked to. */
  listBillTags:         { method: 'GET',    path: '/bill-tags',                                   args: [],                              auth: 'session' },
  uploadBillAttachment: { method: 'POST',   path: '/bills/:billId/attachments',                   args: ['billId', 'data'],              auth: 'session' },
  getBillAttachment:    { method: 'GET',    path: '/bills/:billId/attachments/:attachmentId',     args: ['billId', 'attachmentId'],      auth: 'session' },
  deleteBillAttachment: { method: 'DELETE', path: '/bills/:billId/attachments/:attachmentId',     args: ['billId', 'attachmentId'],      auth: 'session' },
  markReimbursed:       { method: 'POST',   path: '/bills/:billId/reimbursed',                    args: ['billId'],                      auth: 'fund.pay' },
  // Plan AR: a payment back taken back within 24 hours, with a reason.
  undoReimbursed:       { method: 'POST',   path: '/bills/:billId/unreimbursed',                  args: ['billId', 'reason'],            auth: 'fund.pay' },
  // --- Activity statistics (Plan R part 2). Checked in the handler: yourself, or
  //     members.manage / reports.view for anyone and for the club table. ---
  getMemberActivity:    { method: 'GET',    path: '/members/:memberId/activity',                  args: ['memberId', 'period'],          auth: 'session' },
  getClubActivity:      { method: 'GET',    path: '/reports/activity',                            args: ['period'],                      auth: 'session' },
  /** The caller's own Ban only (Plan AL): the permission is the role's, the team only narrows what is read. */
  /** A ticket onto the member's own live channel (Plan AM): notifications, and board changes for current members. */
  getLiveTicket:        { method: 'GET',    path: '/live/ticket',                                 args: [],                              auth: 'session' },
  getTeamActivity:      { method: 'GET',    path: '/reports/activity/team',                       args: ['period'],                      auth: 'reports.team' },
  getActivityOverview:  { method: 'GET',    path: '/reports/activity/overview/:period',           args: ['period', 'team'],              auth: 'session' },
  // --- Documents (Plan S): members only, never public. Who reads and who edits one
  //     document is checked in the handler (docAccess); a document the caller may not
  //     read is a 404, as if it did not exist. ---
  /** `q`: search in title, summary and body, diacritics ignored; '' for all. */
  listDocs:             { method: 'GET',    path: '/docs',                                        args: ['q'],                           auth: 'session' },
  getDoc:               { method: 'GET',    path: '/docs/:slug',                                  args: ['slug'],                        auth: 'session' },
  createDoc:            { method: 'POST',   path: '/docs',                                        args: ['data'],                        auth: 'docs.manage' },
  updateDoc:            { method: 'PATCH',  path: '/docs/:docId',                                 args: ['docId', 'data'],               auth: 'session' },
  deleteDoc:            { method: 'DELETE', path: '/docs/:docId',                                 args: ['docId'],                       auth: 'docs.manage' },
  updateSettings:       { method: 'PATCH', path: '/settings',             args: ['settings'],                       auth: 'settings.manage' },
  getLogs:              { method: 'GET',   path: '/logs',                 args: ['filter'],                         auth: 'logs.view' },
  toggleReminderTrigger:{ method: 'POST',  path: '/settings/auto-reminder', args: ['enable'],                       auth: 'settings.manage' },
  getScheduleRuns:      { method: 'GET',   path: '/settings/schedule-runs', args: [],                               auth: 'settings.manage' },
  getUnpaidDebtSummary: { method: 'GET',   path: '/reports/unpaid-debts', args: [],                                 auth: 'reports.view' },

  // --- Articles (CMS) ---
  listAllPosts:         { method: 'GET',    path: '/posts',            args: [],                                 auth: 'session' },
  getPostForEdit:       { method: 'GET',    path: '/posts/:postId',    args: ['postId'],                         auth: 'session' },
  createPost:           { method: 'POST',   path: '/posts',            args: ['data'],                           auth: 'session' },
  updatePost:           { method: 'PATCH',  path: '/posts/:postId',    args: ['postId', 'data'],                 auth: 'session' },
  setPostStatus:        { method: 'POST',   path: '/posts/:postId/status', args: ['postId', 'published'],        auth: 'session' },
  deletePost:           { method: 'DELETE', path: '/posts/:postId',    args: ['postId'],                         auth: 'posts.manage' },
  // Plan AB: mail to a list (mail.campaigns).
  listCampaigns:        { method: 'GET',    path: '/mail/campaigns',   args: [],                                 auth: 'session' },
  createCampaign:       { method: 'POST',   path: '/mail/campaigns',   args: ['data'],                           auth: 'session' },
  getCampaign:          { method: 'GET',    path: '/mail/campaigns/:campaignId', args: ['campaignId'],           auth: 'session' },
  getMailBudget:        { method: 'GET',    path: '/mail/budget',      args: [],                                 auth: 'mail.campaigns' },
  listMailThreads:      { method: 'GET',    path: '/mail/threads',     args: ['archived'],                                 auth: 'mail.campaigns' },
  getMailThread:        { method: 'GET',    path: '/mail/threads/:threadId', args: ['threadId'],                 auth: 'mail.campaigns' },
  readMailThread:       { method: 'POST',   path: '/mail/threads/:threadId/read', args: ['threadId'],            auth: 'mail.campaigns' },
  archiveMailThread:    { method: 'PATCH',  path: '/mail/threads/:threadId/archive', args: ['threadId', 'archived'], auth: 'mail.campaigns' },
  replyMailThread:      { method: 'POST',   path: '/mail/threads/:threadId/reply', args: ['threadId', 'text', 'account'],   auth: 'mail.campaigns' },
  getMailThreadFile:    { method: 'GET',    path: '/mail/threads/:threadId/files/:messageId/:index', args: ['threadId', 'messageId', 'index'], auth: 'mail.campaigns' },
  saveCampaign:         { method: 'PATCH',  path: '/mail/campaigns/:campaignId', args: ['campaignId', 'data'],   auth: 'session' },
  deleteCampaign:       { method: 'DELETE', path: '/mail/campaigns/:campaignId', args: ['campaignId'],           auth: 'session' },
  setCampaignRecipients:{ method: 'POST',   path: '/mail/campaigns/:campaignId/recipients', args: ['campaignId', 'text', 'emailColumn'], auth: 'session' },
  previewCampaign:      { method: 'GET',    path: '/mail/campaigns/:campaignId/preview', args: ['campaignId', 'recipientId'], auth: 'session' },
  sendCampaignTest:     { method: 'POST',   path: '/mail/campaigns/:campaignId/test', args: ['campaignId', 'recipientId'], auth: 'session' },
  // Plan AD: the recipient table, pausing a send, and a copy for a repeat mailing.
  listCampaignRecipients: { method: 'GET',  path: '/mail/campaigns/:campaignId/recipients', args: ['campaignId', 'query'], auth: 'session' },
  pauseCampaign:        { method: 'POST',   path: '/mail/campaigns/:campaignId/pause', args: ['campaignId'],     auth: 'mail.campaigns' },
  duplicateCampaign:    { method: 'POST',   path: '/mail/campaigns/:campaignId/duplicate', args: ['campaignId'], auth: 'session' },
  sendCampaign:         { method: 'POST',   path: '/mail/campaigns/:campaignId/send', args: ['campaignId'],      auth: 'session' },
  sendCampaignRound:    { method: 'POST',   path: '/mail/campaigns/:campaignId/round', args: ['campaignId'],     auth: 'session' },
  retryCampaign:        { method: 'POST',   path: '/mail/campaigns/:campaignId/retry', args: ['campaignId', 'recipientIds'], auth: 'mail.campaigns' },
  moveCampaignRest:     { method: 'POST',   path: '/mail/campaigns/:campaignId/rest', args: ['campaignId'],      auth: 'mail.campaigns' },
  scheduleCampaign:     { method: 'POST',   path: '/mail/campaigns/:campaignId/schedule', args: ['campaignId', 'at'], auth: 'mail.campaigns' },
  unscheduleCampaign:   { method: 'POST',   path: '/mail/campaigns/:campaignId/unschedule', args: ['campaignId'], auth: 'mail.campaigns' },
  /** Plan CL 5: ask for approval, take the request back, and an approver's decision (refusal with why). */
  requestCampaignApproval: { method: 'POST', path: '/mail/campaigns/:campaignId/approval', args: ['campaignId'], auth: 'session' },
  withdrawCampaignApproval: { method: 'DELETE', path: '/mail/campaigns/:campaignId/approval', args: ['campaignId'], auth: 'session' },
  decideCampaign:       { method: 'POST',   path: '/mail/campaigns/:campaignId/decision', args: ['campaignId', 'approve', 'note'], auth: 'mail.campaigns' },
  setCampaignHidden:    { method: 'PATCH',  path: '/mail/campaigns/:campaignId/hidden', args: ['campaignId', 'hidden'], auth: 'mail.campaigns' },
  // Plan AB part 2: Google Sheets and forms that mail by themselves.
  getGoogleStatus:      { method: 'GET',    path: '/mail/google',      args: [],                                 auth: 'session' },
  checkSheet:           { method: 'POST',   path: '/mail/sheet-check', args: ['url'],                            auth: 'session' },
  setCampaignRecipientsFromSheet: { method: 'POST', path: '/mail/campaigns/:campaignId/recipients-sheet', args: ['campaignId', 'url', 'emailColumn'], auth: 'session' },
  // Plan AM: the club's own starting points, kept on the web.
  checkMailHtml:        { method: 'POST',   path: '/mail/html-check',  args: ['html'],                           auth: 'session' },
  convertMailToHtml:    { method: 'POST',   path: '/mail/html-convert', args: ['data'],                          auth: 'session' },
  listMailTemplates:    { method: 'GET',    path: '/mail/templates',   args: [],                                 auth: 'session' },
  createMailTemplate:   { method: 'POST',   path: '/mail/templates',   args: ['data'],                           auth: 'mail.campaigns' },
  updateMailTemplate:   { method: 'PATCH',  path: '/mail/templates/:templateId', args: ['templateId', 'data'],   auth: 'mail.campaigns' },
  deleteMailTemplate:   { method: 'DELETE', path: '/mail/templates/:templateId', args: ['templateId'],           auth: 'mail.campaigns' },
  listMailForms:        { method: 'GET',    path: '/mail/forms',       args: [],                                 auth: 'mail.campaigns' },
  createMailForm:       { method: 'POST',   path: '/mail/forms',       args: ['data'],                           auth: 'mail.campaigns' },
  updateMailForm:       { method: 'PATCH',  path: '/mail/forms/:formId', args: ['formId', 'data'],             auth: 'mail.campaigns' },
  deleteMailForm:       { method: 'DELETE', path: '/mail/forms/:formId', args: ['formId'],                     auth: 'mail.campaigns' },
  checkMailFormNow:     { method: 'POST',   path: '/mail/forms/:formId/check', args: ['formId'],               auth: 'mail.campaigns' },
  listMailFormFailures: { method: 'GET',    path: '/mail/forms/:formId/failures', args: ['formId'],            auth: 'mail.campaigns' },
  retryMailForm:        { method: 'POST',   path: '/mail/forms/:formId/retry', args: ['formId'],               auth: 'mail.campaigns' },
  // Plan Z: publish on the hour, and the working copy kept on the server ('new' or a post id).
  schedulePost:         { method: 'PATCH',  path: '/posts/:postId/schedule', args: ['postId', 'at'],             auth: 'session' },
  getPostDraft:         { method: 'GET',    path: '/post-drafts/:postKey', args: ['postKey'],                    auth: 'session' },
  savePostDraft:        { method: 'POST',   path: '/post-drafts/:postKey', args: ['postKey', 'data'],            auth: 'session' },
  deletePostDraft:      { method: 'DELETE', path: '/post-drafts/:postKey', args: ['postKey'],                    auth: 'session' },
  getBillDraft:         { method: 'GET',    path: '/bill-draft',           args: [],                                  auth: 'session' },
  saveBillDraft:        { method: 'POST',   path: '/bill-draft',           args: ['data'],                           auth: 'session' },
  deleteBillDraft:      { method: 'DELETE', path: '/bill-draft',           args: [],                                  auth: 'session' },

  // --- Media: uploading and managing images. Serving them is NOT an action —
  //     it returns bytes, not JSON — see GET /api/public/media/* in index.ts. ---
  uploadImage:          { method: 'POST',   path: '/media',            args: ['data'],                           auth: 'session' },
  listMedia:            { method: 'GET',    path: '/media',            args: [],                                 auth: 'session' },
  deleteMedia:          { method: 'DELETE', path: '/media/:mediaId',   args: ['mediaId'],                        auth: 'posts.manage' },

  // --- Banks offered in the member bank form and used for transfer QR codes ---
  listBanksAdmin:       { method: 'GET',    path: '/banks',            args: [],                                 auth: 'settings.manage' },
  createBank:           { method: 'POST',   path: '/banks',            args: ['data'],                           auth: 'settings.manage' },
  updateBank:           { method: 'PATCH',  path: '/banks/:code',      args: ['code', 'data'],                   auth: 'settings.manage' },
  deleteBank:           { method: 'DELETE', path: '/banks/:code',      args: ['code'],                           auth: 'settings.manage' },

  // --- Email configuration ---
  getMailSettings:      { method: 'GET',   path: '/settings/mail',        args: ['account'],                        auth: 'settings.manage' },
  removeMailAccount:    { method: 'DELETE', path: '/settings/mail/accounts/:account', args: ['account'],              auth: 'settings.manage' },
  /** Every sending account in the club's order, and the next free number to add one (Plan CL 1). */
  listMailAccounts:     { method: 'GET',   path: '/settings/mail/accounts', args: [],                                 auth: 'settings.manage' },
  setMailAccountOrder:  { method: 'PATCH', path: '/settings/mail/accounts/order', args: ['order'],                    auth: 'settings.manage' },
  // Plan AF: the Google service account, set from the web.
  getGoogleSettings:    { method: 'GET',    path: '/settings/google',     args: [],                                 auth: 'settings.manage' },
  saveGoogleKey:        { method: 'POST',   path: '/settings/google',     args: ['key'],                            auth: 'settings.manage' },
  removeGoogleKey:      { method: 'DELETE', path: '/settings/google',     args: [],                                 auth: 'settings.manage' },
  testGoogleSheet:      { method: 'POST',   path: '/settings/google/test', args: ['url'],                           auth: 'settings.manage' },
  // Plan DV: the club's outside channels (ntfy, Discord, Telegram, a generic webhook).
  listWebhookChannels:  { method: 'GET',    path: '/settings/webhooks',   args: [],                                 auth: 'settings.manage' },
  saveWebhookChannel:   { method: 'POST',   path: '/settings/webhooks',   args: ['data'],                           auth: 'settings.manage' },
  deleteWebhookChannel: { method: 'DELETE', path: '/settings/webhooks/:channelId', args: ['channelId'],             auth: 'settings.manage' },
  testWebhookChannel:   { method: 'POST',   path: '/settings/webhooks/test', args: ['data'],                        auth: 'settings.manage' },
  findTelegramChats:    { method: 'POST',   path: '/settings/webhooks/telegram-chats', args: ['data'],               auth: 'settings.manage' },
  updateMailSettings:   { method: 'PATCH', path: '/settings/mail',        args: ['settings'],                       auth: 'settings.manage' },
  sendTestEmail:        { method: 'POST',  path: '/settings/mail/test',   args: ['account'],                        auth: 'settings.manage' },
  // Approvers, or the bill's payer reminding once a day (Plan Y): the record decides, in the handler.
  triggerBillAction:    { method: 'POST',  path: '/bills/:billId/action', args: ['billId', 'action'],               auth: 'session' },
  // Plan BM: sends a round of the bill's queued mail and answers how it stands (creator, payer, approvers).
  sendBillMail:         { method: 'POST',  path: '/bills/:billId/mail',   args: ['billId'],                         auth: 'session' },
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
  /** Returns the section as saved (validated and normalised). */

  listAllPosts: [[], AdminPost[]];
  getPostForEdit: [[postId: string | number], AdminPost];
  createPost: [[data: PostInput], { id: number; publicId: string; slug: string }];
  updatePost: [[postId: number, data: PostInput], { id: number; publicId: string; slug: string }];
  setPostStatus: [[postId: number, published: boolean], Ok];
  deletePost: [[postId: number], Ok];
  schedulePost: [[postId: number, at: string | null], Ok];
  listCampaigns: [[], CampaignSummary[]];
  createCampaign: [[data: CampaignInput], { id: number; publicId: string }];
  getCampaign: [[campaignId: string | number], CampaignDetail];
  getMailBudget: [[], MailBudget];
  listMailThreads: [[archived?: boolean], MailThreadList];
  getMailThread: [[threadId: number], MailThread];
  readMailThread: [[threadId: number], Ok];
  archiveMailThread: [[threadId: number, archived: boolean], Ok];
  replyMailThread: [[threadId: number, text: string, account?: number | null], MailThread];
  getMailThreadFile: [[threadId: number, messageId: number, index: number], AttachmentFile];
  saveCampaign: [[campaignId: number, data: CampaignInput], Ok];
  deleteCampaign: [[campaignId: number], Ok];
  setCampaignRecipients: [[campaignId: number, text: string, emailColumn?: string], RecipientsResult];
  previewCampaign: [[campaignId: number, recipientId?: number | null], MailPreview];
  sendCampaignTest: [[campaignId: number, recipientId?: number | null], { to: string }];
  listCampaignRecipients: [[campaignId: number, query?: RecipientsQuery], CampaignRecipientsPage];
  pauseCampaign: [[campaignId: number], CampaignSummary];
  duplicateCampaign: [[campaignId: number], { id: number; publicId: string }];
  sendCampaign: [[campaignId: number], CampaignSummary];
  sendCampaignRound: [[campaignId: number], CampaignRound];
  retryCampaign: [[campaignId: number, recipientIds?: number[]], CampaignSummary];
  moveCampaignRest: [[campaignId: number], { id: number; publicId: string; moved: number }];
  scheduleCampaign: [[campaignId: number, at: string], CampaignSummary];
  unscheduleCampaign: [[campaignId: number], CampaignSummary];
  requestCampaignApproval: [[campaignId: number], CampaignSummary];
  withdrawCampaignApproval: [[campaignId: number], CampaignSummary];
  setCampaignHidden: [[campaignId: number, hidden: boolean], CampaignSummary];
  decideCampaign: [[campaignId: number, approve: boolean, note?: string], CampaignSummary];
  getGoogleStatus: [[], GoogleStatus];
  checkSheet: [[url: string], SheetCheck];
  setCampaignRecipientsFromSheet: [[campaignId: number, url: string, emailColumn?: string], RecipientsResult];
  checkMailHtml: [[html: string], MailHtmlCheck];
  convertMailToHtml: [[data: { body: string; style?: MailStyle }], { html: string }];
  listMailTemplates: [[], MailTemplate[]];
  createMailTemplate: [[data: MailTemplateInput], MailTemplate];
  updateMailTemplate: [[templateId: number, data: MailTemplateInput], MailTemplate];
  deleteMailTemplate: [[templateId: number], Ok];
  listMailForms: [[], MailForm[]];
  createMailForm: [[data: MailFormInput], { id: number }];
  updateMailForm: [[formId: number, data: MailFormInput], Ok];
  deleteMailForm: [[formId: number], Ok];
  checkMailFormNow: [[formId: number], MailForm];
  listMailFormFailures: [[formId: number], MailFormFailure[]];
  retryMailForm: [[formId: number], { retried: number }];
  getPostDraft: [[postKey: string], ServerPostDraft | null];
  savePostDraft: [[postKey: string, data: PostDraftData], { savedAt: string }];
  deletePostDraft: [[postKey: string], Ok];
  getBillDraft: [[], ServerBillDraft | null];
  saveBillDraft: [[data: BillDraftData], { savedAt: string }];
  deleteBillDraft: [[], Ok];

  login: [[email: string, password: string, captcha?: string], Session];
  requestPasswordCode: [[email: string, captcha?: string], Ok];
  setPasswordWithCode: [[email: string, code: string, newPassword: string, captcha?: string], Session];
  resetPasswordWithLink: [[token: string, newPassword: string, captcha?: string], Session];

  getData: [[], AppData];
  getMyProfile: [[], Me];
  getMyDebts: [[], MemberDebts];
  getMyOutstandingPayments: [[], OutstandingPayments];
  getMyPaymentHistory: [[query: PaymentHistoryQuery], PaymentHistoryPage];
  changePassword: [[oldPassword: string, newPassword: string], PasswordChanged];
  updateMyBank: [[bank: BankUpdate], Me];
  getMyMailPrefs: [[], { off: MailGroup[] }];
  setMyMailPrefs: [[off: MailGroup[]], { off: MailGroup[] }];
  setMyAvatar: [[data: AvatarInput], Me];
  removeMyAvatar: [[], Me];
  confirmMyPayment: [[billId: number], Ok];
  getMyCreatedBills: [[], MyCreatedBill[]];
  getClubBills: [[], ClubBill[]];
  getMyActions: [[], MyAction[]];
  resolvePublicLink: [[table: 'projects' | 'tasks' | 'bills', ref: string], { id: number; publicId: string }];

  getPendingCounts: [[], PendingCounts];
  getMyApprovals: [[query: MyApprovalsQuery], MyApprovals];
  /** reason (Plan AR): optional, when saying the money has not arrived. */
  reviewPayment: [[billId: number, memberId: string, approve: boolean, reason?: string], Ok];
  settleOnBehalf: [[billId: number, memberId: string, reason: string], Ok];
  getUnsettledShares: [[], UnsettledShare[]];
  settlePayment: [[billId: number, memberId: string, settled: boolean], Ok];
  revokePayment: [[billId: number, memberId: string, reason: string], Ok];

  setMemberRoles: [[memberId: string, roleIds: number[]], Ok];

  listMyNotifications: [[filter: NotificationFilter], NotificationPage];
  /** 'all' marks the whole inbox read. Returns the unread count after. */
  markNotificationsRead: [[ids: number[] | 'all'], { unread: number }];
  /** Same bytes uploaded twice return the existing item rather than a copy. */
  uploadImage: [[data: UploadImageInput], MediaItem];
  listMedia: [[], MediaItem[]];
  deleteMedia: [[mediaId: number], Ok];

  listAnnouncements: [[], Announcement[]];
  sendAnnouncement: [[data: AnnouncementInput], Announcement];
  deleteAnnouncement: [[announcementId: number], Ok];
  getAnnouncementReceipts: [[announcementId: number], AnnouncementReceipts];
  emailAnnouncement: [[announcementId: number], EmailRound];
  listEvents: [[], ClubEvent[]];
  createEvent: [[data: EventInput], ClubEvent];
  updateEvent: [[eventId: number, data: EventInput], ClubEvent];
  deleteEvent: [[eventId: number], Ok];
  getEvent: [[eventId: string | number], EventDetail];
  presentEvent: [[eventId: number, live: boolean], PresentState];
  checkIn: [[eventId: string | number, code: string], CheckInResult];
  setAttendance: [[eventId: number, memberId: string, present: boolean], Ok];
  getMyAttendance: [[], MyAttendanceRow[]];
  getMyUpcoming: [[], MyUpcoming];
  getMyProjects: [[], HomeProject[]];
  getHomeActivity: [[cursor?: string], HomeActivityPage];
  getMyCalendar: [[month: string], MyCalendar];
  createTeam: [[data: TeamInput], Team];
  updateTeam: [[teamId: number, data: TeamInput], Team];
  archiveTeam: [[teamId: number, archived: boolean], Team];
  deleteTeam: [[teamId: number], Ok];
  setMembersTeam: [[memberIds: string[], teamId: number | null], TeamMoveResult];
  listPeriods: [[], Period[]];
  createPeriod: [[data: PeriodInput], Period];
  updatePeriod: [[periodId: number, data: PeriodInput], Period];
  deletePeriod: [[periodId: number], Ok];
  listExportKeys: [[], ExportKey[]];
  createExportKey: [[name: string], NewExportKey];
  revokeExportKey: [[keyId: number], Ok];
  getExportStatus: [[], ExportStatus];
  buildExportNow: [[], ExportStatus];
  createProject: [[data: ProjectInput], Project];
  updateProject: [[projectId: number, data: ProjectInput], Project];
  deleteProject: [[projectId: number], Ok];
  archiveProject: [[projectId: number, archived: boolean], Project];
  listTasks: [[since: number | null], TaskBoard];
  getTask: [[taskId: number, since?: number | null], TaskDetailPoll];
  listProjectHistory: [[projectId: number, before: number | null], TaskHistoryPage];
  createTask: [[projectId: number, data: TaskInput], TaskSaved];
  updateTask: [[taskId: number, data: TaskInput], TaskSaved];
  deleteTask: [[taskId: number], TaskDeleted];
  claimTask: [[taskId: number], TaskSaved];
  editTaskComment: [[taskId: number, activityId: number, body: string], TaskSaved];
  deleteTaskComment: [[taskId: number, activityId: number], TaskSaved];
  moveTask: [[taskId: number, move: TaskMove], TaskSaved];
  commentTask: [[taskId: number, body: string], TaskSaved];

  listGenerations: [[], Generation[]];
  updateGeneration: [[genId: number, data: GenerationInput], Generation];
  getHandoverContext: [[], HandoverContext];
  previewHandover: [[plan: HandoverPlan], HandoverPreview];
  startNewGeneration: [[plan: HandoverPlan], HandoverResult];
  setMemberStatus: [[memberId: string, status: MemberStatus, reason: string], Ok];
  getMemberProfile: [[memberId: string], MemberProfile];

  listRoles: [[], RoleSummary[]];
  createRole: [[data: RoleInput], RoleSummary];
  updateRole: [[roleId: number, data: RoleInput], RoleSummary];
  deleteRole: [[roleId: number], Ok];
  listTempGrants: [[], TempGrantList];
  grantTemp: [[memberId: string, kind: TempGrantKind], TempGrant];
  revokeTemp: [[grantId: number], TempGrant];
  addMember: [[info: NewMemberInput], Member];
  setMemberActive: [[memberId: string, active: boolean], Ok];
  /** genIds (Plan CD): every gen they were in, corrected by hand; absent leaves them as they are. */
  updateMemberInfo: [[memberId: string, fullName: string, email: string, genIds?: string[]], Ok];
  checkMemberDeletion: [[memberId: string], MemberDeletion];
  deleteMember: [[memberId: string, confirmEmail: string], Ok];
  sendPasswordResetLinks: [[memberIds: string[]], PasswordResetRound];
  addMembers: [[rows: NewMemberInput[]], ImportMembersResult];

  // mailToSend: the notice was queued for everyone owing (Plan BM); the approver's screen sends it.
  approveBill: [[billId: number], Ok & { mailToSend?: boolean }];
  rejectBill: [[billId: number, reason: string], Ok];

  createBill: [[data: CreateBillInput], CreateBillResult];
  getBillDetail: [[billId: number], BillDetail];
  updateBill: [[billId: number, data: UpdateBillInput], Ok];
  cancelBill: [[billId: number, reason: string], Ok];
  deleteBill: [[billId: number, confirm: string, reason: string], Ok];

  getDashboardData: [[], DashboardData];
  listBillTags: [[], BillTag[]];
  uploadBillAttachment: [[billId: number, data: UploadAttachmentInput], BillAttachment];
  getBillAttachment: [[billId: number, attachmentId: number], AttachmentFile];
  deleteBillAttachment: [[billId: number, attachmentId: number], Ok];
  markReimbursed: [[billId: number], Ok];
  undoReimbursed: [[billId: number, reason: string], Ok];
  getMemberActivity: [[memberId: string, period: ActivityPeriod], MemberActivity];
  getClubActivity: [[period: ActivityPeriod], ClubActivityRow[]];
  getTeamActivity: [[period: ActivityPeriod], ClubActivityRow[]];
  /** `team`: 'all', 'none' (no Ban) or a Ban's id; reports.team alone reads its own Ban whatever it asks. */
  getActivityOverview: [[period: ActivityPeriod, team: string], ActivityOverview];
  getLiveTicket: [[], { ticket: string | null }];
  listDocs: [[q: string], DocSummary[]];
  getDoc: [[slug: string], Doc];
  createDoc: [[data: DocInput], Doc];
  updateDoc: [[docId: number, data: DocInput], Doc];
  deleteDoc: [[docId: number], Ok];
  getScheduleRuns: [[], ScheduleRun[]];
  updateSettings: [[settings: Record<string, unknown>], Ok];
  getLogs: [[filter: LogFilter], LogsResult];
  toggleReminderTrigger: [[enable: boolean], Ok];
  getUnpaidDebtSummary: [[], UnpaidDebtSummaryRow[]];

  // --- Email configuration ---
  listBanksAdmin: [[], BankAdminRow[]];
  createBank: [[data: BankInput], BankAdminRow];
  /** The code is the key and cannot change: members' accounts refer to it. */
  updateBank: [[code: string, data: BankInput], BankAdminRow];
  deleteBank: [[code: string], Ok];

  getMailSettings: [[account?: number], MailSettings];
  removeMailAccount: [[account: number], Ok];
  listMailAccounts: [[], { accounts: Array<{ account: number; fromAddress: string; configured: boolean; enabled: boolean }>; next: number | null }];
  setMailAccountOrder: [[order: number[]], Ok];
  getGoogleSettings: [[], GoogleSettings];
  saveGoogleKey: [[key: string], GoogleSettings];
  removeGoogleKey: [[], GoogleSettings];
  testGoogleSheet: [[url: string], SheetCheck];
  listWebhookChannels: [[], WebhookChannelList];
  saveWebhookChannel: [[data: WebhookChannelInput], WebhookChannel];
  deleteWebhookChannel: [[channelId: number], Ok];
  testWebhookChannel: [[data: WebhookDraft], WebhookTestResult];
  findTelegramChats: [[data: WebhookDraft], { chats: TelegramChat[] }];
  updateMailSettings: [[settings: MailSettingsInput], Ok];
  sendTestEmail: [[account?: number], MailTestResult];
  triggerBillAction: [[billId: number, action: BillAction], BillActionResult];
  sendBillMail: [[billId: number], BillMailRound[]];
}

export type ArgsOf<A extends ActionName> = ApiSignatures[A][0];
export type ResultOf<A extends ActionName> = ApiSignatures[A][1];

/** Wire envelope returned by doPost. */
export type ApiResponse<T> = { success: true; data: T } | { success: false; error: string; field?: string };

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
