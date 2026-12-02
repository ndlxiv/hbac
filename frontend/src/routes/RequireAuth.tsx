import { Navigate, useLocation } from 'react-router-dom';
import { friendlyError } from '@hbac/contract';
import { useLayoutEffect } from 'react';
import { AppSkeleton } from '../components/AppSkeleton';
import { ErrorState } from '../components/ui/StatePanel';
import { useAuth } from '../contexts/auth';
import { useMyProfile } from '../services/profile-query';
import { publicPaths } from './paths';

/**
 * Gate for the member area.
 *
 * Previously the app layout rendered the login screen in place whenever there
 * was no token. That stopped working once public pages existed: a visitor
 * reading the news has no token and must not be shown a login form.
 *
 * The attempted path is carried in `state` so signing in returns the visitor
 * to where they were going rather than dumping them on the portal.
 */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { token, member, setMember } = useAuth();
  const location = useLocation();
  const profile = useMyProfile();
  const fresh = profile.data;

  useLayoutEffect(() => {
    if (fresh) setMember(fresh);
  }, [fresh, setMember]);

  if (!token) {
    return <Navigate to={publicPaths.login} replace state={{ from: location.pathname + location.search }} />;
  }
  if (!member) {
    return profile.isError
      ? <ErrorState detail={friendlyError(profile.error)} retry={() => void profile.refetch()} />
      : <AppSkeleton />;
  }
  return <>{children}</>;
}
