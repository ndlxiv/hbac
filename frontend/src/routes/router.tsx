import type { Permission } from '@hbac/contract';
import { lazy, Suspense } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { AppLayout } from '../AppLayout';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { Approvals } from '../pages/approvals/Approvals';
import { LoginScreen } from '../pages/auth/LoginScreen';
import { CreateBill } from '../pages/bills/CreateBill';
import { MemberDirectory } from '../pages/members/MemberDirectory';
import { MemberProfilePage } from '../pages/members/MemberProfilePage';
import { Logs } from '../pages/logs/Logs';
import { Portal } from '../pages/portal/Portal';
import { NotificationsPage } from '../pages/notifications/NotificationsPage';
import { SettingsTab } from '../pages/settings/SettingsTab';
import { CompetitionPage } from '../public/CompetitionPage';
import { LandingPage } from '../public/LandingPage';
import { NewsListPage } from '../public/NewsListPage';
import { PublicLayout } from '../public/PublicLayout';
import { paths, publicPaths } from './paths';
import { RequireMember, RequirePermission } from './RequirePermission';
import { RequireAuth } from './RequireAuth';
import { UnknownPath } from './UnknownPath';

/** The only screen pulling in Recharts (~150 kB gzipped); loaded on demand. */
const Dashboard = lazy(() =>
  import('../pages/dashboard/Dashboard').then((m) => ({ default: m.Dashboard })),
);
const SiteContentPage = lazy(() =>
  import('../pages/site-content/SiteContentPage').then((m) => ({ default: m.SiteContentPage })),
);
const GenerationsPage = lazy(() =>
  import('../pages/generations/GenerationsPage').then((m) => ({ default: m.GenerationsPage })),
);
const HandoverWizard = lazy(() =>
  import('../pages/generations/HandoverWizard').then((m) => ({ default: m.HandoverWizard })),
);
const PostsAdmin = lazy(() =>
  import('../pages/posts/PostsAdmin').then((m) => ({ default: m.PostsAdmin })),
);
/** Renders Markdown, so it carries the markdown chunk. Lazy keeps that off
 *  the landing page, which is where most visitors arrive. */
const NewsDetailPage = lazy(() =>
  import('../public/NewsDetailPage').then((m) => ({ default: m.NewsDetailPage })),
);

const guard = (node: React.ReactNode) => <ErrorBoundary>{node}</ErrorBoundary>;
const needs = (permission: Permission, node: React.ReactNode) =>
  guard(<RequirePermission permission={permission}>{node}</RequirePermission>);

function Loading() {
  return (
    <div className="space-y-4">
      {[...Array(3)].map((_, i) => (
        <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-200 dark:bg-navy-800" />
      ))}
    </div>
  );
}

export const router = createBrowserRouter([
  /**
   * Public site. No auth anywhere in this branch — a visitor reading the news
   * has no account, and must never be shown a login wall for doing so.
   */
  {
    path: '/',
    element: <PublicLayout />,
    children: [
      { index: true, element: guard(<LandingPage />) },
      { path: publicPaths.news.slice(1), element: guard(<NewsListPage />) },
      {
        path: publicPaths.newsDetail.slice(1),
        element: guard(<Suspense fallback={<Loading />}><NewsDetailPage /></Suspense>),
      },
      { path: publicPaths.competition.slice(1), element: guard(<CompetitionPage />) },
    ],
  },

  // The login screen stands alone: it has its own full-page layout and belongs
  // to neither the public shell nor the member shell.
  { path: publicPaths.login.slice(1), element: guard(<LoginScreen />) },

  /**
   * Member area. RequireAuth wraps the whole branch, so a signed-out visitor
   * is redirected once at the top rather than by each screen.
   */
  {
    path: '/',
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    children: [
      { path: paths.portal.slice(1), element: guard(<Portal />) },
      { path: paths.create.slice(1), element: guard(<RequireMember><CreateBill /></RequireMember>) },
      { path: paths.members.slice(1), element: guard(<MemberDirectory />) },
      { path: paths.memberProfile.slice(1), element: guard(<MemberProfilePage />) },
      { path: paths.approvals.slice(1), element: guard(<Approvals />) },
      { path: paths.settings.slice(1), element: guard(<SettingsTab />) },
      { path: paths.notifications.slice(1), element: guard(<NotificationsPage />) },
      {
        path: paths.dashboard.slice(1),
        element: needs('reports.view', <Suspense fallback={<Loading />}><Dashboard /></Suspense>),
      },
      {
        path: paths.posts.slice(1),
        element: needs('posts.manage', <Suspense fallback={<Loading />}><PostsAdmin /></Suspense>),
      },
      { path: paths.logs.slice(1), element: needs('logs.view', <Logs />) },
      {
        path: paths.generations.slice(1),
        element: needs('generations.manage', <Suspense fallback={<Loading />}><GenerationsPage /></Suspense>),
      },
      {
        path: paths.handover.slice(1),
        element: needs('generations.manage', <Suspense fallback={<Loading />}><HandoverWizard /></Suspense>),
      },
      {
        path: paths.siteContent.slice(1),
        element: needs('site.manage', <Suspense fallback={<Loading />}><SiteContentPage /></Suspense>),
      },
    ],
  },

  // Old Vietnamese paths reached by in-app navigation map to their new
  // names; anything else unknown goes to the landing page, not a dead end.
  { path: '*', element: <UnknownPath /> },
]);
