import type { ActionName, LiveTopic } from '@hbac/contract';

/**
 * What every write does to the screens other people have open (Plan LIVE, 27/10/2026). Each write action of the
 * contract is listed, once: a test fails on one that is missing, so a new write is a decision, not an oversight.
 *
 * - `topics`: the router pushes `{ kind: 'stale', topics }` after the answer to everyone who may read them
 *   (`TOPIC_READERS`); their open screens read again. Nothing but the topic names travels.
 * - `bill`: the router's bill push (Plan BM), for every write under /bills.
 * - `tasks`: the handler pushes the board change itself (Plan AJ), with the revision.
 * - `inbox`: the handler delivers notifications, and they are pushed one by one (Plan AM).
 * - `event`: the event's own channel carries it (Plan T), to its presentation screens and report.
 * - `none`: nobody else's screen shows it; the reason is said.
 */
export type LiveEffect =
  | { topics: LiveTopic[] }
  | { via: 'bill' | 'tasks' | 'inbox' | 'event' }
  | { none: string };

const t = (...topics: LiveTopic[]): LiveEffect => ({ topics });
const via = (v: 'bill' | 'tasks' | 'inbox' | 'event'): LiveEffect => ({ via: v });
const none = (why: string): LiveEffect => ({ none: why });

const ANON = none('signing in or resetting a password: nobody else has a screen on it');
const OWN = none("the caller's own data, which no one else's screen shows");
const CHECK = none('reads and checks, writes nothing');
const BILL = via('bill');
const TASKS = via('tasks');
const CAMPAIGN = t('mail');

export const LIVE_EFFECTS = {
  login: ANON,
  requestPasswordCode: ANON,
  setPasswordWithCode: ANON,
  resetPasswordWithLink: ANON,
  changePassword: none('the caller\'s own; the new token version signs out their other devices'),
  updateMyBank: t('members'),
  setMyMailPrefs: OWN,
  setMyAvatar: t('members'),
  removeMyAvatar: t('members'),

  confirmMyPayment: BILL,
  reviewPayment: BILL,
  settleOnBehalf: BILL,
  settlePayment: BILL,
  revokePayment: BILL,
  approveBill: BILL,
  rejectBill: BILL,
  createBill: BILL,
  updateBill: BILL,
  cancelBill: BILL,
  // Its own people are read before it goes and told by pushBillDeleted; the router reaches the money readers.
  deleteBill: BILL,
  uploadBillAttachment: BILL,
  deleteBillAttachment: BILL,
  markReimbursed: BILL,
  undoReimbursed: BILL,
  triggerBillAction: BILL,
  sendBillMail: BILL,

  setMemberRoles: t('members'),
  addMember: t('members'),
  setMemberActive: t('members'),
  updateMemberInfo: t('members'),
  deleteMember: t('members'),
  sendPasswordResetLinks: none('mail to the members chosen; no screen counts it'),
  addMembers: t('members'),
  setMemberStatus: t('members'),
  updateGeneration: t('members'),
  previewHandover: CHECK,
  startNewGeneration: t('members', 'events', 'docs'),
  createRole: t('members'),
  updateRole: t('members'),
  deleteRole: t('members'),

  markNotificationsRead: none("the caller's own inbox; the unread count it returns updates their tab"),
  sendAnnouncement: via('inbox'),
  deleteAnnouncement: t('announcements'),
  emailAnnouncement: t('announcements'),

  // Linking or making a project (Plan DI D) also bumps the board and pushes its refresh itself (refreshBoards).
  createEvent: t('events'),
  updateEvent: t('events'),
  deleteEvent: t('events'),
  presentEvent: via('event'),
  checkIn: via('event'),
  setAttendance: via('event'),

  createTeam: t('members'),
  updateTeam: t('members'),
  archiveTeam: t('members'),
  deleteTeam: t('members'),
  setMembersTeam: t('members'),

  createPeriod: t('analytics'),
  updatePeriod: t('analytics'),
  deletePeriod: t('analytics'),
  createExportKey: t('analytics'),
  revokeExportKey: t('analytics'),
  buildExportNow: t('analytics'),

  createProject: TASKS,
  updateProject: TASKS,
  deleteProject: TASKS,
  archiveProject: TASKS,
  createTask: TASKS,
  updateTask: TASKS,
  deleteTask: TASKS,
  claimTask: TASKS,
  editTaskComment: TASKS,
  deleteTaskComment: TASKS,
  moveTask: TASKS,
  commentTask: TASKS,

  createDoc: t('docs'),
  updateDoc: t('docs'),
  deleteDoc: t('docs'),

  updateSettings: t('settings'),
  toggleReminderTrigger: t('settings'),
  createBank: t('settings'),
  updateBank: t('settings'),
  deleteBank: t('settings'),
  saveGoogleKey: t('settings'),
  removeGoogleKey: t('settings'),
  testGoogleSheet: CHECK,
  saveWebhookChannel: t('settings'),
  deleteWebhookChannel: t('settings'),
  // A test that gets through clears the saved channel's last error (Plan DX 7).
  testWebhookChannel: t('settings'),
  findTelegramChats: CHECK,
  updateMailSettings: t('settings'),
  removeMailAccount: t('settings'),
  setMailAccountOrder: t('settings'),
  archiveMailThread: t('mail'),
  readMailThread: none('Đọc hội thoại phản hồi: chỉ màn của người đọc đổi'),
  replyMailThread: none('Trả lời một phản hồi: chỉ màn của người trả lời đổi'),
  sendTestEmail: none('one mail to the caller'),

  createPost: t('posts'),
  updatePost: t('posts'),
  setPostStatus: t('posts'),
  deletePost: t('posts'),
  schedulePost: t('posts'),
  savePostDraft: none("the author's own draft"),
  deletePostDraft: none("the author's own draft"),
  uploadImage: t('posts'),
  deleteMedia: t('posts'),

  createCampaign: CAMPAIGN,
  saveCampaign: CAMPAIGN,
  deleteCampaign: CAMPAIGN,
  setCampaignRecipients: CAMPAIGN,
  sendCampaignTest: none('one mail to the caller'),
  pauseCampaign: CAMPAIGN,
  duplicateCampaign: CAMPAIGN,
  sendCampaign: CAMPAIGN,
  sendCampaignRound: CAMPAIGN,
  retryCampaign: CAMPAIGN,
  moveCampaignRest: CAMPAIGN,
  scheduleCampaign: CAMPAIGN,
  unscheduleCampaign: CAMPAIGN,
  requestCampaignApproval: CAMPAIGN,
  withdrawCampaignApproval: CAMPAIGN,
  decideCampaign: CAMPAIGN,
  setCampaignHidden: CAMPAIGN,
  // Plan DG C: the grantee is told in their inbox; nothing else on screen moves.
  grantTemp: none('the grantee is told in their inbox'),
  revokeTemp: none('the grant only stops being usable'),
  checkSheet: CHECK,
  setCampaignRecipientsFromSheet: CAMPAIGN,
  checkMailHtml: CHECK,
  convertMailToHtml: CHECK,
  createMailTemplate: CAMPAIGN,
  updateMailTemplate: CAMPAIGN,
  deleteMailTemplate: CAMPAIGN,
  createMailForm: CAMPAIGN,
  updateMailForm: CAMPAIGN,
  deleteMailForm: CAMPAIGN,
  checkMailFormNow: CAMPAIGN,
  retryMailForm: CAMPAIGN,

  saveBillDraft: OWN,
  deleteBillDraft: OWN,
} satisfies Partial<Record<ActionName, LiveEffect>>;

/**
 * Who may read each topic, and so who is told: `signin` everyone who can sign in (the members list rides every
 * member's app data), `current` current members (alumni see no events or documents), otherwise the holders of a
 * permission (the system role holds them all).
 */
export const TOPIC_READERS: Record<LiveTopic, 'signin' | 'current' | string[]> = {
  members: 'signin',
  events: 'current',
  docs: 'current',
  announcements: ['notifications.send'],
  // Every current member reads the sent campaigns and the articles' list (Plan DG B).
  mail: 'current',
  posts: 'current',
  settings: ['settings.manage'],
  analytics: ['analytics.manage'],
};

export const liveEffectOf = (name: string): LiveEffect | undefined => (LIVE_EFFECTS as Record<string, LiveEffect>)[name];
