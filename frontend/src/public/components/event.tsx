import type { StepState } from '@hbac/contract';
import { Check, ChevronDown, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { revealDelay } from './motion';

/**
 * Building blocks shared by the event-style pages (/hbaac and /join), so the
 * two read as one design: a dark banner with a strip of figures, then one part
 * per screen on alternating backgrounds, a FAQ, and a closing band.
 */

/** One part per screen below the header, content centred; taller content grows. */
const SCREEN = 'min-h-hero flex flex-col justify-center scroll-mt-16 md:scroll-mt-[76px] py-8 md:py-20 md:[@media(max-height:800px)]:py-10';

export interface Stat {
  value: string;
  label: string;
}

export function EventHero({
  badge,
  title,
  lead,
  action,
  stats,
  next,
  back,
}: {
  /** A link back, drawn in the hero's top left corner. */
  back?: ReactNode;
  badge: ReactNode;
  title: ReactNode;
  lead?: string;
  action?: ReactNode;
  stats?: Stat[];
  /** id of the part the "more below" arrow scrolls to; none, no arrow (a page that is only its hero). */
  next?: string;
}) {
  return (
    <section className="min-h-hero relative flex items-center overflow-hidden bg-gradient-to-br from-navy-900 via-navy-800 to-brand-700">
      <div aria-hidden className="event-grid pointer-events-none absolute inset-0" />
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-20">
        <div className="absolute -right-36 -top-36 h-[26rem] w-[26rem] bg-[radial-gradient(circle,#38bdf8_0%,rgba(56,189,248,0)_68%)]" />
        <div className="absolute -bottom-40 -left-32 h-[24rem] w-[24rem] bg-[radial-gradient(circle,#0ea5e9_0%,rgba(14,165,233,0)_68%)]" />
      </div>

      {back && <div className="absolute left-4 top-4 z-10 md:left-6 md:top-6">{back}</div>}

      <div className="relative mx-auto w-full max-w-5xl px-4 py-16 text-center md:px-6 md:py-20">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-brand-100 ring-1 ring-white/20">
          {badge}
        </span>
        <h1 className="mx-auto mt-5 max-w-4xl text-balance text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl md:text-5xl lg:text-6xl">
          {title}
        </h1>
        {lead && <p className="mx-auto mt-4 max-w-2xl whitespace-pre-line text-base text-brand-100/90 md:text-lg">{lead}</p>}
        {action && <div className="mt-8">{action}</div>}

        {stats && stats.length > 0 && (
          <dl
            className={`mx-auto mt-10 grid max-w-2xl divide-x divide-white/10 overflow-hidden rounded-2xl bg-white/5 ring-1 ring-white/10 backdrop-blur-sm ${
              stats.length === 2 ? 'grid-cols-2' : stats.length >= 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'
            }`}
          >
            {stats.map((s) => (
              <div key={s.label} className="px-3 py-4 sm:px-5">
                <dd className="text-xl font-extrabold tabular-nums text-white sm:text-2xl">{s.value}</dd>
                <dt className="mt-0.5 text-xs font-medium text-brand-100/80">{s.label}</dt>
              </div>
            ))}
          </dl>
        )}
      </div>

      {next && <a
        href={`#${next}`}
        aria-label="Xem tiếp"
        className="hero-cue absolute bottom-5 left-1/2 flex h-10 w-10 -translate-x-1/2 items-center justify-center rounded-full text-white/50 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
      >
        <ChevronDown size={22} />
      </a>}
    </section>
  );
}

/** A part of the page, one screen tall, on a white or a grey background. */
export function EventSection({
  id,
  tone,
  icon: Icon,
  eyebrow,
  title,
  lead,
  width = 'max-w-5xl',
  children,
}: {
  id: string;
  tone: 'white' | 'grey';
  icon: LucideIcon;
  eyebrow?: string;
  title: string;
  lead?: ReactNode;
  width?: 'max-w-3xl' | 'max-w-4xl' | 'max-w-5xl' | 'max-w-6xl';
  children: ReactNode;
}) {
  return (
    <section id={id} className={`${SCREEN} ${tone === 'grey' ? 'bg-slate-50 dark:bg-navy-950' : 'bg-white dark:bg-navy-900'}`}>
      <div className={`mx-auto w-full px-4 md:px-6 ${width}`}>
        {eyebrow && <p className="text-xs font-bold uppercase tracking-widest text-brand-700 dark:text-brand-400">{eyebrow}</p>}
        <h2 className="mt-1 flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900 md:text-3xl dark:text-white">
          <Icon size={22} className="shrink-0 text-brand-500" /> {title}
        </h2>
        {lead && <div className="mt-2 max-w-2xl text-sm text-slate-500 md:text-base dark:text-slate-400">{lead}</div>}
        <div className="mt-6 sm:mt-8">{children}</div>
      </div>
    </section>
  );
}

export interface JourneyStage {
  title: string;
  body?: string;
  /** A small tag under the title, e.g. a date. */
  meta?: string;
  state?: StepState;
}

const COLS: Record<number, string> = {
  1: 'md:grid-cols-1',
  2: 'md:grid-cols-2',
  3: 'md:grid-cols-3',
  4: 'md:grid-cols-4',
  5: 'md:grid-cols-5',
};

/**
 * Stages joined by one line: across the page from md, down the left side on
 * phones. A stage that is done shows a tick, the current one a filled node.
 */
export function Journey({ stages }: { stages: JourneyStage[] }) {
  return (
    <ol className={`grid gap-5 md:gap-5 ${COLS[Math.min(stages.length, 5)] ?? 'md:grid-cols-5'}`}>
      {stages.map((s, i) => {
        const last = i === stages.length - 1;
        return (
          <li key={i} data-reveal style={revealDelay(i)} data-state={s.state} className="relative flex gap-4 md:flex-col md:items-center md:gap-0 md:text-center">
            {!last && (
              <>
                {/* The line to the next stage: down on phones, across from md. */}
                <span aria-hidden className="absolute left-5 top-11 -bottom-5 w-px bg-slate-200 md:hidden dark:bg-navy-700" />
                <span aria-hidden className="absolute left-[calc(50%+1.75rem)] right-[calc(-50%+1.75rem)] top-5 hidden h-px bg-slate-200 md:block dark:bg-navy-700" />
              </>
            )}
            <span
              className={`relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums ${
                s.state === 'done'
                  ? 'bg-emerald-500 text-white'
                  : s.state === 'current'
                    ? 'bg-brand-700 text-white ring-4 ring-brand-500/20'
                    : 'bg-white text-brand-700 ring-1 ring-slate-200 dark:bg-navy-800 dark:text-brand-300 dark:ring-navy-600'
              }`}
            >
              {s.state === 'done' ? <Check size={18} strokeWidth={3} /> : i + 1}
            </span>
            <div className="min-w-0 flex-1 md:mt-4">
              <p className="text-base font-bold text-slate-800 dark:text-slate-100">{s.title}</p>
              {(s.meta || s.state === 'current') && (
                <p className="mt-1 flex flex-wrap gap-1.5 md:justify-center">
                  {s.meta && (
                    <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                      {s.meta}
                    </span>
                  )}
                  {s.state === 'current' && (
                    <span className="rounded-full bg-brand-700 px-2.5 py-0.5 text-xs font-semibold text-white">Đang diễn ra</span>
                  )}
                </p>
              )}
              {s.body && <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{s.body}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Questions that open in place; two columns from md. */
export function FaqList({ items }: { items: Array<{ q: string; a: string }> }) {
  return (
    <div className="grid items-start gap-3 md:grid-cols-2">
      {items.map((f, i) => (
        <details key={i} className="group rounded-2xl border border-slate-100 bg-white dark:border-navy-700 dark:bg-navy-800">
          <summary className="flex cursor-pointer list-none items-start justify-between gap-3 p-5 text-base font-bold text-slate-800 marker:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 dark:text-slate-100 [&::-webkit-details-marker]:hidden">
            {f.q}
            <ChevronDown size={18} className="mt-0.5 shrink-0 text-slate-500 dark:text-slate-400 transition-transform duration-200 group-open:rotate-180" />
          </summary>
          <p className="faq-body -mt-1 px-5 pb-5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{f.a}</p>
        </details>
      ))}
    </div>
  );
}

/** The band at the end of the page: one line, one action. */
export function ClosingCta({ title, lead, children }: { title: string; lead?: string; children: ReactNode }) {
  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-navy-900 via-navy-800 to-brand-700 py-16 md:py-20">
      <div aria-hidden className="event-grid pointer-events-none absolute inset-0" />
      <div className="relative mx-auto w-full max-w-3xl px-4 text-center md:px-6">
        <h2 className="text-balance text-2xl font-bold tracking-tight text-white md:text-3xl">{title}</h2>
        {lead && <p className="mx-auto mt-3 max-w-xl text-sm text-brand-100/90 md:text-base">{lead}</p>}
        <div className="mt-7 flex flex-col items-center gap-4">{children}</div>
      </div>
    </section>
  );
}
