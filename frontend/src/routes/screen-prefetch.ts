import { homeProjectsQuery } from '../services/home-queries';
import type { QueryClient } from '@tanstack/react-query';
import type { MyApprovalsQuery } from '@hbac/contract';
import { isApprovalTab } from '../pages/approvals/approval-tabs';
import { tasksQuery } from '../services/queries';
import {
  allPostsQuery, APPROVALS_SHOWN, campaignsQuery, mailBudgetQuery, myApprovalsQuery, myCreatedBillsQuery, myDebtsQuery,
  notificationFeedQuery, tempGrantsQuery,
} from '../services/screen-queries';

/**
 * Plan DL 4: a screen opened straight from a link (a mail, a bookmark, F5) has its data requested as soon as the
 * app shell mounts, in parallel with the screen's own chunk, instead of after it. The options come from
 * services/screen-queries.ts, the same the screen's hooks use, so the screen finds the answer (or the request in
 * flight) under the same key and asks nothing more. Only what the member may read is requested.
 */
export interface PrefetchWho {
  me: string;
  isAlumni: boolean;
  can: (permission: string) => boolean;
}

interface Plain {
  queryKey: readonly unknown[];
  queryFn: () => Promise<unknown>;
  staleTime?: number;
}

export type PrefetchJob = { kind: 'query'; options: Plain } | { kind: 'infinite'; options: ReturnType<typeof notificationFeedQuery> };

const plain = (options: Plain): PrefetchJob => ({ kind: 'query', options });

/** The first reads of the screen at this address, none for any other. */
export function screenPrefetch(pathname: string, search: string, who: PrefetchWho, qc: QueryClient): PrefetchJob[] {
  const params = new URLSearchParams(search);
  const { can } = who;
  switch (pathname.replace(/\/+$/, '') || '/') {
    case '/portal':
      return who.isAlumni || params.has('bill') || params.get('focus') === 'payments' ? [] : [plain(homeProjectsQuery())];
    case '/posts':
      return [...(can('posts.manage') ? [plain(allPostsQuery())] : []), plain(tempGrantsQuery())];
    case '/mail': {
      // Only the tab in view (Plan DL 6); the others read when opened. A member without mail.campaigns sees campaigns only.
      const tab = params.get('tab');
      if (can('mail.campaigns') && tab && tab !== 'campaigns') return [];
      return [plain(campaignsQuery()), ...(can('mail.campaigns') ? [plain(mailBudgetQuery())] : [])];
    }
    case '/bills':
      return params.get('payment') === '1' ? [plain(myDebtsQuery())] : [plain(myCreatedBillsQuery()), plain(myDebtsQuery())];
    case '/approvals': {
      const tab = params.get('tab');
      // An address from an old mail: the screen redirects it first.
      if (tab !== null && !isApprovalTab(tab)) return [];
      const view = tab === 'done' ? 'done' : 'todo';
      const chip = params.get('chip');
      const search = (params.get('q') ?? '').trim();
      const main = { view, ...(view === 'done' && chip ? { chip } : {}), ...(search ? { search } : {}), pageSize: APPROVALS_SHOWN } as MyApprovalsQuery;
      const todo: MyApprovalsQuery = { view: 'todo', pageSize: 1 };
      return [plain(myApprovalsQuery(main)), plain(myApprovalsQuery(todo))];
    }
    case '/tasks':
      return who.me && !who.isAlumni ? [plain(tasksQuery(qc, who.me))] : [];
    case '/notifications': {
      const tab = params.get('tab');
      if (tab && tab !== 'inbox') return [];
      const f = params.get('filter');
      return [{ kind: 'infinite', options: notificationFeedQuery(f === 'unread' || f === 'ack') }];
    }
    default:
      return [];
  }
}

/** Starts the jobs; a failure is the screen's to show when it asks again. */
export function runPrefetch(qc: QueryClient, jobs: PrefetchJob[]): void {
  for (const job of jobs) {
    if (job.kind === 'infinite') void qc.prefetchInfiniteQuery(job.options).catch(() => undefined);
    else void qc.prefetchQuery(job.options).catch(() => undefined);
  }
}
