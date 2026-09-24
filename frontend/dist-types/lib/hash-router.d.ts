/**
 * URL-hash routing: maps `#/tab(?bill=id)` to the active tab.
 *
 * Three things depend on it: a refresh keeps you on the same screen, browser
 * Back/Forward moves between tabs, and deep links in reminder emails open the
 * right tab with the right bill highlighted. Tab values are already slugs, so
 * no separate slug table is needed.
 */
export declare const Tab: {
    readonly PORTAL: "portal";
    readonly CREATE: "create";
    readonly DASHBOARD: "dashboard";
    readonly APPROVALS: "approvals";
    readonly SETTINGS: "settings";
    readonly LOGS: "logs";
};
export type TabKey = (typeof Tab)[keyof typeof Tab];
export declare const TAB_VALUES: TabKey[];
export interface ParsedHash {
    tab: TabKey | null;
    bill: string | null;
}
export declare function parseHash(): ParsedHash;
//# sourceMappingURL=hash-router.d.ts.map