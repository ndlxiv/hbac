import { SITE_CONTENT, type SiteContent } from '@hbac/contract';
import { ArrowRight, ExternalLink, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useNow } from '../../hooks/use-now';
import { publicPaths } from '../../routes/paths';
import { CountUp } from '../components/motion';
import { warmHbaac } from '../hbaac-warm';
import { Pic } from '../hbaac/ui';
import { hbaacTeaser } from './hbaac-teaser';

/**
 * HBAAC on the club home page (Plan AO), dressed as the club (decided
 * 30/09/2026: the brands are not mixed, the home page stays blue); the
 * competition's own look is kept for its page. Everything shown comes from the
 * HBAAC page's copy, and the picture is the group photo of the final.
 */
export default function HbaacSection() {
  const content: SiteContent | null = SITE_CONTENT;
  const now = useNow();
  if (!content) return null;
  const c = content.competition;
  const t = hbaacTeaser(c, now);
  const warm = () => warmHbaac(c.keyVisual);

  return (
    <section id="hbaac" className="relative scroll-mt-20 overflow-hidden bg-gradient-to-br from-navy-900 via-navy-800 to-brand-800 py-16 md:py-24">
      {/* Decorative only, as in the home page's first screen. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-20">
        <div className="absolute -right-40 -top-40 h-[26rem] w-[26rem] bg-[radial-gradient(circle,#38bdf8_0%,rgba(56,189,248,0)_68%)]" />
        <div className="absolute -bottom-48 left-0 h-[28rem] w-[28rem] bg-[radial-gradient(circle,#0ea5e9_0%,rgba(14,165,233,0)_68%)]" />
      </div>

      <div className="relative mx-auto grid w-full max-w-[1328px] items-center gap-10 px-4 md:px-6 lg:grid-cols-[1fr_1.05fr] lg:gap-14">
        <div>
          <p className="text-[13px] font-bold uppercase tracking-[0.2em] text-brand-300">Cuộc thi thường niên</p>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-white md:text-4xl lg:text-[42px] lg:leading-[1.15]">HBAAC</h2>
          <p className="mt-1 text-lg font-semibold text-brand-100 md:text-xl">HUST Business Analytics &amp; AI Challenge</p>
          {t.tagline && <p className="mt-4 max-w-xl text-base leading-relaxed text-brand-100/90 md:text-[17px]">{t.tagline}</p>}

          {t.stats.length > 0 && (
            <dl className="mt-7 grid max-w-xl grid-cols-2 gap-3">
              {t.stats.map((s, i) => (
                <div key={i} data-reveal className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
                  <dt className="sr-only">{s.label}</dt>
                  <dd>
                    <span className="block font-display text-2xl font-extrabold tabular-nums text-white md:text-3xl">
                      <CountUp value={s.value} />
                    </span>
                    <span className="mt-1 block text-xs text-brand-100/80 md:text-sm">{s.label}</span>
                  </dd>
                </div>
              ))}
            </dl>
          )}

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link
              to={publicPaths.competition}
              viewTransition
              onPointerEnter={warm}
              onTouchStart={warm}
              onFocus={warm}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-6 py-3.5 text-base font-bold text-navy-900 transition-transform hover:scale-[1.02] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <Trophy size={16} /> Khám phá HBAAC <ArrowRight size={16} />
            </Link>
            {t.registerUrl && (
              <a
                href={t.registerUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-white/10 px-6 py-3.5 text-base font-bold text-white ring-1 ring-white/25 transition hover:bg-white/20 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                Đăng ký dự thi <ExternalLink size={15} />
              </a>
            )}
          </div>
        </div>

        {t.image && (
          <Link to={publicPaths.competition} viewTransition onPointerEnter={warm} onTouchStart={warm} tabIndex={-1} aria-hidden data-reveal className="group block">
            <div className="aspect-[3/2] overflow-hidden rounded-3xl shadow-2xl shadow-navy-950/40 ring-1 ring-white/15">
              <Pic
                image={t.image}
                alt=""
                fade={false}
                widths={[640, 960, 1280]}
                sizes="(min-width: 1024px) 640px, 100vw"
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
              />
            </div>
          </Link>
        )}
      </div>
    </section>
  );
}
