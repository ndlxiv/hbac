import '@fontsource/michroma/latin-400.css';
import './hbaac-section.css';
import { ArrowRight, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useNow } from '../../hooks/use-now';
import { publicPaths } from '../../routes/paths';
import { usePublicSiteContent } from '../../services/public-queries';
import { CountUp } from '../components/motion';
import { Pic } from '../hbaac/ui';
import { warmHbaac } from '../hbaac-warm';
import { hbaacTeaser } from './hbaac-teaser';

/**
 * HBAAC on the club home page (Plan AO): the competition in its own colours,
 * as on its page, while the rest of the home page keeps the club's blue (the
 * two brands are not mixed, decided 30/09/2026). Everything shown comes from
 * the HBAAC page's copy. This file, with its font, loads only as the visitor
 * scrolls near it.
 */
export default function HbaacSection() {
  const { content } = usePublicSiteContent();
  const now = useNow();
  if (!content) return null;
  const c = content.competition;
  const t = hbaacTeaser(c, now);
  const warm = () => warmHbaac(c.keyVisual);

  return (
    <section id="hbaac" className="relative scroll-mt-20 overflow-hidden bg-hbaac-ink py-16 text-white md:py-24">
      <div aria-hidden className="pointer-events-none absolute -left-40 top-0 h-[520px] w-[520px] rounded-full hbaac-teaser-glow-a" />
      <div aria-hidden className="pointer-events-none absolute -right-32 bottom-0 h-[480px] w-[480px] rounded-full hbaac-teaser-glow-b" />

      <div className="relative mx-auto grid w-full max-w-[1328px] items-center gap-10 px-4 md:px-6 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
        <div className="flex flex-col gap-5">
          <p className="text-xs font-bold uppercase tracking-[0.28em] text-hbaac-soft">Cuộc thi thường niên của HBAC</p>
          <h2 className="flex flex-col gap-2">
            <span className="font-tech text-4xl tracking-[0.12em] sm:text-5xl md:text-6xl">HBAAC</span>
            <span className="text-lg font-bold text-hbaac-mist md:text-xl">HUST Business Analytics &amp; AI Challenge</span>
          </h2>
          {t.tagline && <p className="max-w-xl text-base leading-relaxed text-hbaac-lilac md:text-lg">{t.tagline}</p>}

          {t.stats.length > 0 && (
            <dl className="grid max-w-xl grid-cols-2 gap-3 pt-1">
              {t.stats.map((s, i) => (
                <div key={i} data-reveal className="rounded-2xl border border-hbaac-line bg-hbaac-card/70 px-3 py-3.5 sm:px-4">
                  <dt className="sr-only">{s.label}</dt>
                  <dd className="flex flex-col gap-0.5">
                    <span className="hbaac-teaser-figure font-tech text-base tabular-nums text-hbaac-pink sm:text-2xl lg:text-xl xl:text-2xl">
                      <CountUp value={s.value} />
                    </span>
                    <span className="text-xs text-hbaac-lilac md:text-[13px]">{s.label}</span>
                  </dd>
                </div>
              ))}
            </dl>
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to={publicPaths.competition}
              viewTransition
              onPointerEnter={warm}
              onTouchStart={warm}
              onFocus={warm}
              className="inline-flex min-h-[52px] items-center gap-2 rounded-full bg-hbaac-hot px-7 text-base font-bold hbaac-teaser-cta text-white transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white motion-reduce:transition-none"
            >
              Khám phá HBAAC <ArrowRight size={18} />
            </Link>
            {t.registerUrl && (
              <a
                href={t.registerUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex min-h-[52px] items-center gap-2 rounded-full px-7 text-base font-bold text-white ring-1 ring-inset ring-white/40 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                Đăng ký dự thi <ExternalLink size={16} />
              </a>
            )}
          </div>
        </div>

        {t.image && (
          <Link to={publicPaths.competition} viewTransition onPointerEnter={warm} onTouchStart={warm} tabIndex={-1} aria-hidden data-reveal className="group relative block">
            <div className="relative aspect-video overflow-hidden rounded-3xl lg:aspect-[4/3] hbaac-teaser-frame ring-1 ring-hbaac-soft/30">
              <Pic
                image={t.image}
                alt=""
                fade={false}
                widths={[640, 960]}
                sizes="(min-width: 1024px) 600px, 100vw"
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
              />
            </div>
          </Link>
        )}
      </div>
    </section>
  );
}
