import type { TempGrantKind } from '@hbac/contract';
import type {
  MailGroup,
  GenRef,
  ActivityPeriod, AnnouncementInput, AppData, BillDraftData, AppNotification, Me, NotificationPage, PendingCounts, TaskHistoryPage, BillAction, DocInput, EventDetail, BankInput, EventInput, ProjectInput, TaskBoard, TaskChange, TaskInput, TaskLiveMessage, TeamInput, UploadBytes, MediaItem, TaskMove, GenerationInput, HandoverPlan, LogFilter, MyApprovalsQuery, MailSettingsInput, MemberStatus, NewMemberInput, PostDraftData, PostInput, RoleInput,
  UpdateBillInput, UploadAttachmentInput, UploadImageInput, BillDetail, BillMailKind, BillMailRound,
} from '@hbac/contract';
import { linkRetry } from '../lib/public-link';
import { sessionLostCode } from '../lib/session-lost';
import { errorCodeOf, friendlyError } from '@hbac/contract';
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { getApi } from '../api';
import { useAuth } from '../contexts/auth';
import { useToast } from '../contexts/toast';
import { qk } from './keys';
import { readCachedAppData, writeCachedAppData } from '../lib/app-data-cache';
import { every } from '../lib/jitter';
import { applyToBoard, applyToDetail, countsMayMove, fromCard, refreshNeeded, type HeldDetail } from '../lib/task-changes';
import { keepBoard, keepDetail, readKeptBoard, readKeptDetail } from '../lib/task-store';
import { mediaKeyOf } from '../lib/image-upload';
import { genChips, type GenChip } from '../lib/gen-chips';

/**
 * Data access for the screens.
 *
 * Replaces the useEffect + useState + loading-flag + manual-cache pattern that
 * every screen used to repeat. React Query already does the parts that were
 * hand-rolled: caching, revalidation, de-duplicating concurrent requests, and
 * keeping previous data visible while refetching.
 *
 * Screens call these hooks and never the api client directly.
 */

const api = () => getApi();

export function useAppData() {
  const { token, member } = useAuth();
  const me = member?.memberId ?? '';
  return useQuery({
    queryKey: qk.appData,
    queryFn: async () => {
      const data = await api().getData();
      writeCachedAppData(data, me);
      return data;
    },
    enabled: Boolean(token),
    // Members, banks and settings change rarely; refetching on every mount
    // just adds latency to tab switches.
    staleTime: 5 * 60 * 1000,
    // The last copy read in this tab shows at once on a reload, and is read
    // again behind it (dated 0): F5 must bring what changed meanwhile, a Ban
    // moved or a member added (Plan AU 1). Signing in sets it fresh instead.
    initialData: () => readCachedAppData(me)?.data,
    initialDataUpdatedAt: 0,
  });
}

/**
 * Signing in (or setting a password) already returns the app data: it goes
 * straight into the cache and the tab's copy, so the first screen does not ask
 * for it again (Plan AU 1).
 */
export function useKeepAppData() {
  const qc = useQueryClient();
  return useCallback(
    (res: { appData?: AppData | null; profile: { memberId: string } }) => {
      if (!res.appData) return;
      qc.setQueryData(qk.appData, res.appData);
      writeCachedAppData(res.appData, res.profile.memberId);
    },
    [qc],
  );
}

/** Each member's picture by id (Plan AA), from the members list the app already holds: no request per face. */
export function useAvatarOf(): (memberId: string | number | null | undefined) => string | null {
  const { data } = useAppData();
  const byId = useMemo(() => new Map((data?.members ?? []).map((m) => [m.memberId, m.avatarUrl])), [data]);
  return useCallback((memberId) => (memberId == null ? null : (byId.get(String(memberId)) ?? null)), [byId]);
}

/** A member's profile address (Plan CX), from the members the app already holds; null for one no longer in it. */
export function useProfileHref(): (memberId: string | number | null | undefined) => string | null {
  const { data } = useAppData();
  const byId = useMemo(() => new Map((data?.members ?? []).map((m) => [m.memberId, m.publicId])), [data]);
  return useCallback((memberId) => {
    const publicId = memberId == null ? undefined : byId.get(String(memberId));
    return publicId ? `/members/${publicId}` : null;
  }, [byId]);
}

/**
 * Each member's gen labels (Plan CD), from the members and gens the app already holds: by their gen ids, or by
 * member id for a screen whose rows carry only that (an event's report, an announcement's readers).
 */
export function useGenChipsOf(): { ofIds: (genIds: readonly string[]) => GenChip[]; ofMember: (memberId: string | number | null | undefined) => GenChip[]; gens: GenRef[] } {
  const { data } = useAppData();
  const gens = useMemo(() => data?.generations ?? [], [data]);
  const byMember = useMemo(() => new Map((data?.members ?? []).map((m) => [m.memberId, m.genIds ?? []])), [data]);
  const ofIds = useCallback((genIds: readonly string[]) => genChips(genIds, gens), [gens]);
  const ofMember = useCallback((memberId: string | number | null | undefined) => (memberId == null ? [] : genChips(byMember.get(String(memberId)) ?? [], gens)), [byMember, gens]);
  return { ofIds, ofMember, gens };
}

export function useAdoptProfile(): (profile: Me) => void {
  const qc = useQueryClient();
  const { setMember } = useAuth();
  return useCallback(
    (profile: Me) => {
      qc.setQueryData(qk.me, profile);
      setMember(profile);
    },
    [qc, setMember],
  );
}

/** Saves or removes the caller's own picture, then shows it everywhere: their profile, and the members list the faces come from. */
export function useSetMyAvatar() {
  const qc = useQueryClient();
  const adopt = useAdoptProfile();
  return useMutation({
    mutationFn: (dataBase64: UploadBytes | null) => (dataBase64 ? api().setMyAvatar({ dataBase64 }) : api().removeMyAvatar()),
    onSuccess: (profile) => {
      adopt(profile);
      return Promise.all([qc.invalidateQueries({ queryKey: qk.appData }), qc.invalidateQueries({ queryKey: ['members'] })]);
    },
  });
}

export function useMyDebts() {
  const { token } = useAuth();
  return useQuery({
    queryKey: qk.myDebts,
    queryFn: () => api().getMyDebts(),
    enabled: Boolean(token),
  });
}

/**
 * Resolve a UUID link (or an old numeric one) to the internal key used by existing task and bill actions.
 * `enabled` false: the screen already found it in what it holds (Plan CK), so nothing is asked.
 * `gone`: the server says the link names nothing this member may open, which the screen tells them.
 * `failed`: anything else went wrong (a network blip, a 5xx), after one more try; the screen says so and offers
 * to try again (`refetch`). A lost session is neither: `session-lost` signs the member out.
 */
export function usePublicLink(table: 'projects' | 'tasks' | 'bills', ref: string | null, enabled = true) {
  const { token, member } = useAuth();
  const query = useQuery({
    queryKey: ['public-link', member?.memberId, table, ref],
    queryFn: () => api().resolvePublicLink(table, ref!),
    enabled: Boolean(token && ref && enabled),
    staleTime: Infinity,
    // "No such link" is an answer, asked again it says the same; anything else gets the app's one more try.
    retry: (failures, e) => linkRetry(failures, e),
  });
  const asked = Boolean(ref && enabled) && query.isError;
  const gone = asked && errorCodeOf(query.error) === 'LINK_NOT_FOUND';
  const failed = asked && !gone && !sessionLostCode(query.error);
  return { ...query, gone, failed };
}

export function useMyCreatedBills() {
  const { token } = useAuth();
  return useQuery({ queryKey: qk.myCreatedBills, queryFn: () => api().getMyCreatedBills(), enabled: Boolean(token) });
}

/** Every khoản of the club (Plan DK), read only; asked for only while Toàn CLB is open and the member may view it. */
export function useClubBills(enabled: boolean) {
  const { can } = useAuth();
  return useQuery({ queryKey: qk.clubBills, queryFn: () => api().getClubBills(), enabled: enabled && can('bills.viewAll') });
}

export function useDashboard() {
  const { can } = useAuth();
  return useQuery({ queryKey: qk.dashboard, queryFn: () => api().getDashboardData(), enabled: can('reports.view') });
}

/** When each automatic job last ran (Plan X1); Cài đặt → Hệ thống. */
export function useScheduleRuns() {
  const { can } = useAuth();
  return useQuery({ queryKey: qk.scheduleRuns, queryFn: () => api().getScheduleRuns(), enabled: can('settings.manage') });
}

/** Việc của bạn (Plan CN 1): read again with the money and the tasks, and when the tab is looked at. */
export function useMyActions() {
  const { token } = useAuth();
  return useQuery({ queryKey: ['me', 'actions'], queryFn: () => api().getMyActions(), enabled: Boolean(token), refetchOnWindowFocus: true });
}

/** The groups of notifications the member does not want by mail (Plan CL 3). */
export function useMyMailPrefs() {
  const { token } = useAuth();
  return useQuery({ queryKey: ['me', 'mail-prefs'], queryFn: () => api().getMyMailPrefs(), enabled: Boolean(token) });
}

export function useSetMyMailPrefs() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (off: MailGroup[]) => api().setMyMailPrefs(off),
    onSuccess: (r) => qc.setQueryData(['me', 'mail-prefs'], r),
  });
}

/** Saves settings keys (club name, the automatic jobs…) and refreshes what depends on them. */
export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (settings: Record<string, unknown>) => api().updateSettings(settings),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: qk.appData }), qc.invalidateQueries({ queryKey: qk.scheduleRuns })]),
  });
}

/** Duyệt (Plan BV): the khoản waiting on the viewer, or the ones they dealt with; the page stays up while the next loads. */
export function useMyApprovals(query: MyApprovalsQuery) {
  const { token } = useAuth();
  return useQuery({
    queryKey: qk.myApprovals(query),
    queryFn: () => api().getMyApprovals(query),
    enabled: Boolean(token),
    // A new page or filter keeps the rows on screen; the other tab does not borrow them.
    placeholderData: (prev, prevQuery) => ((prevQuery?.queryKey[2] as MyApprovalsQuery | undefined)?.view === query.view ? prev : undefined),
  });
}

/**
 * Club-wide pending payments, for oversight only. Read-only: an approver can
 * see a payment is stuck but cannot confirm it on the payer's behalf.
 */
export function useAllPendingPayments() {
  const { can } = useAuth();
  return useQuery({
    queryKey: qk.pendingPayments('all'),
    queryFn: () => api().getAllPendingPayments(),
    enabled: can('bills.viewAll'),
  });
}

/** Everything still owed on bills this member paid for. */
export function useUnsettledShares() {
  const { token } = useAuth();
  return useQuery({ queryKey: qk.unsettled, queryFn: () => api().getUnsettledShares(), enabled: Boolean(token) });
}

export function useSettlePayment() {
  const invalidate = useInvalidateApprovals();
  return useMutation({
    mutationFn: (v: { billId: number; memberId: string; settled: boolean }) =>
      api().settlePayment(v.billId, v.memberId, v.settled),
    onSuccess: (_r, v) => invalidate(v.billId),
  });
}

/** The payer takes back a confirmation, with the reason that goes in the khoản's history (Plan BV). */
/** An approver records a share for a payer whose account is locked, with a reason (Plan AR). */
export function useSettleOnBehalf() {
  const invalidate = useInvalidateApprovals();
  return useMutation({
    mutationFn: (v: { billId: number; memberId: string; reason: string }) => api().settleOnBehalf(v.billId, v.memberId, v.reason),
    onSuccess: (_r, v) => invalidate(v.billId),
  });
}

export function useRevokePayment() {
  const invalidate = useInvalidateApprovals();
  return useMutation({
    mutationFn: (v: { billId: number; memberId: string; reason: string }) =>
      api().revokePayment(v.billId, v.memberId, v.reason),
    onSuccess: (_r, v) => invalidate(v.billId),
  });
}

/** The profile fingerprint last seen on the counts (Plan AU 2). */
let seenProfileStamp: string | null = null;

export function usePendingCounts() {
  const { token } = useAuth();
  const qc = useQueryClient();
  return useQuery({
    queryKey: qk.pendingCounts,
    queryFn: async () => {
      const counts = await api().getPendingCounts();
      // The profile is read again only when it changed (a role granted, a Ban
      // changed), not on a timer of its own: this poll already runs.
      if (seenProfileStamp !== null && counts.profileStamp !== seenProfileStamp) void qc.invalidateQueries({ queryKey: qk.me });
      seenProfileStamp = counts.profileStamp;
      return counts;
    },
    enabled: Boolean(token),
    // Drives the nav dot and the bell. With the live channel up, whatever changes them is pushed
    // (Plan AM), so this is only a safety net every 5 minutes; without it, every 60 s as before.
    refetchInterval: (q) => every(tasksLive ? 5 * 60_000 : 60_000)(q),
    // Coming back to the tab is when a stale count or nav would show: read them, and so the profile's fingerprint.
    refetchOnWindowFocus: true,
  });
}

export function useLogs(filter: LogFilter) {
  const { can } = useAuth();
  // "Xem thêm" asks for more rows: the rows already read stay on screen meanwhile (Plan BF).
  return useQuery({ queryKey: qk.logs(filter), queryFn: () => api().getLogs(filter), enabled: can('logs.view'), placeholderData: (prev) => prev });
}

/**
 * Anything that changes approval state invalidates the same set: the queues,
 * the counts badge, and the caller's own debts.
 */
export function useInvalidateApprovals() {
  const qc = useQueryClient();
  // With a billId the open dialog of that khoản is read again too (Plan BV: the actions are in it).
  return (billId?: number) =>
    Promise.all([
      ...(billId ? [qc.invalidateQueries({ queryKey: qk.billDetail(billId), exact: true })] : []),
      qc.invalidateQueries({ queryKey: ['approvals'] }),
      qc.invalidateQueries({ queryKey: qk.myDebts }),
      qc.invalidateQueries({ queryKey: qk.dashboard }),
      qc.invalidateQueries({ queryKey: qk.unsettled }),
    ]);
}

export function useConfirmPayment() {
  const invalidate = useInvalidateApprovals();
  return useMutation({
    mutationFn: (billId: number) => api().confirmMyPayment(billId),
    onSuccess: (_r, billId) => invalidate(billId),
  });
}

export function useReviewPayment() {
  const invalidate = useInvalidateApprovals();
  return useMutation({
    mutationFn: (v: { billId: number; memberId: string; approve: boolean; reason?: string }) =>
      api().reviewPayment(v.billId, v.memberId, v.approve, v.reason),
    onSuccess: (_r, v) => invalidate(v.billId),
  });
}

export function useApproveBill() {
  const invalidate = useInvalidateApprovals();
  return useMutation({
    mutationFn: (billId: number) => api().approveBill(billId),
    onSuccess: (_r, billId) => invalidate(billId),
  });
}

export function useRejectBill() {
  const invalidate = useInvalidateApprovals();
  return useMutation({
    mutationFn: (v: { billId: number; reason: string }) => api().rejectBill(v.billId, v.reason),
    onSuccess: (_r, v) => invalidate(v.billId),
  });
}

export function useCreateBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Parameters<ReturnType<typeof getApi>['createBill']>[0]) => api().createBill(data),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: qk.myCreatedBills }),
        qc.invalidateQueries({ queryKey: qk.dashboard }),
        qc.invalidateQueries({ queryKey: ['approvals'] }),
      ]),
  });
}

/**
 * Keeps the stored profile's roles and permissions current.
 *
 * The server resolves access on every request, so a role change is already
 * enforced; this only brings the UI (nav, buttons) into line without making
 * the member sign out and back in.
 */
export function useMyProfile() {
  const { token } = useAuth();
  return useQuery({
    queryKey: qk.me,
    queryFn: () => api().getMyProfile(),
    enabled: Boolean(token),
    // No timer of its own (Plan AU 2): the counts poll carries a fingerprint of
    // this profile and reads it again when that changes (usePendingCounts).
  });
}

// --- Notifications ---------------------------------------------------------

/** The bell's dropdown: the latest few, read or not. Only fetched while open. */
export function useNotificationPreview(open: boolean) {
  const { token } = useAuth();
  return useQuery({
    queryKey: qk.notificationPreview,
    queryFn: () => api().listMyNotifications({ limit: 8 }),
    enabled: Boolean(token) && open,
    staleTime: 0,
  });
}

/** The full inbox, newest first, paged by id. */
export function useNotificationFeed(unreadOnly: boolean) {
  const { token } = useAuth();
  return useInfiniteQuery({
    queryKey: qk.notificationFeed(unreadOnly),
    queryFn: ({ pageParam }) => api().listMyNotifications({ unreadOnly, limit: 20, before: pageParam }),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (last) => (last.hasMore ? last.items[last.items.length - 1]?.id : undefined),
    enabled: Boolean(token),
  });
}

/** The unread count lives on the pending-counts poll, so refresh that too. */
function useInvalidateInbox() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: qk.notifications }),
      qc.invalidateQueries({ queryKey: qk.pendingCounts }),
    ]);
}

/**
 * Marking read changes nothing the page does not already know: the items are
 * marked where they are held and the server's unread count goes into the bell,
 * with no list read again (Plan AU 3; it used to reload every loaded page).
 */
export function useMarkNotificationsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: number[] | 'all') => api().markNotificationsRead(ids),
    onSuccess: ({ unread }, ids) => {
      // "Mark all" skips an announcement that asks for confirmation, as the server does.
      const now = new Date().toISOString();
      const mark = (n: AppNotification) =>
        (ids === 'all' ? !n.requiresAck : ids.includes(n.id)) && !n.read ? { ...n, read: true, readAt: now } : n;
      qc.setQueryData<NotificationPage>(qk.notificationPreview, (p) => p && { ...p, unread, items: p.items.map(mark) });
      qc.setQueriesData<InfiniteData<NotificationPage>>({ queryKey: ['notifications', 'feed'] }, (d) =>
        d && { ...d, pages: d.pages.map((pg) => ({ ...pg, unread, items: pg.items.map(mark) })) },
      );
      qc.setQueryData<PendingCounts>(qk.pendingCounts, (c) => c && { ...c, unreadNotifications: unread });
    },
  });
}

/** Who has and has not read one announcement; fetched fresh each time the list opens. */
export function useAnnouncementReceipts(id: number | null) {
  return useQuery({
    queryKey: qk.announcementReceipts(id ?? 0),
    queryFn: () => api().getAnnouncementReceipts(id!),
    enabled: id !== null,
    staleTime: 0,
  });
}

export function useAnnouncements() {
  const { can } = useAuth();
  return useQuery({
    queryKey: qk.announcements,
    queryFn: () => api().listAnnouncements(),
    enabled: can('notifications.send'),
  });
}

/** Sending one lands in the sender's own inbox too, when they are in the audience. */
export function useSendAnnouncement() {
  const qc = useQueryClient();
  const invalidateInbox = useInvalidateInbox();
  return useMutation({
    mutationFn: (data: AnnouncementInput) => api().sendAnnouncement(data),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: qk.announcements }), invalidateInbox()]),
  });
}

export function useDeleteAnnouncement() {
  const qc = useQueryClient();
  const invalidateInbox = useInvalidateInbox();
  return useMutation({
    mutationFn: (id: number) => api().deleteAnnouncement(id),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: qk.announcements }), invalidateInbox()]),
  });
}

// --- Roles ----------------------------------------------------------------

export function useRoles() {
  const { token } = useAuth();
  return useQuery({ queryKey: qk.roles, queryFn: () => api().listRoles(), enabled: Boolean(token) });
}

/** Roles show up as chips on members and drive the caller's own access. */
function useInvalidateRoles() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: qk.roles }),
      qc.invalidateQueries({ queryKey: qk.appData }),
      qc.invalidateQueries({ queryKey: qk.me }),
    ]);
}

export function useCreateRole() {
  const invalidate = useInvalidateRoles();
  return useMutation({ mutationFn: (data: RoleInput) => api().createRole(data), onSuccess: invalidate });
}

export function useUpdateRole() {
  const invalidate = useInvalidateRoles();
  return useMutation({
    mutationFn: (v: { roleId: number; data: RoleInput }) => api().updateRole(v.roleId, v.data),
    onSuccess: invalidate,
  });
}

export function useDeleteRole() {
  const invalidate = useInvalidateRoles();
  return useMutation({ mutationFn: (roleId: number) => api().deleteRole(roleId), onSuccess: invalidate });
}

export function useSetMemberRoles() {
  const invalidate = useInvalidateRoles();
  return useMutation({
    mutationFn: (v: { memberId: string; roleIds: number[] }) => api().setMemberRoles(v.memberId, v.roleIds),
    onSuccess: invalidate,
  });
}

/**
 * Members in Cài đặt (Plan AG): the calls a bulk action makes one member at a
 * time, and one refresh at the end rather than one per member.
 */
export function useMemberAdmin() {
  const qc = useQueryClient();
  return useMemo(
    () => ({
      sendResetLinks: (memberIds: string[]) => api().sendPasswordResetLinks(memberIds),
      addMembers: (rows: NewMemberInput[]) => api().addMembers(rows),
      setRoles: (memberId: string, roleIds: number[]) => api().setMemberRoles(memberId, roleIds),
      setActive: (memberId: string, active: boolean) => api().setMemberActive(memberId, active),
      setStatus: (memberId: string, status: MemberStatus) => api().setMemberStatus(memberId, status, ''),
      refresh: () =>
        Promise.all([
          qc.invalidateQueries({ queryKey: qk.appData }),
          qc.invalidateQueries({ queryKey: qk.roles }),
          qc.invalidateQueries({ queryKey: ['members'] }),
          qc.invalidateQueries({ queryKey: qk.me }),
        ]),
    }),
    [qc],
  );
}

/**
 * Ban (teams, Plan AL, teams.manage). Teams and who is in which arrive with the
 * app data, so every write reads it again; being moved never changes anyone's
 * permissions, so /me is left alone.
 */
export function useTeamAdmin() {
  const qc = useQueryClient();
  return useMemo(() => {
    const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: qk.appData }), qc.invalidateQueries({ queryKey: ['members'] })]);
    const then = async <T,>(p: Promise<T>) => {
      const out = await p;
      await refresh();
      return out;
    };
    return {
      create: (data: TeamInput) => then(api().createTeam(data)),
      update: (id: number, data: TeamInput) => then(api().updateTeam(id, data)),
      archive: (id: number, archived: boolean) => then(api().archiveTeam(id, archived)),
      remove: (id: number) => then(api().deleteTeam(id)),
      move: (memberIds: string[], teamId: number | null) => then(api().setMembersTeam(memberIds, teamId)),
    };
  }, [qc]);
}

/** Member roster changes must refresh the bootstrap payload every screen reads. */
export function useInvalidateAppData() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: qk.appData });
}

// --- Email configuration -------------------------------------------------

/** One sending account's settings (Plan CG 3): 1 the main one, 2 the backup. */
/** Every sending account in the club's order, and the next free number (Plan CL 1). */
export function useMailAccounts() {
  const { can } = useAuth();
  return useQuery({ queryKey: [...qk.mailSettings, 'accounts'], queryFn: () => api().listMailAccounts(), enabled: can('settings.manage') });
}

export function useSetMailAccountOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (order: number[]) => api().setMailAccountOrder(order),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: qk.mailSettings }), qc.invalidateQueries({ queryKey: [...qk.campaigns, 'budget'] })]),
  });
}

export function useMailSettings(account = 1) {
  const { can } = useAuth();
  return useQuery({ queryKey: [...qk.mailSettings, account], queryFn: () => api().getMailSettings(account), enabled: can('settings.manage') });
}

export function useRemoveMailAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (account: number) => api().removeMailAccount(account),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: qk.mailSettings }), qc.invalidateQueries({ queryKey: [...qk.campaigns, 'budget'] })]),
  });
}

export function useUpdateMailSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (settings: MailSettingsInput) => api().updateMailSettings(settings),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: qk.mailSettings }), qc.invalidateQueries({ queryKey: [...qk.campaigns, 'budget'] })]),
  });
}

/** Deliberately not a query: a test must only fire when someone asks for it. */
export function useSendTestEmail(account = 1) {
  return useMutation({ mutationFn: () => api().sendTestEmail(account) });
}

// --- Bill detail, edit, cancel ---------------------------------------------

export function useBillDetail(billId: number | null) {
  return useQuery({
    queryKey: qk.billDetail(billId ?? 0),
    queryFn: () => api().getBillDetail(billId as number),
    enabled: billId !== null,
  });
}

/**
 * Mail a bill's people by hand (Plan Y): resend its email (approvers) or remind
 * the unpaid (approvers, or its payer once a day). Refreshes the bill so the
 * page shows whether it can be reminded again today.
 */
export function useBillAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { billId: number; action: BillAction }) => api().triggerBillAction(v.billId, v.action),
    onSuccess: (_r, v) => Promise.all([qc.invalidateQueries({ queryKey: qk.billDetail(v.billId), exact: true }), qc.invalidateQueries({ queryKey: qk.dashboard })]),
  });
}

/** Bills whose mail this tab is sending now: a second press joins the first instead of racing it. */
const sendingMail = new Set<number>();

/**
 * Sends a bill's queued mail in rounds and shows how far it has got in one note in the corner
 * (Plan BM). It runs on its own, whatever the screen that started it does next (a dialog closed, a
 * form reset); if the tab goes away, the 5-minute job sends the rest. The note ends with how it
 * went, and the bill itself shows who got it.
 */
export function useBillMailSender() {
  const qc = useQueryClient();
  const toast = useToast();
  return useCallback(
    async (billId: number, kind: BillMailKind) => {
      if (sendingMail.has(billId)) return;
      sendingMail.add(billId);
      const note = toast.loading(`Đang gửi mail Khoản #${billId}`, 0);
      // Loaded when mail is sent, not with the app's first screen (the entry budget).
      const { nextStep, outcomeNote, progressNote, roundOf } = await import('../lib/bill-mail-progress');
      toast.update(note, { type: 'loading', ...progressNote(billId, kind, undefined) });
      let before: BillMailRound | undefined;
      let idle = 0;
      try {
        for (;;) {
          const rounds = await api().sendBillMail(billId);
          const r = roundOf(rounds, kind);
          qc.setQueryData<BillDetail>(qk.billDetail(billId), (d) => (d ? { ...d, mail: rounds } : d));
          const step = nextStep(r, before, idle);
          if (step !== 'again') {
            toast.update(note, outcomeNote(billId, kind, r, step));
            break;
          }
          idle = before && r && r.sent + r.failed + r.skipped === before.sent + before.failed + before.skipped ? idle + 1 : 0;
          before = r;
          toast.update(note, { type: 'loading', ...progressNote(billId, kind, r) });
          // Rows another run holds come back to the queue after a while: no hurry for them.
          if (idle > 0) await new Promise((done) => setTimeout(done, 3000));
        }
      } catch (e) {
        toast.update(note, { type: 'error', message: `Chưa gửi xong mail Khoản #${billId}: ${friendlyError(e)}\nHệ thống tự gửi phần còn lại trong vài phút.` });
      } finally {
        sendingMail.delete(billId);
        void qc.invalidateQueries({ queryKey: qk.billDetail(billId), exact: true });
        void qc.invalidateQueries({ queryKey: qk.myCreatedBills });
      }
    },
    [qc, toast],
  );
}

/** Each member's outstanding total (reports.view), fetched when the report is opened. */
export function useUnpaidDebtSummary(open: boolean) {
  const { can } = useAuth();
  return useQuery({ queryKey: qk.unpaidDebts, queryFn: () => api().getUnpaidDebtSummary(), enabled: open && can('reports.view') });
}

/** Editing or cancelling moves money around, so refresh everything that shows it. */
function useInvalidateBill() {
  const qc = useQueryClient();
  return (billId: number) =>
    Promise.all([
      // The bill itself, not its receipts' bytes under the same prefix: a receipt never changes (Plan AU 3).
      qc.invalidateQueries({ queryKey: qk.billDetail(billId), exact: true }),
      // Covers the unsettled list too (['me', 'bills', 'unsettled']).
      qc.invalidateQueries({ queryKey: qk.myCreatedBills }),
      qc.invalidateQueries({ queryKey: qk.myDebts }),
      qc.invalidateQueries({ queryKey: qk.dashboard }),
      qc.invalidateQueries({ queryKey: ['approvals'] }),
    ]);
}

export function useUpdateBill() {
  const invalidate = useInvalidateBill();
  return useMutation({
    mutationFn: (v: { billId: number; data: UpdateBillInput }) => api().updateBill(v.billId, v.data),
    onSuccess: (_r, v) => invalidate(v.billId),
  });
}

/** Events and projects a new bill can be linked to. */
export function useBillTags() {
  return useQuery({ queryKey: qk.billTags, queryFn: () => api().listBillTags(), staleTime: 60_000 });
}

export function useUploadBillAttachment() {
  const invalidate = useInvalidateBill();
  return useMutation({
    mutationFn: (v: { billId: number; data: UploadAttachmentInput }) => api().uploadBillAttachment(v.billId, v.data),
    onSuccess: (_r, v) => invalidate(v.billId),
  });
}

export function useDeleteBillAttachment() {
  const invalidate = useInvalidateBill();
  return useMutation({
    mutationFn: (v: { billId: number; attachmentId: number }) => api().deleteBillAttachment(v.billId, v.attachmentId),
    onSuccess: (_r, v) => invalidate(v.billId),
  });
}

/** A receipt's bytes, fetched only when shown (they are private, so never a plain URL). */
export function useBillAttachmentFile(billId: number, attachmentId: number, enabled = true) {
  return useQuery({
    queryKey: ['bills', billId, 'attachments', attachmentId],
    queryFn: () => api().getBillAttachment(billId, attachmentId),
    enabled,
    staleTime: Infinity,
  });
}

export function useMarkReimbursed() {
  const invalidate = useInvalidateBill();
  return useMutation({ mutationFn: (billId: number) => api().markReimbursed(billId), onSuccess: (_r, billId) => invalidate(billId) });
}

/** A payment back taken back within 24 hours, with a reason (Plan AR). */
export function useUndoReimbursed() {
  const invalidate = useInvalidateBill();
  return useMutation({ mutationFn: (v: { billId: number; reason: string }) => api().undoReimbursed(v.billId, v.reason), onSuccess: (_r, v) => invalidate(v.billId) });
}

/** A member's activity (yourself, or anyone for managers). Cheap to compute, fine to refetch on focus. */
export function useMemberActivity(memberId: string | undefined, period: ActivityPeriod, enabled = true) {
  return useQuery({
    queryKey: qk.memberActivity(memberId ?? '', period),
    queryFn: () => api().getMemberActivity(memberId!, period),
    enabled: Boolean(memberId) && enabled,
    staleTime: 60_000,
  });
}

export function useClubActivity(period: ActivityPeriod, enabled = true) {
  return useQuery({ queryKey: qk.clubActivity(period), queryFn: () => api().getClubActivity(period), enabled, staleTime: 60_000 });
}

/** The figures above the club table that its rows cannot give (Plan BF). */
export function useActivityOverview(period: ActivityPeriod, team: string, enabled = true) {
  return useQuery({ queryKey: qk.activityOverview(period, team), queryFn: () => api().getActivityOverview(period, team), enabled, staleTime: 60_000 });
}

/** The caller's own Ban (reports.team, Plan AL). */
export function useTeamActivity(period: ActivityPeriod, enabled = true) {
  return useQuery({ queryKey: qk.teamActivity(period), queryFn: () => api().getTeamActivity(period), enabled, staleTime: 60_000 });
}

export function useCancelBill() {
  const invalidate = useInvalidateBill();
  return useMutation({
    mutationFn: (v: { billId: number; reason: string }) => api().cancelBill(v.billId, v.reason),
    onSuccess: (_r, v) => invalidate(v.billId),
  });
}

/** Deleting a khoản for good (Plan CG, administrators): its detail leaves the cache instead of being read again (a 404). */
export function useDeleteBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { billId: number; confirm: string; reason: string }) => api().deleteBill(v.billId, v.confirm, v.reason),
    onSuccess: (_r, v) => {
      qc.removeQueries({ queryKey: qk.billDetail(v.billId), exact: true });
      return Promise.all([
        qc.invalidateQueries({ queryKey: qk.myCreatedBills }),
        qc.invalidateQueries({ queryKey: qk.myDebts }),
        qc.invalidateQueries({ queryKey: qk.dashboard }),
        qc.invalidateQueries({ queryKey: ['approvals'] }),
      ]);
    },
  });
}

// --- Articles ---------------------------------------------------------------

export function useAllPosts() {
  const { can } = useAuth();
  return useQuery({ queryKey: qk.allPosts, queryFn: () => api().listAllPosts(), enabled: can('posts.manage') });
}

// --- Generations, membership lifecycle, directory ----------------------------

export function useGenerations() {
  const { token } = useAuth();
  return useQuery({ queryKey: qk.generations, queryFn: () => api().listGenerations(), enabled: Boolean(token) });
}

export function useUpdateGeneration() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { genId: number; data: GenerationInput }) => api().updateGeneration(v.genId, v.data),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: qk.generations }), qc.invalidateQueries({ queryKey: qk.appData })]),
  });
}

export function useHandoverContext() {
  const { can } = useAuth();
  return useQuery({
    queryKey: qk.handoverContext,
    queryFn: () => api().getHandoverContext(),
    enabled: can('generations.manage'),
    // The wizard edits against this snapshot; refetching mid-edit would shuffle it.
    staleTime: Infinity,
  });
}

export function usePreviewHandover() {
  return useMutation({ mutationFn: (plan: HandoverPlan) => api().previewHandover(plan) });
}

/** A gen change touches nearly everything a member sees. */
export function useStartNewGeneration() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (plan: HandoverPlan) => api().startNewGeneration(plan),
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useSetMemberStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { memberId: string; status: MemberStatus; reason: string }) => api().setMemberStatus(v.memberId, v.status, v.reason),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: qk.appData }),
        qc.invalidateQueries({ queryKey: ['members'] }),
        qc.invalidateQueries({ queryKey: qk.roles }),
      ]),
  });
}

export function useMemberProfile(memberId: string | undefined) {
  const { token } = useAuth();
  return useQuery({
    queryKey: qk.memberProfile(memberId ?? ''),
    queryFn: () => api().getMemberProfile(memberId as string),
    enabled: Boolean(token && memberId),
  });
}

// --- Banks (admin) ---------------------------------------------------------

export function useBanksAdmin() {
  const { can } = useAuth();
  return useQuery({ queryKey: qk.banksAdmin, queryFn: () => api().listBanksAdmin(), enabled: can('settings.manage') });
}

/** The member bank form reads the list from the bootstrap payload, so refresh both. */
function useInvalidateBanks() {
  const qc = useQueryClient();
  return () => Promise.all([qc.invalidateQueries({ queryKey: qk.banksAdmin }), qc.invalidateQueries({ queryKey: qk.appData })]);
}

export function useCreateBank() {
  const invalidate = useInvalidateBanks();
  return useMutation({ mutationFn: (data: BankInput) => api().createBank(data), onSuccess: invalidate });
}

export function useUpdateBank() {
  const invalidate = useInvalidateBanks();
  return useMutation({ mutationFn: (v: { code: string; data: BankInput }) => api().updateBank(v.code, v.data), onSuccess: invalidate });
}

export function useDeleteBank() {
  const invalidate = useInvalidateBanks();
  return useMutation({ mutationFn: (code: string) => api().deleteBank(code), onSuccess: invalidate });
}

// --- Media (uploaded images) ----------------------------------------------

/** The library, the article editors' (posts.manage). */
export function useMedia(enabled = true) {
  const { can } = useAuth();
  return useQuery({ queryKey: qk.media, queryFn: () => api().listMedia(), enabled: enabled && can('posts.manage') });
}

/**
 * Uploading a picture (Plan AM): one the library already has (same bytes, so
 * the same key) is reused without a request; a new one is added to the library
 * already on screen instead of reading the whole library again.
 */
export function useUploadImage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: UploadImageInput): Promise<MediaItem> => {
      const file = data.dataBase64;
      if (file instanceof Blob) {
        const key = await mediaKeyOf(await file.arrayBuffer(), file.type).catch(() => null);
        const hit = key ? qc.getQueryData<MediaItem[]>(qk.media)?.find((m) => m.key === key) : undefined;
        if (hit) return hit;
      }
      return api().uploadImage(data);
    },
    onSuccess: (item) =>
      qc.setQueryData<MediaItem[]>(qk.media, (list) => (list ? (list.some((m) => m.id === item.id) ? list : [item, ...list]) : list)),
  });
}

export function useDeleteMedia() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api().deleteMedia(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.media }),
  });
}

/** Publishing changes what anonymous visitors see, so the public caches go too. */
function useInvalidatePosts() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: qk.allPosts }),
      qc.invalidateQueries({ queryKey: ['public'] }),
      // Which posts use an image decides whether it can be deleted.
      qc.invalidateQueries({ queryKey: qk.media }),
    ]);
}

/** One article with its body, for the editor (Plan X5). */
export function usePostForEdit(postId: string | null) {
  const { can } = useAuth();
  return useQuery({ queryKey: qk.postEdit(postId ?? ''), queryFn: () => api().getPostForEdit(postId!), enabled: postId !== null && can('posts.manage') });
}

/** Publish a draft on the hour, or cancel that (at = null), Plan Z. */
export function useSchedulePost() {
  const invalidate = useInvalidatePosts();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { postId: number; at: string | null }) => api().schedulePost(v.postId, v.at),
    onSuccess: (_r, v) => Promise.all([invalidate(), qc.invalidateQueries({ queryKey: qk.postEdit(v.postId) })]),
  });
}

/** The author's working copy on the server ('new' or a post id), read once when the editor opens. */
export function usePostDraft(postKey: string) {
  const { can } = useAuth();
  return useQuery({ queryKey: qk.postDraft(postKey), queryFn: () => api().getPostDraft(postKey), enabled: can('posts.manage'), staleTime: Infinity, gcTime: 0 });
}

export function useSavePostDraft() {
  return useMutation({ mutationFn: (v: { postKey: string; data: PostDraftData }) => api().savePostDraft(v.postKey, v.data) });
}

export function useDeletePostDraft() {
  return useMutation({ mutationFn: (postKey: string) => api().deletePostDraft(postKey) });
}

/** The bill being written, kept on the account (Plan BM): read once when the create screen opens. */
export function useBillDraft() {
  const { token } = useAuth();
  return useQuery({ queryKey: qk.billDraft, queryFn: () => api().getBillDraft(), enabled: Boolean(token), staleTime: Infinity, gcTime: 0, retry: false });
}

export function useSaveBillDraft() {
  return useMutation({ mutationFn: (data: BillDraftData) => api().saveBillDraft(data) });
}

export function useDeleteBillDraft() {
  return useMutation({ mutationFn: () => api().deleteBillDraft() });
}

export function useCreatePost() {
  const invalidate = useInvalidatePosts();
  return useMutation({ mutationFn: (data: PostInput) => api().createPost(data), onSuccess: invalidate });
}

export function useUpdatePost() {
  const invalidate = useInvalidatePosts();
  return useMutation({
    mutationFn: (v: { postId: number; data: PostInput }) => api().updatePost(v.postId, v.data),
    onSuccess: invalidate,
  });
}

export function useSetPostStatus() {
  const invalidate = useInvalidatePosts();
  return useMutation({
    mutationFn: (v: { postId: number; published: boolean }) => api().setPostStatus(v.postId, v.published),
    onSuccess: invalidate,
  });
}

export function useDeletePost() {
  const invalidate = useInvalidatePosts();
  return useMutation({ mutationFn: (postId: number) => api().deletePost(postId), onSuccess: invalidate });
}

// --- Events & QR check-in ----------------------------------------------------

export function useEvents() {
  const { can } = useAuth();
  return useQuery({ queryKey: qk.events, queryFn: () => api().listEvents(), enabled: can('events.manage') });
}

/**
 * Puts a change pushed on the live channel into the cached report (Plan AE 4.2).
 * `apply` returns null when the change cannot be placed; false tells the page to read the report again.
 */
export function useEventPush(id: string | number) {
  const qc = useQueryClient();
  return (apply: (detail: EventDetail) => EventDetail | null): boolean => {
    const current = qc.getQueryData<EventDetail>(qk.event(id));
    const next = current ? apply(current) : null;
    if (next) qc.setQueryData(qk.event(id), next);
    return Boolean(next);
  };
}

/**
 * The report. Polled every 5 s while its page is open, or every 30 s while the
 * page hears check-ins on the live channel (Plan AE 4.2); false: not polled.
 */
export function useEvent(id: string | number, pollMs: number | false = 5000) {
  return useQuery({ queryKey: qk.event(id), queryFn: () => api().getEvent(id), enabled: Boolean(id), refetchInterval: pollMs ? every(pollMs) : false });
}

export function useSaveEvent() {
  const qc = useQueryClient();
  const invalidateTasks = useInvalidateTasks();
  return useMutation({
    mutationFn: ({ id, data }: { id: number | null; data: EventInput }) =>
      id === null ? api().createEvent(data) : api().updateEvent(id, data),
    // The event's project (Plan DI D) is on the board too.
    onSuccess: (_saved, { data }) => {
      void qc.invalidateQueries({ queryKey: qk.events });
      if (data.project) invalidateTasks();
    },
  });
}

export function useDeleteEvent() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: number) => api().deleteEvent(id), onSuccess: () => qc.invalidateQueries({ queryKey: qk.events }) });
}

export function useSetAttendance(eventId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ memberId, present }: { memberId: string; present: boolean }) => api().setAttendance(eventId, memberId, present),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.events }),
  });
}

export function useCheckIn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ eventId, code }: { eventId: string | number; code: string }) => api().checkIn(eventId, code),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.myAttendance }),
  });
}

export function useMyAttendance() {
  return useQuery({ queryKey: qk.myAttendance, queryFn: () => api().getMyAttendance() });
}

/** The presentation screen's keep-alive (live=true) and its close (live=false). */
export function usePresentEvent(eventId: number) {
  return useMutation({ mutationFn: (live: boolean) => api().presentEvent(eventId, live) });
}

/** One round of an announcement's email (the dialog calls it until nothing is pending). */
export function useEmailAnnouncement() {
  return useMutation({ mutationFn: (id: number) => api().emailAnnouncement(id) });
}

// --- Tasks (Kanban) ---------------------------------------------------------

/**
 * Whether the member's live channel is up (Plan AJ 3.4, app-wide since Plan AM).
 * The polls it stands in for slow down to match: the board and an open task
 * every 2 minutes instead of 15 s, the counts every 5 minutes instead of 60 s.
 */
let tasksLive = false;
const tasksLiveListeners = new Set<() => void>();
export function setTasksLive(on: boolean): void {
  if (tasksLive === on) return;
  tasksLive = on;
  for (const l of tasksLiveListeners) l();
}
export function useTasksLive(): boolean {
  return useSyncExternalStore(
    (l) => {
      tasksLiveListeners.add(l);
      return () => tasksLiveListeners.delete(l);
    },
    () => tasksLive,
  );
}
// Without the live channel every 30 s (Plan AV; 15 s before): each changed poll is a full board read.
const taskPoll = (q: { state: { dataUpdatedAt: number } }) => every(tasksLive ? 120_000 : 30_000)(q);

/**
 * The board. Refreshed while the tab is visible (taskPoll) and when the member
 * comes back to it, so a card someone else moved shows up without a reload.
 */
/** The board's query, shared by the page and by prefetching (Plan AK 2) so both read and keep it the same way. */
function tasksQuery(qc: QueryClient, me: string) {
  return {
    queryKey: qk.tasks,
    // Send the revision we hold: an unchanged board answers with no cards, and
    // returning the same object means nothing on screen re-renders.
    queryFn: async (): Promise<TaskBoard> => {
      const held = qc.getQueryData<TaskBoard>(qk.tasks);
      const next = await api().listTasks(held?.cards ? held.rev : null);
      // The board moved on: an open task behind it is read again. The open task
      // has no poll of its own (Plan AU 2); this one already asks the same question.
      if (next.cards && held) {
        void qc.invalidateQueries({
          predicate: (q) => q.queryKey[0] === 'tasks' && typeof q.queryKey[1] === 'number' && (q.state.data as HeldDetail | undefined)?.rev !== next.rev,
        });
      }
      // Unchanged: keep the cards, take the fresh ticket for the live channel.
      return next.cards || !held ? next : { ...held, liveTicket: next.liveTicket };
    },
    // What this browser remembers (Plan AK 1) shows at once. Dated 0, so it is never "fresh"
    // (the app's 30 s staleTime would otherwise trust a board kept seconds ago) and is read again at once.
    initialData: () => (me ? readKeptBoard(me)?.data : undefined),
    initialDataUpdatedAt: 0,
  };
}

export function useTasks() {
  const { token, isAlumni, member } = useAuth();
  const qc = useQueryClient();
  return useQuery({
    ...tasksQuery(qc, member?.memberId ?? ''),
    enabled: Boolean(token) && !isAlumni,
    refetchInterval: taskPoll,
    refetchOnWindowFocus: true,
  });
}

/**
 * A project's tasks that are not on the board (Plan AV), read only when asked
 * for (or when an archived project is opened), 100 at a time. Its own key, not
 * under ['tasks']: the board's catch-ups must not reload every page read.
 */
export function useProjectHistory(projectId: number | null, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ['task-history', projectId],
    queryFn: ({ pageParam }) => api().listProjectHistory(projectId!, pageParam ?? null),
    initialPageParam: null as number | null,
    getNextPageParam: (last) => (last.hasMore ? (last.cards[last.cards.length - 1]?.id ?? null) : null),
    enabled: enabled && projectId !== null,
    staleTime: 5 * 60_000,
  });
}

export function useSaveProject() {
  const invalidate = useInvalidateTasks();
  return useMutation({
    mutationFn: ({ id, data }: { id: number | null; data: ProjectInput }) =>
      id === null ? api().createProject(data) : api().updateProject(id, data),
    onSuccess: invalidate,
  });
}

export function useDeleteProject() {
  const invalidate = useInvalidateTasks();
  return useMutation({ mutationFn: (id: number) => api().deleteProject(id), onSuccess: invalidate });
}

export function useArchiveProject() {
  const invalidate = useInvalidateTasks();
  return useMutation({
    mutationFn: ({ id, archived }: { id: number; archived: boolean }) => api().archiveProject(id, archived),
    onSuccess: invalidate,
  });
}

/** One task's query, shared by its dialog and by prefetching (Plan AK 2). */
function taskQuery(qc: QueryClient, id: number, me: string) {
  return {
    queryKey: qk.task(id),
    // Sends the board revision it holds; "unchanged" keeps what is on screen (Plan AE 3.3).
    queryFn: async (): Promise<HeldDetail> => {
      const held = qc.getQueryData<HeldDetail>(qk.task(id));
      const r = await api().getTask(id, held?.rev ?? null);
      return 'unchanged' in r ? held! : r;
    },
    // A task opened recently is remembered whole (Plan AK 1): shown at once, then read again.
    initialData: () => (me ? readKeptDetail(me, id)?.data : undefined),
    initialDataUpdatedAt: 0,
  };
}

export function useTask(id: number | null) {
  const qc = useQueryClient();
  const me = useAuth().member?.memberId ?? '';
  return useQuery({
    ...taskQuery(qc, id ?? 0, me),
    enabled: id !== null,
    // Opened from the board: its card shows at once while the rest is read (Plan AJ 2.4).
    placeholderData: () => {
      const card = qc.getQueryData<TaskBoard>(qk.tasks)?.cards?.find((c) => c.id === id);
      return card ? fromCard(card) : undefined;
    },
    // No poll of its own (Plan AU 2): the board's poll, running while a task is
    // open, reads it again when the board's revision moves (tasksQuery), and the
    // live channel applies changes to it directly.
  });
}

/**
 * Reading ahead (Plan AK 2): the board when the member points at, touches or
 * tabs to Công việc in the menu, a task when they point at or press its card.
 * Nothing is read that is still fresh (the app's 30 s staleTime), so sweeping
 * the pointer over the menu or the board costs at most one read each.
 */
export function usePrefetchTasks() {
  const qc = useQueryClient();
  const { member, isAlumni } = useAuth();
  const me = member?.memberId ?? '';
  return useMemo(
    () => ({
      board: () => {
        if (me && !isAlumni) void qc.prefetchQuery(tasksQuery(qc, me));
      },
      task: (id: number) => {
        if (me && !isAlumni) void qc.prefetchQuery(taskQuery(qc, id, me));
      },
    }),
    [qc, me, isAlumni],
  );
}

/**
 * Remembers the board and the tasks opened (Plan AK 1), a second after they
 * change, so the next visit shows them at once. Mounted by the task page.
 */
export function useKeepTasks(): void {
  const qc = useQueryClient();
  const me = useAuth().member?.memberId ?? '';
  useEffect(() => {
    if (!me) return;
    let timer = 0;
    const dirty = new Set<number | 'board'>();
    const flush = () => {
      timer = 0;
      for (const d of dirty) {
        if (d === 'board') keepBoard(me, qc.getQueryData<TaskBoard>(qk.tasks));
        else {
          const detail = qc.getQueryData<HeldDetail>(qk.task(d));
          if (detail) keepDetail(me, detail);
        }
      }
      dirty.clear();
    };
    const stop = qc.getQueryCache().subscribe((e) => {
      const key = e.query.queryKey;
      if (e.type !== 'updated' || key[0] !== qk.tasks[0]) return;
      dirty.add(key.length === 1 ? 'board' : Number(key[1]));
      if (!timer) timer = window.setTimeout(flush, 1000);
    });
    return () => {
      stop();
      if (timer) {
        window.clearTimeout(timer);
        flush();
      }
    };
  }, [qc, me]);
}

/** After a project change: the board, the open task and the nav count, read again. */
function useInvalidateTasks() {
  const qc = useQueryClient();
  return () => Promise.all([qc.invalidateQueries({ queryKey: qk.tasks }), qc.invalidateQueries({ queryKey: qk.pendingCounts })]);
}

/**
 * After a task write (Plan AJ 2.3): the change it answered goes straight into
 * the board and the open task, instead of reading the whole board again; only
 * the nav count is read. Returns true when the board had missed a change in
 * between (someone else wrote meanwhile): it is then read again.
 */
export function useApplyTaskChange() {
  const qc = useQueryClient();
  return useCallback(
    (change: TaskChange, own = true): boolean => {
      let gap = false;
      const before = change.kind === 'task' ? qc.getQueryData<TaskBoard>(qk.tasks)?.cards?.find((c) => c.id === change.task.id) : undefined;
      qc.setQueryData<TaskBoard>(qk.tasks, (b) => {
        if (!b) return b;
        const r = applyToBoard(b, change);
        gap = r.gap;
        return r.board;
      });
      const id = change.kind === 'task' ? change.task.id : change.taskId;
      const held = qc.getQueryData<HeldDetail>(qk.task(id));
      if (held) {
        const next = applyToDetail(held, change);
        // Deleted: kept, marked, so an open dialog says so instead of reading it again.
        qc.setQueryData<HeldDetail>(qk.task(id), next ?? { ...held, deleted: true });
      }
      // A deleted task leaves any older pages read on request (Plan AV) as well.
      if (change.kind === 'deleted') {
        qc.setQueriesData<InfiniteData<TaskHistoryPage>>({ queryKey: ['task-history'] }, (d) =>
          d && { ...d, pages: d.pages.map((pg) => ({ ...pg, cards: pg.cards.filter((c) => c.id !== change.taskId) })) },
        );
      }
      // A missed change: the board and any open task are read again (one read, however many gaps arrive together).
      if (gap) void qc.invalidateQueries({ queryKey: qk.tasks }, { cancelRefetch: false });
      // Someone else's change leaves the nav count to its own 60 s poll: 40 open boards must not all ask at once.
      // One's own counts only when it can have moved (Plan AU 3): a task made or deleted, or its
      // status or people changed. A comment or a new title cannot change "tasks for me".
      if (own && countsMayMove(change, before)) void qc.invalidateQueries({ queryKey: qk.pendingCounts });
      return gap;
    },
    [qc],
  );
}

/**
 * What the board's live channel says, applied (Plan AJ 3.4): a change goes in
 * like one's own answer; a refresh reads the board again if it is behind.
 * `catchUp` reads the board and any open task again, for a socket that
 * dropped or has just opened.
 */
export function useTaskLiveHandlers() {
  const qc = useQueryClient();
  const apply = useApplyTaskChange();
  const catchUp = useCallback(() => void qc.invalidateQueries({ queryKey: qk.tasks }, { cancelRefetch: false }), [qc]);
  const message = useCallback(
    (m: TaskLiveMessage) => {
      if (m.kind !== 'refresh') apply(m, false);
      else if (refreshNeeded(qc.getQueryData<TaskBoard>(qk.tasks), m.rev)) catchUp();
    },
    [qc, apply, catchUp],
  );
  return { message, catchUp };
}

export function useSaveTask() {
  const apply = useApplyTaskChange();
  return useMutation({
    // A new task goes into a project; an existing one stays in its own.
    mutationFn: ({ id, projectId, data }: { id: number | null; projectId: number; data: TaskInput }) =>
      id === null ? api().createTask(projectId, data) : api().updateTask(id, data),
    onSuccess: (change) => void apply(change),
  });
}

/**
 * The card leaves the board at once (Plan AJ 2.2); refused, it comes back and
 * the board is read again. `on` reports the outcome even after the dialog that
 * asked has closed (a call's own callbacks would not run once it unmounts).
 */
export function useDeleteTask(on: { done?: () => void; failed?: (e: unknown) => void } = {}) {
  const qc = useQueryClient();
  const invalidate = useInvalidateTasks();
  const apply = useApplyTaskChange();
  return useMutation({
    mutationFn: (id: number) => api().deleteTask(id),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: qk.tasks, exact: true });
      const card = qc.getQueryData<TaskBoard>(qk.tasks)?.cards?.find((c) => c.id === id);
      qc.setQueryData<TaskBoard>(qk.tasks, (b) => (b?.cards ? { ...b, cards: b.cards.filter((c) => c.id !== id) } : b));
      return { card };
    },
    onSuccess: (change) => {
      apply(change);
      on.done?.();
    },
    onError: (e, id, ctx) => {
      on.failed?.(e);
      const card = ctx?.card;
      if (card) qc.setQueryData<TaskBoard>(qk.tasks, (b) => (b?.cards && !b.cards.some((c) => c.id === id) ? { ...b, cards: [card, ...b.cards] } : b));
      void invalidate();
    },
  });
}

/** Moves the card at once (a drop should not wait for the network) and puts it back if the server refuses. */
export function useMoveTask() {
  const qc = useQueryClient();
  const invalidate = useInvalidateTasks();
  const apply = useApplyTaskChange();
  // The card and the open task show the new column at once; only this task is touched, so a
  // refusal puts back just its column and nothing else that changed meanwhile.
  const setStatus = (id: number, status: TaskMove['to']) => {
    qc.setQueryData<TaskBoard>(qk.tasks, (b) => (b?.cards ? { ...b, cards: b.cards.map((c) => (c.id === id ? { ...c, status } : c)) } : b));
    qc.setQueryData<HeldDetail>(qk.task(id), (d) => (d ? { ...d, task: { ...d.task, status } } : d));
  };
  return useMutation({
    mutationFn: ({ id, move }: { id: number; move: TaskMove }) => api().moveTask(id, move),
    onMutate: async ({ id, move }) => {
      await Promise.all([qc.cancelQueries({ queryKey: qk.tasks, exact: true }), qc.cancelQueries({ queryKey: qk.task(id), exact: true })]);
      setStatus(id, move.to);
    },
    onSuccess: (change) => void apply(change),
    // Refused (someone moved it first, a rule): back where it was, and the board read again.
    onError: (_e, { id, move }) => {
      setStatus(id, move.from);
      void invalidate();
    },
  });
}

/** Nhận việc (Plan DE A): the answer goes into the board and the open task like any other change. */
export function useClaimTask() {
  const apply = useApplyTaskChange();
  return useMutation({
    mutationFn: (id: number) => api().claimTask(id),
    onSuccess: (change) => void apply(change),
  });
}

/** Its writer edits a comment (within five minutes) or deletes it (Plan DE B); the answer goes in like any change. */
export function useEditTaskComment() {
  const apply = useApplyTaskChange();
  return useMutation({
    mutationFn: ({ id, activityId, body }: { id: number; activityId: number; body: string }) => api().editTaskComment(id, activityId, body),
    onSuccess: (change) => void apply(change),
  });
}

export function useDeleteTaskComment() {
  const apply = useApplyTaskChange();
  return useMutation({
    mutationFn: ({ id, activityId }: { id: number; activityId: number }) => api().deleteTaskComment(id, activityId),
    onSuccess: (change) => void apply(change),
  });
}

export function useCommentTask() {
  const apply = useApplyTaskChange();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: string }) => api().commentTask(id, body),
    onSuccess: (change) => void apply(change),
  });
}

// --- Documents (Plan S) ---

export function useDocs(q: string) {
  return useQuery({ queryKey: qk.docs(q), queryFn: () => api().listDocs(q), staleTime: 60_000, placeholderData: (prev) => prev });
}

export function useDoc(slug: string | undefined) {
  return useQuery({ queryKey: qk.doc(slug ?? ''), queryFn: () => api().getDoc(slug!), enabled: Boolean(slug), staleTime: 60_000, retry: false });
}

function useInvalidateDocs() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['docs'] });
}

export function useSaveDoc() {
  const invalidate = useInvalidateDocs();
  return useMutation({
    mutationFn: ({ id, data }: { id: number | null; data: DocInput }) => (id ? api().updateDoc(id, data) : api().createDoc(data)),
    onSuccess: invalidate,
  });
}

export function useDeleteDoc() {
  const invalidate = useInvalidateDocs();
  return useMutation({ mutationFn: (id: number) => api().deleteDoc(id), onSuccess: invalidate });
}

/** Cá nhân's "Sắp tới" (Plan BF): the caller's own next events and tasks due. */
export function useMyUpcoming(enabled = true) {
  return useQuery({ queryKey: qk.myUpcoming, queryFn: () => api().getMyUpcoming(), enabled, staleTime: 60_000 });
}

/** Cá nhân's month calendar (Plan DI E): the caller's own events and task deadlines in one month. */
export function useMyCalendar(month: string, enabled = true) {
  return useQuery({ queryKey: qk.myCalendar(month), queryFn: () => api().getMyCalendar(month), enabled, staleTime: 60_000, placeholderData: keepPreviousData });
}

// --- One-time grants (Plan DG C) ---

export function useTempGrants() {
  return useQuery({ queryKey: qk.tempGrants, queryFn: () => getApi().listTempGrants(), staleTime: 30_000 });
}

export function useGrantTemp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ memberId, kind }: { memberId: string; kind: TempGrantKind }) => getApi().grantTemp(memberId, kind),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.tempGrants }),
  });
}

export function useRevokeTemp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => getApi().revokeTemp(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.tempGrants }),
  });
}
