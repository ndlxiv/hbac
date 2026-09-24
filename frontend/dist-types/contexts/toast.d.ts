import { type ReactNode } from 'react';
export type ToastType = 'success' | 'error' | 'info';
export interface ToastApi {
    success: (message: string, durationMs?: number) => number;
    error: (message: string, durationMs?: number) => number;
    info: (message: string, durationMs?: number) => number;
}
/** Non-blocking notifications. Never use alert() — see .claude/rules/ui-conventions.md. */
export declare function useToast(): ToastApi;
export declare function ToastProvider({ children }: {
    children: ReactNode;
}): import("react").JSX.Element;
//# sourceMappingURL=toast.d.ts.map