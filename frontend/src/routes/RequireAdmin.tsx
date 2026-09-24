import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/auth';
import { paths } from './paths';

/**
 * Client-side role guard.
 *
 * Convenience, not security: every admin endpoint is enforced server-side, and
 * a member who types /dashboard gets a 403 from the API regardless. This just
 * sends them somewhere useful instead of showing an error screen.
 */
export function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { isAdmin } = useAuth();
  if (!isAdmin) return <Navigate to={paths.portal} replace />;
  return <>{children}</>;
}
