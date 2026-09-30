import '@fontsource/michroma/latin-400.css';
import '@fontsource/great-vibes/latin-400.css';
import '@fontsource/great-vibes/vietnamese-400.css';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useDocumentTitle } from '../hooks/use-document-title';
import { useNow } from '../hooks/use-now';
import { publicPaths } from '../routes/paths';
import { usePublicSiteContent } from '../services/public-queries';
import { SocialButtons } from './components/SocialLinks';
import { MomentsGrid } from './hbaac/Gallery';
import { hbaacPhase, phaseLabel } from './hbaac/phase';
import { RecapCinema } from './hbaac/Recap';
import { About, Agenda, FaqContact, Finalists, HBAAC_FULL_NAME, Hero, Judges, Partners, Prizes, Register, Sponsors } from './hbaac/sections';
import { Section, Title, type Tone } from './hbaac/ui';

export { HBAAC_FULL_NAME };

/**
 * HBAAC, the club's annual data and AI competition (rebuilt from the Claude
 * Design mock, Plan AN).
 *
 * All copy and pictures are edited on the web (Cài đặt → Nội dung trang →
 * HBAAC); a part left empty is not shown. The dates decide what the page leads
 * with: the form and its countdown while sign-ups are open, the recap, results
 * and moments once the season is over.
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
    return <div className="min-h-[calc(100svh-4rem)] bg-hbaac-ink" aria-busy="true" />;
  }

  const c = content.competition;
  const phase = hbaacPhase(c, now);
  const label = phaseLabel(c, phase, now);

  // Each part renders only with content; screens alternate their ground.
  const parts: Array<[string, false | ((tone: Tone) => ReactNode)]> = [];
  const recap: (typeof parts)[number] = [
    'recap',
    Boolean(c.recapVideoUrl) &&
      ((tone) => (
        <Section id="recap" tone={tone}>
          <Title tech="RECAP" script={phase === 'over' ? `mùa ${c.season}` : 'mùa trước'} />
          <RecapCinema
            url={c.recapVideoUrl}
            poster={c.recapPoster}
            title={c.recapTitle || `Recap ${HBAAC_FULL_NAME}`}
            caption="Xem lại đêm chung kết"
          />
        </Section>
      )),
  ];
  const finalists: (typeof parts)[number] = ['finalists', c.finalists.length > 0 && ((tone) => <Finalists c={c} tone={tone} phase={phase} />)];
  const moments: (typeof parts)[number] = [
    'moments',
    c.moments.length > 0 &&
      ((tone) => (
        <Section id="moments" tone={tone}>
          <Title title="Khoảnh khắc chung kết" script={`mùa ${c.season}`} />
          <MomentsGrid moments={c.moments} />
        </Section>
      )),
  ];
  const about: (typeof parts)[number] = ['about', (c.photos.length > 0 || Boolean(c.intro) || c.stats.length > 0) && ((tone) => <About c={c} tone={tone} />)];
  const rest: typeof parts = [
    ['prizes', c.prizes.length > 0 && ((tone) => <Prizes c={c} tone={tone} />)],
    ['judges', (c.judges.length > 0 || Boolean(c.training.title)) && ((tone) => <Judges c={c} tone={tone} />)],
    ['partners', (c.organizers.length > 0 || c.patrons.length > 0) && ((tone) => <Partners c={c} tone={tone} />)],
    ['sponsors', c.sponsorTiers.length > 0 && ((tone) => <Sponsors c={c} tone={tone} />)],
  ];
  const agenda: (typeof parts)[number] = ['agenda', c.highlights.length > 0 && ((tone) => <Agenda c={c} now={now} tone={tone} />)];
  const register: (typeof parts)[number] = ['register', phase === 'open' && ((tone) => <Register c={c} now={now} tone={tone} />)];

  if (phase === 'over') parts.push(recap, finalists, moments, about, agenda, ...rest);
  else if (phase === 'running') parts.push(about, agenda, finalists, ...rest, recap);
  else parts.push(about, register, agenda, ...rest, recap);
  parts.push(['faq', (c.faq.length > 0 || Boolean(c.contact.mailbox || c.contact.fanpageUrl)) && ((tone) => <FaqContact c={c} tone={tone} />)]);

  const shown = parts.filter((p): p is [string, (tone: Tone) => ReactNode] => Boolean(p[1]));

  return (
    <div className="bg-hbaac-ink">
      <Hero c={c} phase={phase} label={label} />
      {shown.map(([key, render], i) => (
        <div key={key}>{render(i % 2 === 0 ? 'deep' : 'ink')}</div>
      ))}
      <section className="relative overflow-hidden bg-gradient-to-br from-hbaac-hot via-hbaac-line to-hbaac-ink py-16 text-center text-white md:py-20">
        <div className="relative mx-auto flex w-full max-w-3xl flex-col items-center gap-4 px-4 md:px-6">
          <h2 className="text-balance font-display text-2xl font-extrabold md:text-3xl">Theo dõi HBAC để không bỏ lỡ mùa sau</h2>
          <p className="max-w-xl text-sm text-hbaac-mist md:text-base">Thông báo mở đơn, đề thi và kết quả luôn được đăng trên Fanpage và trang Tin tức.</p>
          <div className="mt-3 flex flex-col items-center gap-4">
            <SocialButtons />
            <Link to={publicPaths.news} className="-my-2 py-2 text-sm font-semibold text-hbaac-pale underline-offset-4 hover:text-white hover:underline">
              Xem tin tức của HBAC
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
