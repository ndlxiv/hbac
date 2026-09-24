import { type ReactNode } from 'react';
export type Theme = 'light' | 'dark';
interface ThemeValue {
    theme: Theme;
    toggle: () => void;
}
export declare const useTheme: () => ThemeValue;
/**
 * Seeded from the class the pre-paint script in index.html already set, so the
 * first render agrees with what the user is looking at and nothing flashes.
 */
export declare function ThemeProvider({ children }: {
    children: ReactNode;
}): import("react").JSX.Element;
export {};
//# sourceMappingURL=theme.d.ts.map