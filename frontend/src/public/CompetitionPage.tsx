import { registrationState, timelineState } from '@hbac/contract';
import { Award, CalendarDays, CheckCircle2, ChevronDown, ExternalLink, Film, Flag, HelpCircle, Target, Trophy, Users } from 'lucide-react';
import { useNow } from '../hooks/use-now';
import { usePublicSiteContent } from '../services/public-queries';
import { RecapVideo } from './components/RecapVideo';
import { Skeleton } from './components/Skeleton';
import { useDocumentTitle } from '../hooks/use-document-title';
import { Typewriter, revealDelay } from './components/motion';

/**
 * HBAAC — the club's annual business-analytics competition.
 *
 * All copy is edited on the web (Nội dung trang → HBAAC); the registration
 * button and the timeline state follow the dates, in Vietnam time.
 *
 * The registration button points at an external form. Taking sign-ups in-app
 * means a public write endpoint, which needs its own spam protection — a
 * separate decision, deliberately not bundled into a landing page.
 *
 * Every part of the page takes a screen of its own (`SCREEN`): the banner,
 * the rounds, the timeline, the prizes, the video and the FAQ each fill the
 * viewport below the header, content centred, so no screen mixes two parts.
 */

/** One part per screen, content centred; taller content simply grows. */
const SCREEN = 'min-h-hero flex flex-col justify-center scroll-mt-16 md:[@media(max-height:800px)]:py-10';

/** Each highlight position keeps its icon; each prize place keeps its colour. */
/** The competition's full name, the banner heading. */
export const HBAAC_FULL_NAME = 'HUST Business Analytics & AI Challenge';

const HIGHLIGHT_ICONS = [Target, Users, Award];
const PRIZE_COLOURS = ['from-amber-400 to-amber-600', 'from-slate-300 to-slate-500', 'from-orange-400 to-orange-700'];

export function CompetitionPage() {
  useDocumentTitle(`HBAAC | ${HBAAC_FULL_NAME}`);
  const { content } = usePublicSiteContent();
  const now = useNow();

  if (!content) {
    return (
      <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-16 md:px-6">
        <Skeleton className="h-64" />
        <Skeleton className="h-40" />
      </div>
    );
  }

  const HBAAC = content.competition;
  const reg = registrationState(HBAAC.opensAt, HBAAC.closesAt, now);
  const states = timelineState(HBAAC.timeline, now);

  return (
    <>
      <section className="min-h-hero relative flex items-center overflow-hidden bg-gradient-to-br from-navy-900 via-navy-800 to-brand-700">
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-20">
          <div className="absolute -right-20 -top-20 h-72 w-72 rounded-full bg-brand-400 blur-3xl" />
        </div>
        <div className="relative mx-auto w-full max-w-5xl px-4 py-16 text-center md:px-6 md:py-20">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-brand-100 ring-1 ring-white/20">
            <Trophy size={12} /> HBAAC · Mùa {HBAAC.season}
          </span>
          <h1 className="mx-auto mt-5 max-w-4xl text-balance text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl md:text-5xl lg:text-6xl">
            <Typewriter text={HBAAC_FULL_NAME} speed={45} />
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-brand-100/90 md:text-lg">{HBAAC.tagline}</p>

          <div className="mt-8" data-testid="competition-cta" data-state={reg}>
            {reg === 'open' ? (
              <a
                href={HBAAC.registerUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-navy-900 transition-transform hover:scale-[1.02] active:scale-[0.98]"
              >
                Đăng ký dự thi <ExternalLink size={15} />
              </a>
            ) : (
              <span className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-6 py-3 text-sm font-bold text-white ring-1 ring-white/25">
                {reg === 'before' ? 'Sắp mở đăng ký' : 'Đã đóng đăng ký'}
              </span>
            )}
          </div>
        </div>
        <a
          href="#rounds"
          aria-label="Xem tiếp"
          className="hero-cue absolute bottom-5 left-1/2 flex h-10 w-10 -translate-x-1/2 items-center justify-center rounded-full text-white/50 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <ChevronDown size={22} />
        </a>
      </section>

      <section id="rounds" className={`${SCREEN} mx-auto w-full max-w-5xl px-4 py-10 md:px-6 md:py-20`}>
        <h2 className="flex items-center gap-2 text-2xl font-bold text-slate-900 md:text-3xl dark:text-white">
          <Flag size={22} className="text-brand-500" /> Các vòng thi
        </h2>
        <div className="mt-6 grid gap-4 sm:mt-8 sm:grid-cols-3 sm:gap-5">
          {HBAAC.highlights.map((c, i) => {
            const Icon = HIGHLIGHT_ICONS[i] ?? Award;
            return (
            <div key={i} data-reveal style={revealDelay(i)} className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6 dark:border-navy-700 dark:bg-navy-800">
              {/* Icon beside the name on phones, above it from sm: saves a line per card. */}
              <div className="flex items-center gap-2.5 sm:block">
                <Icon size={20} className="shrink-0 text-brand-500" />
                <h3 className="text-base font-bold text-slate-800 sm:mt-3 dark:text-slate-100">{c.title}</h3>
              </div>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">{c.body}</p>
            </div>
            );
          })}
        </div>
      </section>

      <section id="timeline" className={`${SCREEN} bg-slate-50 py-10 md:py-20 dark:bg-navy-950`}>
        <div className="mx-auto w-full max-w-5xl px-4 md:px-6">
          <h2 className="flex items-center gap-2 text-2xl font-bold text-slate-900 md:text-3xl dark:text-white">
            <CalendarDays size={22} className="text-brand-500" /> Lịch trình
          </h2>
          <ol className="mt-8 space-y-3">
            {HBAAC.timeline.map((t, i) => (
              <li
                key={i}
                data-state={states[i]}
                className={`flex items-center gap-4 rounded-2xl border bg-white p-4 sm:p-5 dark:bg-navy-800 [@media(max-height:800px)]:py-3 ${
                  states[i] === 'current'
                    ? 'border-brand-300 ring-2 ring-brand-500/20 dark:border-brand-500/50'
                    : 'border-slate-100 dark:border-navy-700'
                } ${states[i] === 'done' ? 'opacity-60' : ''}`}
              >
                {/* Names only, no dates: the step number stands where the date was.
                    The dates are still stored and still decide done / in progress. */}
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-bold tabular-nums text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                  {i + 1}
                </span>
                <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-base font-bold text-slate-800 dark:text-slate-100">
                  {t.title}
                  {states[i] === 'current' && (
                    <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-bold text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                      Đang diễn ra
                    </span>
                  )}
                </p>
                {states[i] === 'done' && <CheckCircle2 size={20} className="shrink-0 text-emerald-500" />}
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="prizes" className={`${SCREEN} mx-auto w-full max-w-5xl px-4 py-10 md:px-6 md:py-20`}>
        <h2 className="flex items-center gap-2 text-2xl font-bold text-slate-900 md:text-3xl dark:text-white">
          <Trophy size={22} className="text-brand-500" /> Giải thưởng
        </h2>
        {/* The podium, then any further awards as a smaller row, so the order reads at a glance. */}
        <div className="mt-6 grid gap-4 sm:mt-8 sm:grid-cols-3 sm:gap-5">
          {HBAAC.prizes.slice(0, 3).map((p, i) => (
            <div key={i} data-reveal style={revealDelay(i)} className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm dark:border-navy-700 dark:bg-navy-800">
              <div className={`h-1.5 bg-gradient-to-r ${PRIZE_COLOURS[i]}`} />
              <div className="px-5 py-4 sm:p-6">
                <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{p.place}</p>
                <p className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl dark:text-white">{p.value}</p>
              </div>
            </div>
          ))}
        </div>
        {HBAAC.prizes.length > 3 && (
          <div className={`mt-4 grid gap-4 ${HBAAC.prizes.length - 3 === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
            {HBAAC.prizes.slice(3).map((p, i) => (
              <div key={i} data-reveal style={revealDelay(i)} className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white px-5 py-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
                <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{p.place}</p>
                <p className="shrink-0 text-base font-bold text-slate-900 dark:text-white">{p.value}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {HBAAC.recapVideoUrl && (
        <section id="recap" className={`${SCREEN} bg-slate-50 py-10 md:py-20 dark:bg-navy-950`}>
          <div className="mx-auto w-full max-w-[min(56rem,calc((100svh_-_13rem)*16/9_+_3rem))] px-4 md:px-6">
            <h2 className="mb-6 flex items-center gap-2 text-2xl font-bold text-slate-900 md:text-3xl dark:text-white">
              <Film size={22} className="text-brand-500" /> Nhìn lại mùa trước
            </h2>
            <RecapVideo url={HBAAC.recapVideoUrl} title={HBAAC.recapTitle} />
          </div>
        </section>
      )}

      {HBAAC.faq.length > 0 && (
      // Screens alternate white and grey; the video screen is optional, so the FAQ takes whichever follows.
      <section
        id="faq"
        className={`${SCREEN} py-10 md:py-20 ${HBAAC.recapVideoUrl ? 'bg-white dark:bg-navy-900' : 'bg-slate-50 dark:bg-navy-950'}`}
      >
        <div className="mx-auto w-full max-w-3xl px-4 md:px-6">
          <h2 className="flex items-center gap-2 text-2xl font-bold text-slate-900 md:text-3xl dark:text-white">
            <HelpCircle size={22} className="text-brand-500" /> Câu hỏi thường gặp
          </h2>
          <div className="mt-8 space-y-3">
            {HBAAC.faq.map((f, i) => (
              <details
                key={i}
                className="group rounded-2xl border border-slate-100 bg-white p-5 dark:border-navy-700 dark:bg-navy-800"
              >
                <summary className="cursor-pointer list-none text-base font-bold text-slate-800 marker:hidden dark:text-slate-100">
                  {f.q}
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
      )}
    </>
  );
}
