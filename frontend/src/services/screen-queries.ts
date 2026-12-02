import type { MyApprovalsQuery } from '@hbac/contract';
import { getApi } from '../api';
import { qk } from './keys';

/**
 * The first reads of the screens opened straight from a link (Plan DL 4). The screen's hook and the app shell's
 * prefetch (routes/screen-prefetch.ts) both take their options from here, so they share one query key and one
 * request: the data starts travelling while the screen's own chunk is still downloading.
 */
const api = () => getApi();

/** Approvals shows at most this many rows of a tab (the server answers no more). */
export const APPROVALS_SHOWN = 100;

export const allPostsQuery = () => ({ queryKey: qk.allPosts, queryFn: () => api().listAllPosts() });

export const tempGrantsQuery = () => ({ queryKey: qk.tempGrants, queryFn: () => api().listTempGrants(), staleTime: 30_000 });

export const myCreatedBillsQuery = () => ({ queryKey: qk.myCreatedBills, queryFn: () => api().getMyCreatedBills() });

export const clubBillsQuery = () => ({ queryKey: qk.clubBills, queryFn: () => api().getClubBills() });
export const myDebtsQuery = () => ({ queryKey: qk.myDebts, queryFn: () => api().getMyOutstandingPayments() });

export const myApprovalsQuery = (query: MyApprovalsQuery) => ({ queryKey: qk.myApprovals(query), queryFn: () => api().getMyApprovals(query) });

export const notificationFeedQuery = (unreadOnly: boolean) => ({
  queryKey: qk.notificationFeed(unreadOnly),
  queryFn: ({ pageParam }: { pageParam: number | undefined }) => api().listMyNotifications({ unreadOnly, limit: 20, before: pageParam }),
  initialPageParam: undefined as number | undefined,
});

export const campaignsQuery = () => ({ queryKey: qk.campaigns, queryFn: () => api().listCampaigns() });

export const mailTemplatesQuery = () => ({ queryKey: qk.mailTemplates, queryFn: () => api().listMailTemplates(), staleTime: 5 * 60_000 });

export const mailFormsQuery = () => ({ queryKey: qk.mailForms, queryFn: () => api().listMailForms() });

export const mailThreadsQuery = (archived = false) => ({ queryKey: [...qk.campaigns, 'threads', { archived }] as const, queryFn: () => api().listMailThreads(archived || undefined) });

export const mailBudgetQuery = () => ({ queryKey: [...qk.campaigns, 'budget'] as const, queryFn: () => api().getMailBudget(), staleTime: 60_000 });
