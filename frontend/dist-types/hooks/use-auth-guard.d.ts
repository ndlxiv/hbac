/**
 * Shared failure handler for authenticated calls.
 *
 * Expired or invalid token -> log the user out (the session is genuinely gone).
 * Forbidden -> toast only; they are signed in, just not allowed.
 *
 * Returns true when it handled the error, so callers can `if (guard(e)) return;`
 * before falling back to their own message.
 */
export declare function useAuthGuard(): (e: unknown) => boolean;
//# sourceMappingURL=use-auth-guard.d.ts.map