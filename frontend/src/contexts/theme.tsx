import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'hbac-theme';

interface ThemeValue {
  theme: Theme;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeValue>({ theme: 'light', toggle: () => {} });

export const useTheme = (): ThemeValue => useContext(ThemeContext);

/**
 * Seeded from the class the pre-paint script in index.html already set, so the
 * first render agrees with what the user is looking at and nothing flashes.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() =>
    document.documentElement.classList.contains('dark') ? 'dark' : 'light',
  );

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Private mode / blocked storage: the theme simply does not persist.
    }
  }, [theme]);

  const toggle = useCallback(() => {
    const root = document.documentElement;
    const next: Theme = root.classList.contains('dark') ? 'light' : 'dark';
    const apply = () => {
      // Every element changes in the same frame. Otherwise the few with
      // transition-colors fade while the rest snap, which reads as flicker.
      root.classList.add('theme-switching');
      flushSync(() => setTheme(next));
      root.classList.toggle('dark', next === 'dark');
      void root.offsetHeight;
      requestAnimationFrame(() => root.classList.remove('theme-switching'));
    };
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // A cross-fade of the whole page where the browser supports it.
    if (doc.startViewTransition && !reduced) doc.startViewTransition(apply);
    else apply();
  }, []);

  return <ThemeContext.Provider value={{ theme, toggle }}>{children}</ThemeContext.Provider>;
}
