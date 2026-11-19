import { ERROR_MESSAGES, errorCodeOf } from '@hbac/contract';
import { useCallback } from 'react';
import { useToast } from '../contexts/toast';
import { reportSessionLost } from '../lib/session-lost';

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
  const toast = useToast();

  return useCallback(
    (e: unknown) => {
      // The session's end goes through the one signal the auth provider hears (Plan CE 1): one toast, one sign-out,
      // however many requests failed with it.
      if (reportSessionLost(e)) return true;
      if (errorCodeOf(e) === 'AUTH_FORBIDDEN') {
        toast.error(ERROR_MESSAGES.AUTH_FORBIDDEN);
        return true;
      }
      return false;
    },
    [toast],
  );
}
