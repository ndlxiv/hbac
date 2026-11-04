import type { LucideIcon } from 'lucide-react';
import { createContext, useContext, type ReactNode } from 'react';

/** The screen's name the app shell already shows as its h1 (UX audit, 17/10/2026). */
export const PageTitleContext = createContext<string | null>(null);

/**
 * A screen's title row (Plan AW): icon and title, an optional line under it,
 * and the screen's main actions on the right (below the title on a phone, full
 * width), the same on every screen.
 */
export function PageHeader({ icon: Icon, title, description, actions, children, className = '' }: {
  icon?: LucideIcon;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  // The shell's header already says this screen's name as the page's h1; saying it
  // again right under it cost a phone 60 px and gave the page two headings for one thing.
  const shell = useContext(PageTitleContext);
  const repeated = typeof title === 'string' && title === shell;
  if (repeated && !description && !children && !actions) return null;
  return (
    <header className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-3 ${className}`}>
      <div className="min-w-0 flex-1">
        {!repeated && (
          <h2 className="flex min-w-0 items-center gap-2 text-lg font-bold text-slate-800 dark:text-slate-100">
            {Icon && <Icon size={20} className="shrink-0 text-brand-700 dark:text-brand-400" aria-hidden />}
            <span className="min-w-0 break-words">{title}</span>
          </h2>
        )}
        {/* A phone's height goes to the list (Plan BY): the line is for those with room. */}
        {description && <p className={`${repeated ? '' : 'mt-0.5 '}hidden text-sm text-slate-500 sm:block dark:text-slate-400`}>{description}</p>}
        {children}
      </div>
      {actions && <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none">{actions}</div>}
    </header>
  );
}
