import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppLayout } from '../AppLayout';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { Approvals } from '../pages/approvals/Approvals';
import { CreateBill } from '../pages/bills/CreateBill';
import { Dashboard } from '../pages/dashboard/Dashboard';
import { Logs } from '../pages/logs/Logs';
import { Portal } from '../pages/portal/Portal';
import { SettingsTab } from '../pages/settings/SettingsTab';
import { paths } from './paths';
import { RequireAdmin } from './RequireAdmin';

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
      { path: paths.dashboard.slice(1), element: adminOnly(<Dashboard />) },
      { path: paths.logs.slice(1), element: adminOnly(<Logs />) },
      // Unknown paths land on the portal rather than a 404 the user can do
      // nothing with.
      { path: '*', element: <Navigate to={paths.portal} replace /> },
    ],
  },
]);
