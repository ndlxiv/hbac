import type { AppData } from '@hbac/contract';
/**
 * Carries the payload that login() already returned, handed to <App> IN MEMORY
 * rather than only through sessionStorage.
 *
 * A blocked or failed cache write must not strand the app: App seeds its state
 * from here and skips the otherwise-redundant getData round-trip — that second
 * wait was the "loading twice after login" the skeleton used to cover.
 *
 * null = no fresh login pending.
 */
export declare const bootstrap: {
    data: AppData | null;
};
//# sourceMappingURL=bootstrap.d.ts.map