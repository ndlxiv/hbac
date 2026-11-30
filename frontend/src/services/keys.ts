/**
 * React Query cache keys, in one place.
 *
 * Keeping them together is what makes invalidation reviewable: you can see at
 * a glance which queries a mutation should touch, instead of hunting for
 * string literals across screens.
 */
export const qk = {
  // Plan DG C: one-time grants, the lender's list and one's own.
  tempGrants: ['temp-grants'] as const,
  appData: ['app-data'] as const,
  myDebts: ['me', 'debts'] as const,
  myCreatedBills: ['me', 'bills'] as const,
  /** Thu/Chi → Toàn CLB (Plan DK): under the member's bills prefix, so every write that reads Của tôi again reads it too. */
  clubBills: ['me', 'bills', 'club'] as const,
  dashboard: ['dashboard'] as const,
  unpaidDebts: ['reports', 'unpaid-debts'] as const,
  scheduleRuns: ['settings', 'schedule-runs'] as const,
  pendingBills: ['approvals', 'bills'] as const,
  pendingPayments: (scope: 'mine' | 'all') => ['approvals', 'payments', scope] as const,
  pendingCounts: ['approvals', 'counts'] as const,
  /** Duyệt, one row per khoản (Plan BV); under the approvals prefix so any approval change refreshes it. */
  myApprovals: (query: unknown) => ['approvals', 'mine', query] as const,
  logs: (filter: unknown) => ['logs', filter] as const,
  unpaidSummary: ['reports', 'unpaid'] as const,
  mailSettings: ['settings', 'mail'] as const,
  unsettled: ['me', 'bills', 'unsettled'] as const,
  billDetail: (id: number) => ['bills', id] as const,
  allPosts: ['posts'] as const,
  postEdit: (id: string | number) => ['posts', id] as const,
  postDraft: (key: string) => ['post-drafts', key] as const,
  billDraft: ['bill-draft'] as const,
  campaigns: ['mail', 'campaigns'] as const,
  mailForms: ['mail', 'forms'] as const,
  mailTemplates: ['mail', 'templates'] as const,
  googleStatus: ['mail', 'google'] as const,
  googleSettings: ['settings', 'google'] as const,
  campaign: (id: string | number) => ['mail', 'campaigns', id] as const,
  campaignPreview: (id: number, recipientId: number) => ['mail', 'campaigns', id, 'preview', recipientId] as const,
  me: ['me', 'profile'] as const,
  roles: ['roles'] as const,
  /** Everything inbox-shaped shares this prefix so one invalidation covers the bell and the page. */
  notifications: ['notifications'] as const,
  notificationFeed: (unreadOnly: boolean) => ['notifications', 'feed', { unreadOnly }] as const,
  notificationPreview: ['notifications', 'preview'] as const,
  announcements: ['announcements'] as const,
  events: ['events'] as const,
  event: (id: string | number) => ['events', id] as const,
  myAttendance: ['me', 'attendance'] as const,
  myUpcoming: ['me', 'upcoming'] as const,
  myCalendar: (month: string) => ['me', 'calendar', month] as const,
  /** The board and every task share this prefix, so one invalidation refreshes both. */
  tasks: ['tasks'] as const,
  task: (id: number) => ['tasks', id] as const,
  announcementReceipts: (id: number) => ['announcements', id, 'receipts'] as const,
  media: ['media'] as const,
  generations: ['generations'] as const,
  handoverContext: ['generations', 'handover-context'] as const,
  memberProfile: (id: string) => ['members', 'profile', id] as const,
  memberStanding: (id: string) => ['members', 'standing', id] as const,
  banksAdmin: ['banks', 'admin'] as const,
  billTags: ['bills', 'tags'] as const,
  /** Under the approvals prefix, so an approval or a payback refreshes it with the rest. */
  reimbursements: ['approvals', 'reimbursements'] as const,
  memberActivity: (id: string, period: string) => ['activity', id, period] as const,
  clubActivity: (period: string) => ['activity', 'club', period] as const,
  teamActivity: (period: string) => ['activity', 'team', period] as const,
  activityOverview: (period: string, team: string) => ['activity', 'overview', period, team] as const,
  docs: (q: string) => ['docs', 'list', q] as const,
  doc: (slug: string) => ['docs', 'one', slug] as const,
};
