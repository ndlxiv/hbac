import { ERROR_MESSAGES, errorCodeOf } from '@hbac/contract';
import { useCallback } from 'react';
import { useAuth } from '../contexts/auth';
import { useToast } from '../contexts/toast';

/**
 * Shared failure handler for authenticated calls.
 *
 * Expired or invalid token -> log the user out (the session is genuinely gone).
 * Forbidden -> toast only; they are signed in, just not allowed.
 *
 * Returns true when it handled the error, so callers can `if (guard(e)) return;`
 * before falling back to their own message.
 */
export function useAuthGuard(): (e: unknown) => boolean {
  const auth = useAuth();
  const toast = useToast();

  return useCallback(
    (e: unknown) => {
      const code = errorCodeOf(e);
      if (code === 'AUTH_EXPIRED' || code === 'AUTH_INVALID' || code === 'ACCOUNT_INACTIVE') {
        toast.error(ERROR_MESSAGES[code]);
        auth.logout();
        return true;
      }
      if (code === 'AUTH_FORBIDDEN') {
        toast.error(ERROR_MESSAGES[code]);
        return true;
      }
      return false;
    },
    [auth, toast],
  );
}
