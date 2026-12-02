import { useQuery } from '@tanstack/react-query';
import { getApi } from '../api';
import { useAuth } from '../contexts/auth';
import { qk } from './keys';

/**
 * Keeps the session profile's roles and permissions current.
 *
 * The server resolves access on every request, so a role change is already
 * enforced; this only brings the UI (nav, buttons) into line without making
 * the member sign out and back in.
 */
export function useMyProfile() {
  const { token } = useAuth();
  return useQuery({
    queryKey: qk.me,
    queryFn: () => getApi().getMyProfile(),
    enabled: Boolean(token),
    refetchOnWindowFocus: true,
    // No timer of its own (Plan AU 2): the counts poll carries a fingerprint of
    // this profile and reads it again when that changes (usePendingCounts).
  });
}
