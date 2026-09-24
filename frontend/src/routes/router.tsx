import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppLayout } from '../AppLayout';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { Approvals } from '../pages/approvals/Approvals';
import { CreateBill } from '../pages/bills/CreateBill';
import { Logs } from '../pages/logs/Logs';
import { Portal } from '../pages/portal/Portal';
import { SettingsTab } from '../pages/settings/SettingsTab';
import { paths } from './paths';
import { RequireAdmin } from './RequireAdmin';

/**
 * The Dashboard is the only screen that pulls in Recharts (~390 kB with its
 * d3 dependencies). Loading it lazily keeps that weight off every member's
 * first paint — they can never reach this route anyway.
 */
const Dashboard = lazy(() =>
  import('../pages/dashboard/Dashboard').then((m) => ({ default: m.Dashboard })),
);

/** Matches the chart cards' footprint, so the swap does not jump the layout. */
function ChartsFallback() {
  return (
    <div className="animate-pulse space-y-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="h-20 rounded-2xl bg-slate-200 dark:bg-navy-800" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-[340px] rounded-2xl bg-slate-200 dark:bg-navy-800" />
        <div className="h-[340px] rounded-2xl bg-slate-200 dark:bg-navy-800" />
      </div>
    </div>
  );
}

/**
 * Wraps each screen so one crashing page cannot white-out the app, and so the
 * boundary resets when the user navigates away.
 */
const guard = (node: React.ReactNode) => <ErrorBoundary>{node}</ErrorBoundary>;
const adminOnly = (node: React.ReactNode) => guard(<RequireAdmin>{node}</RequireAdmin>);

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <Navigate to={paths.portal} replace /> },
      { path: paths.portal.slice(1), element: guard(<Portal />) },
      { path: paths.create.slice(1), element: guard(<CreateBill />) },
      { path: paths.approvals.slice(1), element: guard(<Approvals />) },
      { path: paths.settings.slice(1), element: guard(<SettingsTab />) },
      {
        path: paths.dashboard.slice(1),
        element: adminOnly(
          <Suspense fallback={<ChartsFallback />}>
            <Dashboard />
          </Suspense>,
        ),
      },
      { path: paths.logs.slice(1), element: adminOnly(<Logs />) },
      // Unknown paths land on the portal rather than a 404 the user can do
      // nothing with.
      { path: '*', element: <Navigate to={paths.portal} replace /> },
    ],
  },
]);
