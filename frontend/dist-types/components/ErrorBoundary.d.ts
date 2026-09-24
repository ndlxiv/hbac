import { Component, type ErrorInfo, type ReactNode } from 'react';
/**
 * Contains a render error so one bad screen cannot white-out the whole app.
 *
 * There is no router here, so an uncaught throw unmounts the React root and
 * leaves a blank page — exactly what the Logs toLowerCase crash used to do.
 * Wrapped around the active tab (keyed by tab, so navigating away clears it)
 * and around the whole app as a backstop.
 */
export declare class ErrorBoundary extends Component<{
    children: ReactNode;
}, {
    failed: boolean;
}> {
    state: {
        failed: boolean;
    };
    static getDerivedStateFromError(): {
        failed: boolean;
    };
    componentDidCatch(error: Error, info: ErrorInfo): void;
    render(): string | number | boolean | import("react").JSX.Element | Iterable<ReactNode> | null | undefined;
}
//# sourceMappingURL=ErrorBoundary.d.ts.map