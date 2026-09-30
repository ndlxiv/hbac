import '@fontsource/michroma/latin-400.css';
import '@fontsource/great-vibes/latin-400.css';
import '@fontsource/great-vibes/vietnamese-400.css';
import '@fontsource-variable/saira/wdth.css';
import './hbaac/hbaac.css';
import type { ReactNode } from 'react';
import { useDocumentTitle } from '../hooks/use-document-title';
import { useNow } from '../hooks/use-now';
import { usePublicSiteContent } from '../services/public-queries';
import { MomentsGrid } from './hbaac/Gallery';
import { hbaacLayout, hbaacPhase, phaseLabel, type HbaacPart } from './hbaac/phase';
import { RecapCinema } from './hbaac/Recap';
import {
  About, Agenda, ClosedBand, FaqContact, Finalists, HBAAC_FULL_NAME, Hero, Judges, Partners, Prizes, Register, Sponsors, finalLine,
} from './hbaac/sections';
import { Section, TechText, type Tone } from './hbaac/ui';

export { HBAAC_FULL_NAME };

/**
 * HBAAC, the club's annual data and AI competition, built to the Claude Design
 * mock (Plan AN, "y hệt bản mock").
 *
 * All copy and pictures are edited on the web (Cài đặt → Nội dung trang →
 * HBAAC); a part left empty is not shown. The dates decide the order, as the
 * mock's two branches do: while sign-ups are open, the form and the sponsors
 * follow the introduction; once the season is over, the closing band with the
 * recap, the finalists and the moments take their place (`hbaacLayout`).
 *
 * The registration button points at an external form. Taking sign-ups in-app
 * means a public write endpoint, which needs its own spam protection: a
 * separate decision, deliberately not bundled into a landing page.
 *
 * Its own fonts (Michroma, Great Vibes) come with this page's code only, and a
 * browser downloads them only when text in them is on screen.
 */
export function CompetitionPage() {
  useDocumentTitle(`HBAAC | ${HBAAC_FULL_NAME}`);
  const { content } = usePublicSiteContent();
  const now = useNow();

  if (!content) {
    // Same ground as the page, so nothing flashes white while the copy loads.
    return <div className="min-h-[100svh] bg-hbaac-ink" aria-busy="true" />;
  }

  const c = content.competition;
  const phase = hbaacPhase(c, now);
  const where = finalLine(c);
  const parts = hbaacLayout(c, phase);

  const render: Record<HbaacPart, (tone: Tone) => ReactNode> = {
    about: (tone) => <About c={c} tone={tone} />,
    register: (tone) => <Register c={c} now={now} tone={tone} />,
    sponsors: (tone) => <Sponsors c={c} tone={tone} />,
    agenda: (tone) => <Agenda c={c} now={now} tone={tone} />,
    prizes: (tone) => <Prizes c={c} tone={tone} />,
    partners: (tone) => <Partners c={c} tone={tone} />,
    judges: (tone) => <Judges c={c} tone={tone} />,
    finalists: (tone) => <Finalists c={c} tone={tone} phase={phase} />,
    faq: (tone) => <FaqContact c={c} tone={tone} />,
    recap: (tone) => (
      <Section id="recap" tone={tone} className="md:!pb-16 md:!pt-16">
        {/* The glow behind the screen, as in the mock. */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-1/3 h-[700px] bg-[radial-gradient(ellipse_at_center,rgba(255,62,165,0.22)_0%,rgba(124,92,255,0.12)_40%,transparent_70%)]" />
        <div className="relative flex flex-col items-center gap-10">
          {phase === 'over' && <ClosedBand c={c} />}
          <div className="flex w-full flex-col items-center gap-5">
            <h2 className="flex flex-wrap items-baseline justify-center gap-x-[18px]">
              <span className="font-tech text-2xl tracking-[0.24em] md:text-[34px]">RECAP</span>
              <span className="font-script text-[44px] leading-none text-hbaac-pink [text-shadow:0_0_20px_rgba(255,62,165,0.6)] md:text-[52px]">
                {phase === 'over' ? `HBAAC ${c.season}` : 'mùa trước'}
              </span>
            </h2>
            <RecapCinema
              url={c.recapVideoUrl}
              poster={c.recapPoster}
              title={c.recapTitle || `Đêm chung kết ${HBAAC_FULL_NAME}`}
              subtitle={where}
              caption={`Xem lại đêm chung kết${c.recapLength ? ` · ${c.recapLength}` : ''}`}
            />
          </div>
        </div>
      </Section>
    ),
    moments: (tone) => (
      <Section id="moments" tone={tone} className="md:!pb-16 md:!pt-[72px]">
        <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-1">
            <h2 className="text-2xl uppercase tracking-[0.14em] md:text-[30px]">
              <TechText text="Khoảnh khắc chung kết" />
            </h2>
            {where && <p className="text-base text-hbaac-lilac">{where}</p>}
          </div>
          {c.albumUrl && (
            <a href={c.albumUrl} target="_blank" rel="noreferrer noopener" className="-my-2 shrink-0 py-2 text-[15px] font-semibold text-hbaac-soft hover:text-hbaac-pale">
              Xem toàn bộ album →
            </a>
          )}
        </div>
        <MomentsGrid moments={c.moments} />
      </Section>
    ),
  };

  return (
    <div className="hbaac-page bg-hbaac-ink">
      <Hero c={c} phase={phase} label={phaseLabel(c, phase, now)} />
      {/* Grounds alternate counting from the bottom, so the last part shares the
          footer's ground, as the mock's FAQ board ends in the footer line. */}
      {parts.map((part, i) => (
        <div key={part}>{render[part]((parts.length - 1 - i) % 2 === 0 ? 'ink' : 'deep')}</div>
      ))}
    </div>
  );
}
