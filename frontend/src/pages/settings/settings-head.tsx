/*
 * The head of Cài đặt from lg (Plan DX part 5, after Kaneo's settings-header.tsx and settings-page.tsx, MIT, see
 * THIRD_PARTY_NOTICES.md): a thin path bar over the open page, and the page's own title row inside what scrolls.
 */
import { ChevronRight } from 'lucide-react';
import type { ReactNode, Ref } from 'react';

export interface Crumb {
  label: string;
  /** A step that has a page to go back to; the others only name where one is. */
  onClick?: () => void;
}

/** Where the open page stands: group, section, then a sub-section or a service. The last step is the current page. */
export function Breadcrumb({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <nav aria-label="Đường dẫn" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1.5 text-[13px] text-slate-500 dark:text-slate-400">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={`${i}-${c.label}`} className="flex min-w-0 items-center gap-1.5">
              {i > 0 && <ChevronRight size={14} aria-hidden className="shrink-0" />}
              {c.onClick ? (
                <button type="button" onClick={c.onClick} className="-mx-1 min-h-8 truncate rounded-md px-1 underline-offset-2 hover:text-slate-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:hover:text-white dark:focus-visible:ring-brand-400">
                  {c.label}
                </button>
              ) : (
                <span aria-current={last ? 'page' : undefined} className={`truncate ${last ? 'font-semibold text-slate-900 dark:text-white' : ''}`}>{c.label}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** The elements a page puts beside its title: a service's mark before the name, its state after it. */
export interface TitleSlots {
  before: HTMLElement | null;
  after: HTMLElement | null;
}

/** The page's title, one line about it, and what the section adds at the right (`SettingsActions`). */
export function PageHead({
  title,
  line,
  headingRef,
  beforeRef,
  afterRef,
  actionsRef,
}: {
  title: string;
  line: ReactNode;
  headingRef: Ref<HTMLHeadingElement>;
  beforeRef: (el: HTMLElement | null) => void;
  afterRef: (el: HTMLElement | null) => void;
  actionsRef: (el: HTMLElement | null) => void;
}) {
  return (
    <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
      <div className="flex min-w-0 flex-1 basis-72 items-start gap-3">
        <div ref={beforeRef} className="shrink-0 empty:hidden" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 ref={headingRef} tabIndex={-1} data-autofocus id="account-section-title" className="text-xl font-bold text-slate-900 focus:outline-none dark:text-white">
              {title}
            </h3>
            <div ref={afterRef} className="empty:hidden" />
          </div>
          {line && <p className="mt-1 text-[13px] leading-5 text-slate-600 dark:text-slate-300">{line}</p>}
        </div>
      </div>
      <div ref={actionsRef} className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2 empty:hidden" />
    </div>
  );
}
