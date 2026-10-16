import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/**
 * A screen's title row (Plan AW): icon and title, an optional line under it,
 * and the screen's main actions on the right (below the title on a phone, full
 * width), the same on every screen.
 */
export function PageHeader({ icon: Icon, title, description, actions, children }: {
  icon?: LucideIcon;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="min-w-0 flex-1">
        <h2 className="flex min-w-0 items-center gap-2 text-lg font-bold text-slate-800 dark:text-slate-100">
          {Icon && <Icon size={20} className="shrink-0 text-brand-700 dark:text-brand-400" />}
          <span className="min-w-0 break-words">{title}</span>
        </h2>
        {description && <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{description}</p>}
        {children}
      </div>
      {actions && <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none">{actions}</div>}
    </header>
  );
}
