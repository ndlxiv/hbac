import type { LogFilter, MailSettingsInput, PostInput, UpdateBillInput } from '@hbac/contract';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getApi } from '../api';
import { useAuth } from '../contexts/auth';
import { qk } from './keys';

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
  const { token } = useAuth();
  return useQuery({
    queryKey: qk.appData,
    queryFn: () => api().getData(),
    enabled: Boolean(token),
    // Members, banks and settings change rarely; refetching on every mount
    // just adds latency to tab switches.
    staleTime: 5 * 60 * 1000,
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

export function useMyCreatedBills() {
  const { token } = useAuth();
  return useQuery({ queryKey: qk.myCreatedBills, queryFn: () => api().getMyCreatedBills(), enabled: Boolean(token) });
}

export function useDashboard() {
  const { isAdmin } = useAuth();
  return useQuery({ queryKey: qk.dashboard, queryFn: () => api().getDashboardData(), enabled: isAdmin });
}

export function usePendingBills() {
  const { isAdmin } = useAuth();
  return useQuery({ queryKey: qk.pendingBills, queryFn: () => api().getPendingBills(), enabled: isAdmin });
}

/**
 * Payments this member can actually act on: the ones on bills they paid for.
 *
 * The same for an admin as for anyone else — approving means asserting the
 * money reached your own account, which only the payer can know.
 */
export function usePendingPayments() {
  const { token } = useAuth();
  return useQuery({
    queryKey: qk.pendingPayments('mine'),
    queryFn: () => api().getPendingPaymentsForOwner(),
    enabled: Boolean(token),
  });
}

/**
 * Club-wide pending payments, for admin oversight only. Read-only: an admin
 * can see a payment is stuck but cannot confirm it on the payer's behalf.
 */
export function useAllPendingPayments() {
  const { isAdmin } = useAuth();
  return useQuery({
    queryKey: qk.pendingPayments('all'),
    queryFn: () => api().getAllPendingPayments(),
    enabled: isAdmin,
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
    onSuccess: invalidate,
  });
}

export function usePendingCounts() {
  const { token } = useAuth();
  return useQuery({
    queryKey: qk.pendingCounts,
    queryFn: () => api().getPendingCounts(),
    enabled: Boolean(token),
    // Drives the nav dot, so it should not go stale while the app is open.
    refetchInterval: 60_000,
  });
}

export function useLogs(filter: LogFilter) {
  const { isAdmin } = useAuth();
  return useQuery({ queryKey: qk.logs(filter), queryFn: () => api().getLogs(filter), enabled: isAdmin });
}

export function useUnpaidSummary(enabled: boolean) {
  return useQuery({ queryKey: qk.unpaidSummary, queryFn: () => api().getUnpaidDebtSummary(), enabled });
}

/**
 * Anything that changes approval state invalidates the same set: the queues,
 * the counts badge, and the caller's own debts.
 */
export function useInvalidateApprovals() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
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
    onSuccess: invalidate,
  });
}

export function useReviewPayment() {
  const invalidate = useInvalidateApprovals();
  return useMutation({
    mutationFn: (v: { billId: number; memberId: string; approve: boolean }) =>
      api().reviewPayment(v.billId, v.memberId, v.approve),
    onSuccess: invalidate,
  });
}

export function useApproveBill() {
  const invalidate = useInvalidateApprovals();
  return useMutation({
    mutationFn: (billId: number) => api().approveBill(billId),
    onSuccess: invalidate,
  });
}

export function useRejectBill() {
  const invalidate = useInvalidateApprovals();
  return useMutation({
    mutationFn: (v: { billId: number; reason: string }) => api().rejectBill(v.billId, v.reason),
    onSuccess: invalidate,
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

/** Member roster changes must refresh the bootstrap payload every screen reads. */
export function useInvalidateAppData() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: qk.appData });
}

// --- Email configuration (admin) -------------------------------------------

export function useMailSettings() {
  const { isAdmin } = useAuth();
  return useQuery({ queryKey: qk.mailSettings, queryFn: () => api().getMailSettings(), enabled: isAdmin });
}

export function useUpdateMailSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (settings: MailSettingsInput) => api().updateMailSettings(settings),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.mailSettings }),
  });
}

/** Deliberately not a query: a test must only fire when someone asks for it. */
export function useSendTestEmail() {
  return useMutation({ mutationFn: () => api().sendTestEmail() });
}

// --- Bill detail, edit, cancel ---------------------------------------------

export function useBillDetail(billId: number | null) {
  return useQuery({
    queryKey: qk.billDetail(billId ?? 0),
    queryFn: () => api().getBillDetail(billId as number),
    enabled: billId !== null,
  });
}

/** Editing or cancelling moves money around, so refresh everything that shows it. */
function useInvalidateBill() {
  const qc = useQueryClient();
  return (billId: number) =>
    Promise.all([
      qc.invalidateQueries({ queryKey: qk.billDetail(billId) }),
      qc.invalidateQueries({ queryKey: qk.myCreatedBills }),
      qc.invalidateQueries({ queryKey: qk.myDebts }),
      qc.invalidateQueries({ queryKey: qk.dashboard }),
      qc.invalidateQueries({ queryKey: qk.unsettled }),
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

export function useCancelBill() {
  const invalidate = useInvalidateBill();
  return useMutation({
    mutationFn: (v: { billId: number; reason: string }) => api().cancelBill(v.billId, v.reason),
    onSuccess: (_r, v) => invalidate(v.billId),
  });
}

// --- Articles (admin) ------------------------------------------------------

export function useAllPosts() {
  const { isAdmin } = useAuth();
  return useQuery({ queryKey: qk.allPosts, queryFn: () => api().listAllPosts(), enabled: isAdmin });
}

/** Publishing changes what anonymous visitors see, so the public caches go too. */
function useInvalidatePosts() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: qk.allPosts }),
      qc.invalidateQueries({ queryKey: ['public'] }),
    ]);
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
