import { getMyProjects, getHomeActivity } from '../domain/home';
import { bindGrant, grantTemp, listTempGrants, openGrant, revokeTemp, useGrant } from '../domain/temp-grants';
import { buildExportNow, createExportKey, createPeriod, deletePeriod, getExportStatus, listExportKeys, listPeriods, revokeExportKey, updatePeriod } from '../domain/analytics';
import type { ActionName, Me, PaymentHistoryQuery } from '@hbac/contract';
import { checkMemberDeletion, deleteMember } from '../domain/member-delete';
import { getSettings, setConfigValue } from '../db/config';
import { resolvePublicLink, resolveRecordId, type PublicLinkTable } from '../db/public-ids';
import { AppError, forbidden, notFound } from '../lib/errors';
import { getMailSettings, listMailAccounts, removeMailAccount, setMailAccountOrder, updateMailSettings } from '../db/mail-config';
import { archiveMailThread, getMailThread, getMailThreadFile, listMailThreads, readMailThread, replyMailThread } from '../domain/mail-replies';
import { mailProblem, sendTestEmail } from '../mail/send';
import { getLogs, listScheduleRuns, logEvent } from '../db/log';
import { sanitizeSettings } from '../domain/settings';
import type { Env } from '../env';
import { verifyHuman } from '../lib/turnstile';
import { getLiveTicket } from '../domain/live';
import { checkMailHtml, convertMailToHtml, createMailTemplate, deleteMailTemplate, listMailTemplates, updateMailTemplate } from '../domain/mail-templates';
import { archiveTeam, createTeam, deleteTeam, setMembersTeam, updateTeam } from '../domain/teams';
import { changePassword, login, requestPasswordCode, setPasswordWithCode } from '../domain/auth';
import { removeMyAvatar, setMyAvatar } from '../domain/avatars';
import { resetPasswordWithLink, sendPasswordResetLinks } from '../domain/password-reset';
import { getMyApprovals } from '../domain/my-approvals';
import { approveBill, confirmMyPayment, rejectBill, reviewPayment, revokePayment, settleOnBehalf, settlePayment } from '../domain/approvals';
import { deleteBillAttachment, getBillAttachment, listBillTags, markReimbursed, undoReimbursed, uploadBillAttachment } from '../domain/reimburse';
import { getActivityOverview, getClubActivity, getMemberActivity, getTeamActivity } from '../domain/activity';
import { createDoc, deleteDoc, getDoc, listDocs, updateDoc } from '../domain/docs';
import { getMyMailPrefs, setMyMailPrefs } from '../domain/mail-prefs';
import { getMyActions } from '../domain/my-actions';
import { canReadBill, cancelBill, getBillDetail, updateBill } from '../domain/bill-edit';
import { can } from '../domain/rbac';
import { deleteBill } from '../domain/bill-delete';
import { createBill, getClubBills, getMyCreatedBills, triggerBillAction } from '../domain/bills';
import { sendBillMailRound } from '../domain/bill-mail';
import {
  createPost, deletePost, getPostForEdit, getPublishedPost, listAllPosts, listPublishedPosts, schedulePost,
  setPostStatus, updatePost,
} from '../domain/posts';
import { deleteBillDraft, getBillDraft, saveBillDraft } from '../domain/bill-drafts';
import { deletePostDraft, getPostDraft, savePostDraft } from '../domain/post-drafts';
import {
  createCampaign, decideCampaign, deleteCampaign, mustOwnCampaign, mustWriteMail, setCampaignHidden, viewerOf, duplicateCampaign, requestCampaignApproval, withdrawCampaignApproval, moveCampaignRest, scheduleCampaign, unscheduleCampaign, getCampaign, listCampaignRecipients, mailBudget, listCampaigns, pauseCampaign, previewCampaign, retryCampaign, saveCampaign, sendCampaign, sendCampaignRound, sendCampaignTest, setCampaignRecipients,
  setCampaignRecipientsFromSheet,
} from '../domain/campaigns';
import { deleteWebhookChannel, findTelegramChats, listWebhookChannels, saveWebhookChannel, testWebhookChannel } from '../domain/webhooks';
import { getGoogleSettings, removeGoogleKey, saveGoogleKey, testGoogleSheet } from '../domain/google-settings';
import { checkMailFormNow, listMailFormFailures, retryMailForm, checkSheet, createMailForm, deleteMailForm, googleStatus, listMailForms, updateMailForm } from '../domain/mail-forms';
import {
  addMember, addMembers, getAppData, setMemberActive, updateMemberInfo, updateMyBank,
} from '../domain/members';
import { createRole, deleteRole, listRoles, setMemberRoles, updateRole } from '../domain/roles';
import { deleteMedia, listMedia, uploadImage } from '../domain/media';
import { createBank, deleteBank, listBanksAdmin, updateBank } from '../domain/banks';
import { getHandoverContext, getMemberProfile, listAllGenerations, previewHandover, setMemberStatus, startNewGeneration, updateGeneration } from '../domain/generations';
import {
  deleteAnnouncement, emailAnnouncement, getAnnouncementReceipts, listAnnouncements, listMyNotifications, markNotificationsRead,
  sendAnnouncement,
} from '../domain/inbox';
import {
  archiveProject, claimTask, commentTask, deleteTaskComment, editTaskComment, createProject, createTask, deleteProject, deleteTask, getTask, listProjectHistory, listTasks, moveTask, updateProject, updateTask,
} from '../domain/tasks';
import { LIMITS, limitPerMember } from '../lib/limit';
import { checkIn, createEvent, deleteEvent, getEvent, getMyAttendance, getMyCalendar, getMyUpcoming, listEvents, presentEvent, setAttendance, updateEvent } from '../domain/club-events';
import { getMyPaymentHistory } from '../db/payment-history';
import { getDashboardData, getMyDebts, getMyOutstandingPayments, getPendingCounts, getUnpaidDebtSummary, getUnsettledShares } from '../domain/queries';

/**
 * One handler per contract action.
 *
 * `member` is non-null exactly when the action's auth level is not 'public';
 * the router guarantees that before dispatching, so handlers do not re-check.
 */
export type Handler = (env: Env, member: Me | null, args: unknown[]) => Promise<unknown>;

/** Narrows the authenticated caller. Only reachable for non-public actions. */
function must(member: Me | null): Me {
  if (!member) throw new Error('handler requires an authenticated member');
  return member;
}

async function eventIdFromRef(env: Env, ref: unknown): Promise<number> {
  const id = await resolveRecordId(env.DB, 'events', String(ref));
  if (id === null) throw notFound('Không tìm thấy sự kiện.');
  return id;
}

/** Who reads which campaign (Plan DG B): every current member reads the sent ones; former members nothing. */
function mailReader(member: ReturnType<typeof must>) {
  if (member.status !== 'active') throw forbidden('Thiếu quyền xem đợt gửi mail.');
  return viewerOf(member);
}

/** A write on one campaign: mail.campaigns on any, mail.draft on one's own (Plan DG B). */
async function ownCampaign(env: Env, member: ReturnType<typeof must>, id: number) {
  const v = mustWriteMail(member);
  await mustOwnCampaign(env, v, id);
  return v;
}


/**
 * Writing articles (Plan DG C): posts.manage does everything; someone with an open one-time grant writes one article,
 * edits only that one, and publishing or scheduling it ends the grant. `post` is 'new', an article id, or nothing (a
 * picture for it). Null for posts.manage, else the grant in use.
 */
async function postAccess(env: Env, member: Me, post?: 'new' | number): Promise<{ grantId: number } | null> {
  if (can(member, 'posts.manage')) return null;
  const g = await openGrant(env, Number(member.memberId), 'post');
  if (!g) throw forbidden('Thiếu quyền viết bài.');
  if (post === 'new' && g.objectId !== null) throw forbidden('Lượt đăng bài đã dùng cho một bài.');
  if (typeof post === 'number' && g.objectId !== post) throw notFound('Không tìm thấy bài viết.');
  return { grantId: g.id };
}
const draftTarget = (key: unknown): 'new' | number => (String(key) === 'new' ? 'new' : Number(key));

export const handlers: Record<ActionName, Handler> = {
  // Plan DG C: one-time grants.
  listTempGrants: (env, m) => listTempGrants(env, must(m)),
  grantTemp: (env, m, [memberId, kind]) => grantTemp(env, must(m), memberId, kind),
  revokeTemp: (env, m, [id]) => revokeTemp(env, must(m), Number(id)),
  resolvePublicLink: async (env, m, [table, ref]) => {
    // One answer for "no such record" and "not yours" (Plan CK): a 403 here would tell a stranger the khoản exists.
    const gone = () => new AppError('LINK_NOT_FOUND', 404);
    if (table !== 'projects' && table !== 'tasks' && table !== 'bills') throw gone();
    const record = await resolvePublicLink(env.DB, table as PublicLinkTable, String(ref));
    if (!record) throw gone();
    // Bill existence is private: the same rule as its dialog, without reading the whole detail it reads next.
    if (table === 'bills' && !(await canReadBill(env, must(m), record.id))) throw gone();
    return record;
  },
  // --- Public site: articles. No member is resolved for these. ---
  listPublishedPosts: (env, _m, [filter]) => listPublishedPosts(env, (filter ?? {}) as never),
  getPublishedPost: (env, _m, [slug]) => getPublishedPost(env, String(slug)),

  // --- Site copy (editing) ---

  // --- Media ---
  uploadImage: async (env, m, [data]) => { await postAccess(env, must(m)); return uploadImage(env, must(m), data); },
  listMedia: async (env, m) => { await postAccess(env, must(m)); return listMedia(env); },
  deleteMedia: (env, m, [id]) => deleteMedia(env, must(m), Number(id)),

  // --- Articles (CMS) ---
  // Every current member reads the articles' list (Plan DG B); writing stays with posts.manage.
  listAllPosts: (env, m) => { if (must(m).status !== 'active') throw forbidden('Thiếu quyền xem bài viết.'); return listAllPosts(env); },
  getPostForEdit: async (env, m, [postId]) => {
    const id = await resolveRecordId(env.DB, 'posts', String(postId));
    if (id === null) throw notFound('Không tìm thấy bài viết.');
    await postAccess(env, must(m), id);
    return getPostForEdit(env, id);
  },
  createPost: async (env, m, [data]) => {
    const access = await postAccess(env, must(m), 'new');
    const made = await createPost(env, must(m), data as never);
    if (access) await bindGrant(env, access.grantId, made.id);
    return made;
  },
  updatePost: async (env, m, [postId, data]) => { await postAccess(env, must(m), Number(postId)); return updatePost(env, must(m), Number(postId), data as never); },
  setPostStatus: async (env, m, [postId, published]) => {
    const access = await postAccess(env, must(m), Number(postId));
    // Taking an article down is posts.manage's; a grant only publishes its one.
    if (access && !published) throw forbidden('Chỉ người quản lý bài viết gỡ bài.');
    const out = await setPostStatus(env, must(m), Number(postId), Boolean(published));
    if (access) await useGrant(env, access.grantId, Number(postId));
    return out;
  },
  deletePost: (env, m, [postId]) => deletePost(env, must(m), Number(postId)),
  schedulePost: async (env, m, [postId, at]) => {
    const access = await postAccess(env, must(m), Number(postId));
    const out = await schedulePost(env, must(m), Number(postId), at);
    if (access) await useGrant(env, access.grantId, Number(postId));
    return out;
  },
  listCampaigns: (env, m) => listCampaigns(env, mailReader(must(m))),
  createCampaign: (env, m, [data]) => { mustWriteMail(must(m)); return createCampaign(env, must(m), data); },
  getCampaign: async (env, m, [ref]) => {
    const viewer = mailReader(must(m));
    const id = await resolveRecordId(env.DB, 'mail_campaigns', String(ref));
    if (id === null) throw notFound('Không tìm thấy đợt gửi.');
    return getCampaign(env, id, viewer);
  },
  getMailBudget: async (env) => {
    const [budget, problem] = await Promise.all([mailBudget(env), mailProblem(env)]);
    return { ...budget, problem };
  },
  saveCampaign: async (env, m, [id, data]) => { await ownCampaign(env, must(m), Number(id)); return saveCampaign(env, Number(id), data); },
  deleteCampaign: async (env, m, [id]) => { await ownCampaign(env, must(m), Number(id)); return deleteCampaign(env, must(m), Number(id)); },
  setCampaignRecipients: async (env, m, [id, text, column]) => { await ownCampaign(env, must(m), Number(id)); return setCampaignRecipients(env, Number(id), text, column); },
  previewCampaign: (env, m, [id, recipientId]) => previewCampaign(env, Number(id), recipientId, mailReader(must(m))),
  sendCampaignTest: async (env, m, [id, recipientId]) => { await ownCampaign(env, must(m), Number(id)); await limitPerMember(env, 'sendCampaignTest', must(m), LIMITS.sendCampaignTest); return sendCampaignTest(env, must(m), Number(id), recipientId); },
  listCampaignRecipients: (env, m, [id, query]) => listCampaignRecipients(env, Number(id), query, mailReader(must(m))),
  pauseCampaign: (env, m, [id]) => pauseCampaign(env, must(m), Number(id)),
  duplicateCampaign: (env, m, [id]) => duplicateCampaign(env, must(m), Number(id)),
  // The screen of a campaign being sent asks for the next round: mail.campaigns, or whoever sent it with a grant (Plan DG C).
  sendCampaignRound: async (env, m, [id]) => {
    const me = must(m);
    mailReader(me);
    if (!can(me, 'mail.campaigns')) {
      const lent = await env.DB.prepare("SELECT 1 FROM temp_grants WHERE member_id = ? AND kind = 'campaign' AND object_id = ? AND used_at IS NOT NULL").bind(Number(me.memberId), Number(id)).first();
      if (!lent) throw forbidden('Thiếu quyền gửi mail.');
    }
    return sendCampaignRound(env, Number(id));
  },
  // mail.campaigns sends; someone lent one campaign sends their own one, without approval, and the grant ends (Plan DG C).
  sendCampaign: async (env, m, [id]) => {
    const me = must(m);
    if (can(me, 'mail.campaigns')) return sendCampaign(env, me, Number(id));
    const g = await openGrant(env, Number(me.memberId), 'campaign');
    if (!g) throw forbidden('Thiếu quyền gửi mail. Bấm Gửi duyệt để người có quyền duyệt và gửi.');
    await mustOwnCampaign(env, viewerOf(me), Number(id));
    if (g.objectId !== null && g.objectId !== Number(id)) throw forbidden('Lượt gửi mail đã dùng cho một đợt khác.');
    const out = await sendCampaign(env, me, Number(id), true);
    await useGrant(env, g.id, Number(id));
    return out;
  },
  retryCampaign: (env, m, [id, ids]) => retryCampaign(env, must(m), Number(id), ids),
  moveCampaignRest: (env, m, [id]) => moveCampaignRest(env, must(m), Number(id)),
  scheduleCampaign: (env, m, [id, at]) => scheduleCampaign(env, must(m), Number(id), at),
  unscheduleCampaign: (env, m, [id]) => unscheduleCampaign(env, must(m), Number(id)),
  requestCampaignApproval: async (env, m, [id]) => { await ownCampaign(env, must(m), Number(id)); return requestCampaignApproval(env, must(m), Number(id)); },
  withdrawCampaignApproval: async (env, m, [id]) => { await ownCampaign(env, must(m), Number(id)); return withdrawCampaignApproval(env, must(m), Number(id)); },
  setCampaignHidden: (env, m, [id, hidden]) => setCampaignHidden(env, must(m), Number(id), hidden),
  decideCampaign: (env, m, [id, approve, note]) => decideCampaign(env, must(m), Number(id), approve === true, note),
  getGoogleStatus: (env, m) => { mustWriteMail(must(m)); return googleStatus(env); },
  listWebhookChannels: (env) => listWebhookChannels(env),
  saveWebhookChannel: (env, m, [data]) => saveWebhookChannel(env, must(m), data),
  deleteWebhookChannel: (env, m, [id]) => deleteWebhookChannel(env, must(m), Number(id)),
  testWebhookChannel: async (env, m, [data]) => { await limitPerMember(env, 'testWebhookChannel', must(m), LIMITS.testWebhookChannel); return testWebhookChannel(env, data); },
  findTelegramChats: async (env, m, [data]) => { await limitPerMember(env, 'findTelegramChats', must(m), LIMITS.findTelegramChats); return findTelegramChats(env, data); },
  getGoogleSettings: (env) => getGoogleSettings(env),
  saveGoogleKey: (env, m, [key]) => saveGoogleKey(env, must(m), key),
  removeGoogleKey: (env, m) => removeGoogleKey(env, must(m)),
  testGoogleSheet: async (env, m, [url]) => { await limitPerMember(env, 'testGoogleSheet', must(m), LIMITS.testGoogleSheet); return testGoogleSheet(env, url); },
  checkSheet: (env, m, [url]) => { mustWriteMail(must(m)); return checkSheet(env, url); },
  setCampaignRecipientsFromSheet: async (env, m, [id, url, column]) => { await ownCampaign(env, must(m), Number(id)); return setCampaignRecipientsFromSheet(env, Number(id), url, column); },
  checkMailHtml: (env, m, [html]) => { mustWriteMail(must(m)); return checkMailHtml(env, html); },
  convertMailToHtml: (env, m, [data]) => { mustWriteMail(must(m)); return convertMailToHtml(env, data); },
  // Read by whoever writes a campaign, to start from one (Plan DG B); changed by mail.campaigns only.
  listMailTemplates: (env, m) => { mustWriteMail(must(m)); return listMailTemplates(env); },
  createMailTemplate: (env, m, [data]) => createMailTemplate(env, must(m), data),
  updateMailTemplate: (env, m, [id, data]) => updateMailTemplate(env, must(m), Number(id), data),
  deleteMailTemplate: (env, m, [id]) => deleteMailTemplate(env, must(m), Number(id)),
  listMailForms: (env) => listMailForms(env),
  createMailForm: (env, m, [data]) => createMailForm(env, must(m), data),
  updateMailForm: (env, m, [id, data]) => updateMailForm(env, must(m), Number(id), data),
  deleteMailForm: (env, m, [id]) => deleteMailForm(env, must(m), Number(id)),
  checkMailFormNow: (env, _m, [id]) => checkMailFormNow(env, Number(id)),
  listMailFormFailures: (env, _m, [id]) => listMailFormFailures(env, Number(id)),
  retryMailForm: (env, m, [id]) => retryMailForm(env, must(m), Number(id)),
  getPostDraft: async (env, m, [postKey]) => { await postAccess(env, must(m), draftTarget(postKey)); return getPostDraft(env, must(m), postKey); },
  savePostDraft: async (env, m, [postKey, data]) => { await postAccess(env, must(m), draftTarget(postKey)); return savePostDraft(env, must(m), postKey, data); },
  deletePostDraft: async (env, m, [postKey]) => { await postAccess(env, must(m), draftTarget(postKey)); return deletePostDraft(env, must(m), postKey); },
  getBillDraft: (env, m) => getBillDraft(env, must(m)),
  saveBillDraft: (env, m, [data]) => saveBillDraft(env, must(m), data),
  deleteBillDraft: (env, m) => deleteBillDraft(env, must(m)),

  // --- Auth ---
  // appData rides along with the session so signing in costs one round-trip
  // rather than login-then-getData. A failure to build it is non-fatal: the
  // client falls back to calling getData itself.
  // The bot check comes first: a bot never reaches the password check, the lockout counter or the mail.
  login: async (env, _m, [email, password, captcha]) => {
    await verifyHuman(env, captcha, 'login');
    const session = await login(env, String(email), String(password));
    return { ...session, appData: await getAppData(env, session.profile).catch(() => null) };
  },
  requestPasswordCode: async (env, _m, [email, captcha]) => {
    await verifyHuman(env, captcha, 'requestPasswordCode');
    return requestPasswordCode(env, String(email));
  },
  setPasswordWithCode: async (env, _m, [email, code, pw, captcha]) => {
    await verifyHuman(env, captcha, 'setPasswordWithCode');
    const session = await setPasswordWithCode(env, String(email), String(code), String(pw));
    return { ...session, appData: await getAppData(env, session.profile).catch(() => null) };
  },
  resetPasswordWithLink: async (env, _m, [token, pw, captcha]) => {
    await verifyHuman(env, captcha, 'resetPasswordWithLink');
    const session = await resetPasswordWithLink(env, String(token), String(pw));
    return { ...session, appData: await getAppData(env, session.profile).catch(() => null) };
  },

  // --- Own account ---
  getData: (env, m) => getAppData(env, must(m)),
  getMyProfile: async (_env, m) => must(m),
  getMyOutstandingPayments: (env, m) => getMyOutstandingPayments(env, must(m)),
  getMyPaymentHistory: (env, m, [query]) => {
    const input = query as Partial<PaymentHistoryQuery> | undefined;
    return getMyPaymentHistory(env, must(m), input?.page, input?.pageSize, input?.q, input?.focusBillId);
  },
  getMyDebts: (env, m) => getMyDebts(env, must(m)),
  changePassword: (env, m, [oldPw, newPw]) => changePassword(env, must(m), String(oldPw), String(newPw)),
  updateMyBank: (env, m, [bank]) => updateMyBank(env, must(m), bank as never),
  getMyMailPrefs: (env, m) => getMyMailPrefs(env, must(m)),
  getMyActions: (env, m) => getMyActions(env, must(m)),
  setMyMailPrefs: (env, m, [off]) => setMyMailPrefs(env, must(m), off),
  setMyAvatar: (env, m, [data]) => setMyAvatar(env, must(m), data),
  removeMyAvatar: (env, m) => removeMyAvatar(env, must(m)),
  confirmMyPayment: (env, m, [billId]) => confirmMyPayment(env, must(m), Number(billId)),
  getMyCreatedBills: (env, m) => getMyCreatedBills(env, must(m)),
  getClubBills: (env, m) => getClubBills(env, must(m)),

  // --- Approvals ---
  getPendingCounts: (env, m) => getPendingCounts(env, must(m)),
  getMyApprovals: (env, m, [query]) => getMyApprovals(env, must(m), query as Parameters<typeof getMyApprovals>[2]),
  reviewPayment: (env, m, [billId, memberId, approve, reason]) =>
    reviewPayment(env, must(m), Number(billId), String(memberId), Boolean(approve), reason),
  settleOnBehalf: (env, m, [billId, memberId, reason]) => settleOnBehalf(env, must(m), Number(billId), String(memberId), reason),
  getUnsettledShares: (env, m) => getUnsettledShares(env, must(m)),
  settlePayment: (env, m, [billId, memberId, settled]) =>
    settlePayment(env, must(m), Number(billId), String(memberId), Boolean(settled)),
  revokePayment: (env, m, [billId, memberId, reason]) =>
    revokePayment(env, must(m), Number(billId), String(memberId), String(reason ?? '')),
  approveBill: (env, m, [billId]) => approveBill(env, must(m), Number(billId)),
  listBillTags: (env) => listBillTags(env),
  uploadBillAttachment: (env, m, [billId, data]) => uploadBillAttachment(env, must(m), Number(billId), data),
  getBillAttachment: (env, m, [billId, id]) => getBillAttachment(env, must(m), Number(billId), Number(id)),
  deleteBillAttachment: (env, m, [billId, id]) => deleteBillAttachment(env, must(m), Number(billId), Number(id)),
  markReimbursed: (env, m, [billId]) => markReimbursed(env, must(m), Number(billId)),
  undoReimbursed: (env, m, [billId, reason]) => undoReimbursed(env, must(m), Number(billId), reason),
  getMemberActivity: (env, m, [memberId, period]) => getMemberActivity(env, must(m), String(memberId), period),
  getClubActivity: (env, m, [period]) => getClubActivity(env, must(m), period),
  getActivityOverview: (env, m, [period, team]) => getActivityOverview(env, must(m), period, team),
  getTeamActivity: (env, m, [period]) => getTeamActivity(env, must(m), period),
  getLiveTicket: (env, m) => getLiveTicket(env, must(m)),
  listDocs: (env, m, [q]) => listDocs(env, must(m), q),
  getDoc: (env, m, [slug]) => getDoc(env, must(m), slug),
  createDoc: (env, m, [data]) => createDoc(env, must(m), data),
  updateDoc: (env, m, [docId, data]) => updateDoc(env, must(m), docId, data),
  deleteDoc: (env, m, [docId]) => deleteDoc(env, must(m), docId),
  rejectBill: (env, m, [billId, reason]) => rejectBill(env, must(m), Number(billId), String(reason)),

  // --- Members ---
  setMemberRoles: (env, m, [memberId, roleIds]) => setMemberRoles(env, must(m), String(memberId), roleIds),
  addMember: (env, m, [info]) => addMember(env, must(m), info as never),
  setMemberActive: (env, m, [memberId, active]) => setMemberActive(env, must(m), String(memberId), Boolean(active)),
  updateMemberInfo: (env, m, [memberId, fullName, email, genIds]) =>
    updateMemberInfo(env, must(m), String(memberId), String(fullName), String(email), genIds),
  checkMemberDeletion: (env, m, [memberId]) => checkMemberDeletion(env, must(m), Number(memberId)),
  deleteMember: (env, m, [memberId, confirmEmail]) => deleteMember(env, must(m), Number(memberId), confirmEmail),
  addMembers: (env, m, [rows]) => addMembers(env, must(m), rows),
  sendPasswordResetLinks: (env, m, [ids]) => sendPasswordResetLinks(env, must(m), ids),

  // --- Bills ---
  createBill: (env, m, [data]) => createBill(env, must(m), data as never),
  getBillDetail: (env, m, [billId]) => getBillDetail(env, must(m), Number(billId)),
  updateBill: (env, m, [billId, data]) => updateBill(env, must(m), Number(billId), data as never),
  cancelBill: (env, m, [billId, reason]) => cancelBill(env, must(m), Number(billId), String(reason)),
  deleteBill: (env, m, [billId, confirm, reason]) => deleteBill(env, must(m), Number(billId), String(confirm ?? ''), String(reason ?? '')),
  triggerBillAction: (env, m, [billId, action]) => triggerBillAction(env, must(m), Number(billId), action as never),
  sendBillMail: (env, m, [billId]) => sendBillMailRound(env, must(m), Number(billId)),

  // --- Notifications ---
  listMyNotifications: (env, m, [filter]) => listMyNotifications(env, must(m), (filter ?? {}) as never),
  markNotificationsRead: (env, m, [ids]) => markNotificationsRead(env, must(m), ids),
  listAnnouncements: (env) => listAnnouncements(env),
  sendAnnouncement: (env, m, [data]) => sendAnnouncement(env, must(m), data),
  deleteAnnouncement: (env, m, [id]) => deleteAnnouncement(env, must(m), Number(id)),
  getAnnouncementReceipts: (env, m, [id]) => getAnnouncementReceipts(env, must(m), Number(id)),
  emailAnnouncement: (env, m, [id]) => emailAnnouncement(env, must(m), Number(id)),

  listEvents: (env) => listEvents(env),
  createEvent: (env, m, [data]) => createEvent(env, must(m), data),
  updateEvent: (env, m, [id, data]) => updateEvent(env, must(m), Number(id), data),
  deleteEvent: (env, m, [id]) => deleteEvent(env, must(m), Number(id)),
  getEvent: async (env, _m, [id]) => getEvent(env, await eventIdFromRef(env, id)),
  presentEvent: (env, _m, [id, live]) => presentEvent(env, Number(id), live === true),
  checkIn: async (env, m, [id, code]) => checkIn(env, must(m), await eventIdFromRef(env, id), code),
  setAttendance: (env, m, [id, memberId, present]) => setAttendance(env, must(m), Number(id), memberId, present),
  getMyAttendance: (env, m) => getMyAttendance(env, must(m)),
  getMyUpcoming: (env, m) => getMyUpcoming(env, must(m)),
  getMyProjects: (env, m) => getMyProjects(env, must(m)),
  getHomeActivity: (env, m, [cursor]) => getHomeActivity(env, must(m), cursor),
  getMyCalendar: (env, m, [month]) => getMyCalendar(env, must(m), String(month)),

  listTasks: (env, m, [since]) => listTasks(env, must(m), since),
  getTask: (env, m, [id, since]) => getTask(env, must(m), Number(id), since),
  listProjectHistory: (env, m, [projectId, before]) => listProjectHistory(env, must(m), Number(projectId), before),
  createTeam: (env, m, [data]) => createTeam(env, must(m), data),
  updateTeam: (env, m, [id, data]) => updateTeam(env, must(m), Number(id), data),
  archiveTeam: (env, m, [id, archived]) => archiveTeam(env, must(m), Number(id), archived),
  deleteTeam: (env, m, [id]) => deleteTeam(env, must(m), Number(id)),
  setMembersTeam: (env, m, [memberIds, teamId]) => setMembersTeam(env, must(m), memberIds, teamId),
  listPeriods: (env) => listPeriods(env),
  createPeriod: (env, m, [data]) => createPeriod(env, must(m), data),
  updatePeriod: (env, m, [id, data]) => updatePeriod(env, must(m), Number(id), data),
  deletePeriod: (env, m, [id]) => deletePeriod(env, must(m), Number(id)),
  listExportKeys: (env) => listExportKeys(env),
  createExportKey: (env, m, [name]) => createExportKey(env, must(m), name),
  revokeExportKey: (env, m, [id]) => revokeExportKey(env, must(m), Number(id)),
  getExportStatus: (env) => getExportStatus(env),
  buildExportNow: async (env, m) => { await limitPerMember(env, 'buildExportNow', must(m), LIMITS.buildExportNow); return buildExportNow(env, must(m)); },
  createProject: (env, m, [data]) => createProject(env, must(m), data),
  updateProject: (env, m, [id, data]) => updateProject(env, must(m), Number(id), data),
  deleteProject: (env, m, [id]) => deleteProject(env, must(m), Number(id)),
  archiveProject: (env, m, [id, archived]) => archiveProject(env, must(m), Number(id), archived),
  createTask: (env, m, [projectId, data]) => createTask(env, must(m), Number(projectId), data),
  updateTask: (env, m, [id, data]) => updateTask(env, must(m), Number(id), data),
  deleteTask: (env, m, [id]) => deleteTask(env, must(m), Number(id)),
  claimTask: (env, m, [id]) => claimTask(env, must(m), Number(id)),
  moveTask: (env, m, [id, move]) => moveTask(env, must(m), Number(id), move),
  commentTask: (env, m, [id, body]) => commentTask(env, must(m), Number(id), body),
  editTaskComment: (env, m, [id, activityId, body]) => editTaskComment(env, must(m), Number(id), Number(activityId), body),
  deleteTaskComment: (env, m, [id, activityId]) => deleteTaskComment(env, must(m), Number(id), Number(activityId)),

  // --- Generations and membership lifecycle ---
  listGenerations: (env) => listAllGenerations(env),
  updateGeneration: (env, m, [genId, data]) => updateGeneration(env, must(m), Number(genId), data),
  getHandoverContext: (env) => getHandoverContext(env),
  previewHandover: (env, m, [plan]) => previewHandover(env, must(m), plan as never),
  startNewGeneration: (env, m, [plan]) => startNewGeneration(env, must(m), plan as never),
  setMemberStatus: (env, m, [memberId, status, reason]) => setMemberStatus(env, must(m), String(memberId), status, reason),
  getMemberProfile: (env, m, [memberId]) => getMemberProfile(env, must(m), String(memberId)),

  // --- Roles ---
  listRoles: (env) => listRoles(env),
  createRole: (env, m, [data]) => createRole(env, must(m), data),
  updateRole: (env, m, [roleId, data]) => updateRole(env, must(m), Number(roleId), data),
  deleteRole: (env, m, [roleId]) => deleteRole(env, must(m), Number(roleId)),

  // --- Operations ---
  getDashboardData: (env) => getDashboardData(env),
  getUnpaidDebtSummary: (env) => getUnpaidDebtSummary(env),
  getLogs: (env, _m, [filter]) => getLogs(env.DB, (filter ?? {}) as never),

  updateSettings: async (env, m, [settings]) => {
    // Only the keys the Settings screen edits, each validated. This used to
    // store any key it was sent, which let a request overwrite the mail
    // provider or the encrypted SMTP password.
    const entries = sanitizeSettings(settings);
    for (const [key, value] of entries) await setConfigValue(env.DB, key, value);
    await logEvent(env.DB, 'INFO', 'UPDATE_SETTINGS', entries.map(([k, v]) => `${k}=${v}`).join(', '), must(m).fullName);
    return { success: true as const };
  },

  toggleReminderTrigger: async (env, _m, [enable]) => {
    await setConfigValue(env.DB, 'AUTO_REMINDER_ENABLED', enable ? 'true' : 'false');
    return { success: true as const };
  },

  getScheduleRuns: (env) => listScheduleRuns(env.DB),


  // --- Banks ---
  listBanksAdmin: (env) => listBanksAdmin(env),
  createBank: (env, m, [data]) => createBank(env, must(m), data),
  updateBank: (env, m, [code, data]) => updateBank(env, must(m), String(code), data),
  deleteBank: (env, m, [code]) => deleteBank(env, must(m), String(code)),

  // --- Email configuration ---
  getMailSettings: (env, _m, [account]) => getMailSettings(env, account),
  listMailThreads: (env, _m, [archived]) => listMailThreads(env, archived === true),
  getMailThread: (env, _m, [threadId]) => getMailThread(env, Number(threadId)),
  readMailThread: (env, _m, [threadId]) => readMailThread(env, Number(threadId)),
  archiveMailThread: (env, _m, [threadId, archived]) => archiveMailThread(env, Number(threadId), archived),
  replyMailThread: (env, m, [threadId, text, account]) => replyMailThread(env, must(m), Number(threadId), text, account),
  getMailThreadFile: (env, _m, [threadId, messageId, index]) => getMailThreadFile(env, Number(threadId), Number(messageId), Number(index)),
  removeMailAccount: (env, _m, [account]) => removeMailAccount(env, account),
  listMailAccounts: (env) => listMailAccounts(env),
  setMailAccountOrder: (env, _m, [order]) => setMailAccountOrder(env, order),
  updateMailSettings: (env, _m, [settings]) => updateMailSettings(env, settings as never),
  // Always to the caller's own address: a test must never be a way to mail
  // someone else from the club's account.
  sendTestEmail: async (env, m, [account]) => { await limitPerMember(env, 'sendTestEmail', must(m), LIMITS.sendTestEmail); return sendTestEmail(env, must(m), account); },
};

export { getSettings };
