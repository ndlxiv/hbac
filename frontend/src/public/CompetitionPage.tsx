import { registrationState, timelineState } from '@hbac/contract';
import { CheckCircle2, Circle, CircleDot, ExternalLink, Film, HelpCircle, Medal, Route, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useDocumentTitle } from '../hooks/use-document-title';
import { useNow } from '../hooks/use-now';
import { formatVnd, prizeTotal, shortVnd } from '../lib/prizes';
import { publicPaths } from '../routes/paths';
import { usePublicSiteContent } from '../services/public-queries';
import { ClosingCta, EventHero, EventSection, FaqList, Journey, type Stat } from './components/event';
import { RecapVideo } from './components/RecapVideo';
import { Skeleton } from './components/Skeleton';
import { SocialButtons } from './components/SocialLinks';
import { Typewriter, revealDelay } from './components/motion';

/**
 * HBAAC, the club's annual data and AI competition.
 *
 * All copy is edited on the web (Nội dung trang → HBAAC); the registration
 * button and the milestone states follow the dates, in Vietnam time.
 *
 * The registration button points at an external form. Taking sign-ups in-app
 * means a public write endpoint, which needs its own spam protection: a
 * separate decision, deliberately not bundled into a landing page.
 *
 * One part per screen: banner, the journey through the rounds, the prizes, the
 * recap video, the FAQ, then a closing band.
 */

/** The competition's full name, the banner heading. */
export const HBAAC_FULL_NAME = 'HUST Business Analytics & AI Challenge';

/** Podium colours and heights, by place (0 = first). */
const PODIUM = [
  { bar: 'from-amber-300 to-amber-500', medal: 'bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300', lift: 'sm:min-h-[15rem]', order: 'sm:order-2' },
  { bar: 'from-slate-300 to-slate-500', medal: 'bg-slate-100 text-slate-500 dark:bg-slate-500/15 dark:text-slate-300', lift: 'sm:min-h-[13rem]', order: 'sm:order-1' },
  { bar: 'from-orange-300 to-orange-600', medal: 'bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300', lift: 'sm:min-h-[11.5rem]', order: 'sm:order-3' },
];

export function CompetitionPage() {
  useDocumentTitle(`HBAAC | ${HBAAC_FULL_NAME}`);
  const { content } = usePublicSiteContent();
  const now = useNow();

  if (!content) {
    return (
      <div className="min-h-hero mx-auto w-full max-w-5xl space-y-6 px-4 py-16 md:px-6">
        <Skeleton className="h-64" />
        <Skeleton className="h-40" />
      </div>
    );
  }

  const HBAAC = content.competition;
  const reg = registrationState(HBAAC.opensAt, HBAAC.closesAt, now);
  const states = timelineState(HBAAC.timeline, now);
  // Registration closed is not the end: rounds may still be running.
  const seasonOver = states.length > 0 && states.every((x) => x === 'done');
  const total = prizeTotal(HBAAC.prizes);
  const podium = HBAAC.prizes.slice(0, 3);
  const extras = HBAAC.prizes.slice(3);

  const stats: Stat[] = [
    { value: String(HBAAC.highlights.length), label: 'vòng thi' },
    { value: String(HBAAC.prizes.length), label: 'giải thưởng' },
    ...(total ? [{ value: shortVnd(total), label: 'tổng giải thưởng' }] : []),
  ];

  // Screens alternate white and grey; the video is optional, so what follows it shifts.
  const faqTone = HBAAC.recapVideoUrl ? 'grey' : 'white';

  return (
    <>
      <EventHero
        badge={
          <>
            <Trophy size={12} /> HBAAC · Mùa {HBAAC.season}
          </>
        }
        title={<Typewriter text={HBAAC_FULL_NAME} speed={45} />}
        lead={HBAAC.tagline}
        stats={stats}
        next="journey"
        action={
          <div data-testid="competition-cta" data-state={reg}>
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
                {reg === 'before' ? 'Sắp mở đăng ký' : seasonOver ? `Mùa ${HBAAC.season} đã khép lại` : 'Đã đóng đăng ký'}
              </span>
            )}
          </div>
        }
      />

      <EventSection id="journey" tone="white" icon={Route} eyebrow="Thể thức" title={`Hành trình ${HBAAC.highlights.length} vòng thi`}>
        <Journey stages={HBAAC.highlights.map((h) => ({ title: h.title, body: h.body }))} />

        {HBAAC.timeline.length > 0 && (
          <div className="mt-6 rounded-2xl bg-slate-50 p-4 sm:mt-10 sm:p-5 dark:bg-navy-950/60">
            <p className="text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Các mốc</p>
            {/* Names only, no dates (decided 26/09/2026); the dates still decide each state. */}
            {/* One swipeable row on phones, wrapping from sm. */}
            <ol className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
              {HBAAC.timeline.map((t, i) => (
                <li
                  key={i}
                  data-state={states[i]}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold ${
                    states[i] === 'current'
                      ? 'bg-brand-600 text-white'
                      : states[i] === 'done'
                        ? 'bg-white text-slate-500 ring-1 ring-slate-200 dark:bg-navy-800 dark:text-slate-400 dark:ring-navy-700'
                        : 'bg-white text-slate-700 ring-1 ring-slate-200 dark:bg-navy-800 dark:text-slate-200 dark:ring-navy-700'
                  }`}
                >
                  {states[i] === 'done' ? (
                    <CheckCircle2 size={15} className="text-emerald-500" />
                  ) : states[i] === 'current' ? (
                    <CircleDot size={15} />
                  ) : (
                    <Circle size={15} className="text-slate-300 dark:text-navy-600" />
                  )}
                  {t.title}
                </li>
              ))}
            </ol>
          </div>
        )}
      </EventSection>

      <EventSection
        id="prizes"
        tone="grey"
        icon={Trophy}
        eyebrow="Giải thưởng"
        title={total ? `Tổng giải thưởng ${formatVnd(total)}` : 'Giải thưởng'}
      >
        {/* The podium: first place in the middle and tallest from sm; on phones, in order. */}
        <div className="grid gap-3 sm:grid-cols-3 sm:items-end sm:gap-5">
          {podium.map((p, i) => {
            const look = PODIUM[i]!;
            return (
              <div
                key={i}
                data-reveal
                style={revealDelay(i)}
                className={`flex flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm dark:border-navy-700 dark:bg-navy-800 ${look.order} ${look.lift}`}
              >
                <div className={`h-1.5 bg-gradient-to-r ${look.bar}`} />
                <div className="flex flex-1 items-center gap-4 px-5 py-4 sm:flex-col sm:justify-center sm:gap-3 sm:p-6 sm:text-center">
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${look.medal}`}>
                    {i === 0 ? <Trophy size={22} /> : <Medal size={22} />}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{p.place}</p>
                    <p className={`mt-0.5 font-extrabold tabular-nums text-slate-900 dark:text-white ${i === 0 ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl'}`}>
                      {p.value}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        {extras.length > 0 && (
          <div className={`mt-3 grid gap-3 sm:mt-4 sm:gap-4 ${extras.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
            {extras.map((p, i) => (
              <div
                key={i}
                data-reveal
                style={revealDelay(i)}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white px-5 py-4 shadow-sm dark:border-navy-700 dark:bg-navy-800"
              >
                <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{p.place}</p>
                <p className="shrink-0 text-base font-bold tabular-nums text-slate-900 dark:text-white">{p.value}</p>
              </div>
            ))}
          </div>
        )}
      </EventSection>

      {HBAAC.recapVideoUrl && (
        <EventSection id="recap" tone="white" icon={Film} eyebrow="Recap" title="Nhìn lại mùa trước" width="max-w-4xl">
          {/* Never taller than the screen: the width follows the visible height. */}
          <div className="mx-auto max-w-[min(56rem,calc((100svh_-_17rem)*16/9))]">
            <RecapVideo url={HBAAC.recapVideoUrl} title={HBAAC.recapTitle} />
          </div>
        </EventSection>
      )}

      {HBAAC.faq.length > 0 && (
        <EventSection id="faq" tone={faqTone} icon={HelpCircle} eyebrow="Hỏi đáp" title="Câu hỏi thường gặp">
          <FaqList items={HBAAC.faq} />
        </EventSection>
      )}

      <ClosingCta title="Theo dõi HBAC để không bỏ lỡ mùa sau" lead="Thông báo mở đơn, đề thi và kết quả luôn được đăng trên Fanpage và trang Tin tức.">
        <SocialButtons />
        <Link to={publicPaths.news} className="text-sm font-semibold text-brand-100 underline-offset-4 hover:text-white hover:underline">
          Xem tin tức của HBAC
        </Link>
      </ClosingCta>
    </>
  );
}
