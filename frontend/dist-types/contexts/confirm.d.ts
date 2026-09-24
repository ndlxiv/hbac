import { type ReactNode } from 'react';
export interface ConfirmOptions {
    title?: string;
    danger?: boolean;
    confirmText?: string;
    /** Turns the dialog into a prompt; resolves with the trimmed text. */
    withInput?: boolean;
    inputLabel?: string;
    inputPlaceholder?: string;
    inputRequired?: boolean;
}
/**
 * Resolves to `true`/`false` for a plain confirm, or to the entered string /
 * `null` when `withInput` is set. The null-vs-false split lets a caller tell
 * "cancelled" apart from "submitted empty".
 */
export type ConfirmFn = (message: string, opts?: ConfirmOptions) => Promise<boolean | string | null>;
/** Promise-based replacement for window.confirm — see .claude/rules/ui-conventions.md. */
export declare const useConfirm: () => ConfirmFn;
export declare function ConfirmProvider({ children }: {
    children: ReactNode;
}): import("react").JSX.Element;
//# sourceMappingURL=confirm.d.ts.map