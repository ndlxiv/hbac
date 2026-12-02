import { homeProjectsQuery } from '../services/home-queries';
import type { QueryClient } from '@tanstack/react-query';
import { approvalsCountQuery, approvalsQueryFor, billsSection, legacyApprovalsParams } from './bills-sections';
import { tasksQuery } from '../services/queries';
import {
  allPostsQuery, campaignsQuery, clubBillsQuery, mailBudgetQuery, myApprovalsQuery, myCreatedBillsQuery, myDebtsQuery,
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
    case '/home':
      return who.isAlumni || params.has('bill') || params.get('focus') === 'payments' ? [] : [plain(homeProjectsQuery())];
    case '/posts':
      return [...(can('posts.manage') ? [plain(allPostsQuery())] : []), plain(tempGrantsQuery())];
    case '/mail': {
      // Only the tab in view (Plan DL 6); the others read when opened. A member without mail.campaigns sees campaigns only.
      const tab = params.get('tab');
      if (can('mail.campaigns') && tab && tab !== 'campaigns') return [];
      return [plain(campaignsQuery()), ...(can('mail.campaigns') ? [plain(mailBudgetQuery())] : [])];
    }
    case '/approvals':
      return screenPrefetch('/bills', legacyApprovalsParams(params).toString(), who, qc);
    case '/bills': {
      const section = billsSection(params);
      if (section === 'payments') return [plain(myDebtsQuery())];
      if (section === 'work') {
        const main = approvalsQueryFor(params);
        return [plain(myApprovalsQuery(main)), ...(main.view === 'done' ? [plain(myApprovalsQuery(approvalsCountQuery))] : [])];
      }
      return params.get('scope') === 'club' && can('bills.viewAll')
        ? [plain(clubBillsQuery())]
        : [plain(myCreatedBillsQuery()), plain(myDebtsQuery())];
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
