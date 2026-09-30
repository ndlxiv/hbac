import { timelineState, vnDayMonth, vnTime, type CompetitionContent } from '@hbac/contract';
import { ArrowUpRight, ExternalLink, Mail, MapPin, MessageCircle } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { formatVnd, prizeTotal } from '../../lib/prizes';
import { CountUp, revealDelay } from '../components/motion';
import { PhotoCarousel } from './Gallery';
import { messengerLink } from './links';
import type { HbaacPhase } from './phase';
import { vnClock, vnDate } from './phase';
import { LogoTile, Pic, PRIMARY, SECONDARY, Section, TechText, techFont, type Tone } from './ui';

/**
 * The parts of the HBAAC page, built to the Claude Design mock (Plan AN): the
 * same order, sizes, type and colours as its boards at 1440 px, made to work
 * from 360 px up. Headings the mock sets in Michroma are set in Michroma here
 * too; for the Vietnamese letters Michroma lacks, the browser takes them from
 * the next font of the stack, as the mock did.
 */

type C = CompetitionContent;

/** The competition's full name, the banner heading. */
export const HBAAC_FULL_NAME = 'HUST Business Analytics & AI Challenge';

/** "ba vòng thi", "năm đội": small counts read as words, as in the mock. */
const WORDS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín', 'mười'];
export const countWord = (n: number) => WORDS[n] ?? String(n);

/** The final: the season's last milestone, its place in the detail line. */
export const finalOf = (c: C) => c.timeline[c.timeline.length - 1];

/** "29/05/2026 · Hội trường B1, …": when and where the final was. */
export function finalLine(c: C): string {
  const f = finalOf(c);
  return f ? [vnDate(f.at), f.detail].filter(Boolean).join(' · ') : '';
}

/** The n-th piece of the banner, which rises in turn on arrival. */
const step = (i: number) => ({ '--i': i }) as CSSProperties;

/** A heading set like the mock's Michroma ones: upper case and spaced; the font is chosen per word (`TechText`). */
const TECH = 'uppercase';

// --- 1 · Hero -----------------------------------------------------------------

export function Hero({ c, phase, label }: { c: C; phase: HbaacPhase; label: string }) {
  const last = finalOf(c);
  const live = phase === 'open' || phase === 'running';

  return (
    <section id="top" className="relative isolate overflow-hidden bg-hbaac-ink text-white">
      {c.keyVisual && (
        <Pic
          image={c.keyVisual}
          alt=""
          priority
          widths={[640, 1100]}
          sizes="(min-width: 768px) 57vw, 100vw"
          fade={false}
          className="hbaac-visual absolute inset-y-0 right-0 -z-20 h-full w-full object-cover object-top opacity-45 md:w-[57%] md:opacity-100 md:[mask-image:linear-gradient(90deg,transparent,#000_30%)]"
        />
      )}
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-gradient-to-t from-hbaac-ink via-hbaac-ink/85 to-hbaac-ink/40 md:bg-gradient-to-r md:from-hbaac-ink md:from-40% md:via-hbaac-ink/55 md:via-60% md:to-hbaac-ink/0 md:to-80%"
      />

      {/* One screen tall on any screen, 16:9 or 16:10 alike: the content is centred
          under the header, and the spacing tightens on short screens (1366×768). */}
      <div className="hbaac-enter mx-auto flex min-h-[100svh] w-full max-w-[1328px] flex-col justify-center gap-[22px] px-4 pb-20 pt-24 md:px-6 md:pb-24 md:pt-28 [@media(max-height:820px)]:gap-4 [@media(max-height:820px)]:pb-16">
        <div className="flex flex-wrap items-center gap-3" style={step(0)}>
          <span
            role="status"
            className="inline-flex items-center gap-2 rounded-full border border-hbaac-pink/50 bg-hbaac-pink/15 px-3.5 py-[7px] text-[13px] font-extrabold uppercase tracking-[0.08em] text-hbaac-pale"
          >
            {live && <span aria-hidden className="h-2 w-2 rounded-full bg-hbaac-pink shadow-[0_0_0_4px_rgba(255,62,165,0.25)]" />}
            {label}
          </span>
          {phase !== 'over' && <span className="text-[13px] font-bold uppercase tracking-[0.23em] text-hbaac-dim">Mùa {c.season}</span>}
        </div>

        <h1 className="flex flex-col" aria-label={HBAAC_FULL_NAME} style={step(1)}>
          <span aria-hidden className="font-tech text-[1.45rem] leading-[1.25] tracking-[0.09em] sm:text-4xl lg:text-[44px]">
            HUST BUSINESS
          </span>
          <span aria-hidden className="font-tech text-[1.45rem] leading-[1.25] tracking-[0.09em] sm:text-4xl lg:text-[44px]">
            ANALYTICS &amp; AI
          </span>
          <span
            aria-hidden
            className="ml-10 font-script text-6xl leading-[0.95] text-hbaac-pink [text-shadow:0_0_24px_rgba(255,62,165,0.65)] sm:ml-20 sm:text-8xl lg:ml-[120px] lg:text-[104px] lg:[@media(max-height:820px)]:text-[88px]"
          >
            Challenge
          </span>
        </h1>

        <p className="max-w-[600px] text-pretty text-base leading-relaxed text-hbaac-mist sm:text-[19px] sm:leading-[1.6]" style={step(2)}>
          {c.tagline}
        </p>

        <div className="flex flex-wrap gap-3.5 pt-2" data-testid="competition-cta" data-state={phase} style={step(3)}>
          {phase === 'open' ? (
            <a href={c.registerUrl} target="_blank" rel="noreferrer noopener" className={PRIMARY}>
              Đăng ký dự thi
            </a>
          ) : phase === 'over' && c.recapVideoUrl ? (
            <a href="#recap" className={PRIMARY}>
              Xem recap mùa {c.season}
            </a>
          ) : (
            <span className="inline-flex min-h-[54px] items-center rounded-full bg-white/10 px-7 text-base font-bold ring-1 ring-white/25">
              {phase === 'before' ? `Mở đăng ký từ ${vnDayMonth(c.opensAt)}` : 'Đã đóng đăng ký'}
            </span>
          )}
          <a href={c.rulesUrl || '#agenda'} {...(c.rulesUrl ? { target: '_blank', rel: 'noreferrer noopener' } : {})} className={SECONDARY}>
            Xem thể lệ
          </a>
        </div>

        <dl className="grid max-w-3xl grid-cols-2 gap-x-10 gap-y-4 pt-7 sm:flex sm:flex-wrap [@media(max-height:820px)]:pt-3" style={step(4)}>
          <Fact label="Đăng ký">{registrationSpan(c)}</Fact>
          {last && (
            <Fact label={last.title}>
              {vnClock(last.at) ? `${vnClock(last.at)} · ` : ''}
              {vnDate(last.at)}
            </Fact>
          )}
          {last?.detail && <Fact label="Địa điểm">{last.detail}</Fact>}
        </dl>
      </div>

      <a
        href="#about"
        className="absolute bottom-6 left-1/2 hidden w-[120px] -translate-x-1/2 flex-col items-center gap-1.5 text-xs font-semibold tracking-[0.17em] text-hbaac-lilac hover:text-white md:flex [@media(max-height:760px)]:hidden"
      >
        KHÁM PHÁ
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </a>
    </section>
  );
}

/** "01 – 16/05/2026", or "25/04 – 16/05/2026" across two months, as the mock writes it. */
export function registrationSpan(c: Pick<C, 'opensAt' | 'closesAt'>): string {
  const open = vnDayMonth(c.opensAt);
  const close = vnDate(c.closesAt);
  return `${open.slice(3) === close.slice(3, 5) ? open.slice(0, 2) : open} – ${close}`;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-xs font-bold uppercase tracking-[0.17em] text-hbaac-dim">{label}</dt>
      <dd className="text-base font-bold tabular-nums sm:text-[17px]">{children}</dd>
    </div>
  );
}

// --- 2 · Thông tin cuộc thi, con số ấn tượng ----------------------------------

export function About({ c, tone }: { c: C; tone: Tone }) {
  const hasPhotos = c.photos.length > 0;
  const hasText = Boolean(c.introTitle || c.intro || c.chips.length);
  return (
    <Section id="about" tone={tone} className="md:!pb-[72px] md:!pt-[88px]">
      {(hasPhotos || hasText) && (
        <div className={`grid items-start gap-8 lg:gap-16 ${hasPhotos ? 'md:grid-cols-2 lg:grid-cols-[640px_1fr]' : ''}`}>
          {hasPhotos && <PhotoCarousel photos={c.photos} />}
          <div className={`flex flex-col gap-5 md:pt-3 ${hasPhotos ? '' : 'mx-auto max-w-3xl text-center'}`}>
            <p className={`${TECH} text-sm tracking-[0.28em] text-hbaac-soft`}><TechText text="Thông tin cuộc thi" /></p>
            <h2 className="text-balance text-3xl font-extrabold leading-[1.2] md:text-[40px]">{c.introTitle || `HBAAC ${c.season}`}</h2>
            {c.intro && <p className="text-pretty text-base leading-[1.65] text-hbaac-mist md:text-[17px]">{c.intro}</p>}
            {c.chips.length > 0 && (
              <ul className={`flex flex-wrap gap-2.5 pt-1 ${hasPhotos ? '' : 'justify-center'}`}>
                {c.chips.map((chip, i) => (
                  <li key={i} className="rounded-full bg-hbaac-violet/20 px-3.5 py-2 text-sm font-semibold">
                    {chip}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {c.stats.length > 0 && (
        <div className={`flex flex-col gap-7 ${hasPhotos || hasText ? 'mt-14' : ''}`}>
          <h3 className={`${TECH} text-center text-lg tracking-[0.15em] md:text-xl`}><TechText text="Những con số ấn tượng" /></h3>
          <dl className={`grid grid-cols-2 gap-3 sm:gap-5 ${c.stats.length >= 4 ? 'md:grid-cols-4' : c.stats.length === 3 ? 'md:grid-cols-3' : ''}`}>
            {c.stats.map((s, i) => (
              <div key={i} data-reveal style={revealDelay(i)} className="flex flex-col-reverse items-center gap-2 rounded-[22px] border border-hbaac-soft/25 bg-hbaac-card px-3 py-6 text-center sm:px-4 sm:py-7">
                <dt className="text-sm text-hbaac-lilac sm:text-[15px]">{s.label}</dt>
                <dd className={`${techFont(s.value)} text-xl tabular-nums text-hbaac-pink [text-shadow:0_0_18px_rgba(255,62,165,0.5)] min-[400px]:text-2xl sm:text-3xl lg:text-[34px]`}>
                  <CountUp value={s.value} />
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </Section>
  );
}

// --- A1 · Đơn đăng ký (while sign-ups are open) --------------------------------

export function Register({ c, now, tone }: { c: C; now: number; tone: Tone }) {
  const left = Math.max(0, vnTime(c.closesAt) - now);
  const two = (n: number) => String(n).padStart(2, '0');
  const clock = `${two(Math.floor(left / 86_400_000))} : ${two(Math.floor((left % 86_400_000) / 3_600_000))} : ${two(Math.floor((left % 3_600_000) / 60_000))}`;
  const external = { target: '_blank', rel: 'noreferrer noopener' } as const;

  return (
    <Section id="register" tone={tone} className="md:!pb-[72px] md:!pt-20">
      <div className="grid gap-10 lg:grid-cols-[440px_1fr] lg:gap-16">
        <div className="flex flex-col gap-5">
          <div className="flex flex-col">
            <h2 className={`${TECH} text-2xl leading-[1.35] tracking-[0.12em] sm:text-[32px]`}><TechText text="Đơn đăng ký" /></h2>
            <p className="mt-1 font-script text-5xl leading-none text-hbaac-pink sm:-mt-1">HBAAC {c.season}</p>
          </div>
          {c.registerNote && <p className="text-base leading-[1.65] text-hbaac-mist">{c.registerNote}</p>}
          <div className="flex flex-col gap-1.5 rounded-[20px] border border-hbaac-pink/40 bg-hbaac-pink/10 px-[22px] py-5">
            <span className="text-xs font-bold uppercase tracking-[0.17em] text-hbaac-soft">Đơn đóng sau</span>
            <span className="font-tech text-2xl tabular-nums sm:text-[28px]" aria-label={`Còn ${clock.split(' : ').map((v, i) => `${v} ${['ngày', 'giờ', 'phút'][i]}`).join(' ')}`}>
              {clock}
            </span>
            <span className="text-sm text-hbaac-lilac">
              {vnClock(c.closesAt) || '23:59'}, {vnDate(c.closesAt)}
            </span>
          </div>
          <a href={c.rulesUrl || '#faq'} {...(c.rulesUrl ? external : {})} className="-my-2 w-fit py-2 text-[15px] font-semibold text-hbaac-soft hover:text-hbaac-pale">
            Đọc thể lệ đầy đủ →
          </a>
          {c.soloNote && (
            <div className="flex flex-col gap-1.5 rounded-[18px] border border-hbaac-lilac/25 bg-hbaac-card px-[18px] py-4">
              <span className="text-[15px] font-extrabold">Chưa có đội?</span>
              <span className="text-sm leading-[1.55] text-hbaac-mist">{c.soloNote}</span>
              <a href={c.registerUrl} {...external} className="-my-1 w-fit py-1 text-sm font-bold text-hbaac-soft hover:text-hbaac-pale">
                Đăng ký cá nhân →
              </a>
            </div>
          )}
          {c.registerPoster && (
            <Pic
              image={c.registerPoster}
              alt={`Poster đăng ký HBAAC ${c.season}, có mã QR tới đơn đăng ký`}
              widths={[480]}
              sizes="200px"
              className="h-[200px] w-[200px] rounded-[20px] border border-hbaac-soft/35 object-cover"
            />
          )}
        </div>

        {/* The mock's form: sign-ups stay a Google Form (no public write, decided in Plan AN), opened from here. */}
        <div className="flex flex-col justify-between gap-8 rounded-[28px] border border-hbaac-soft/30 bg-hbaac-card px-6 py-8 sm:px-10 sm:py-9">
          <div className="flex flex-col gap-6">
            <span className="text-xl font-extrabold">Gửi đơn đăng ký</span>
            <ol className="flex flex-col gap-4">
              {['Mở đơn đăng ký của Ban tổ chức (Google Form).', 'Điền thông tin đội và từng thành viên.', `Gửi đơn trước ${vnClock(c.closesAt) || '23:59'} ngày ${vnDate(c.closesAt)}.`].map((step, i) => (
                <li key={i} className="flex items-center gap-4 rounded-2xl border border-hbaac-lilac/20 bg-hbaac-deep px-5 py-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-hbaac-pink/15 font-tech text-sm text-hbaac-pale">{i + 1}</span>
                  <span className="text-[15px] font-semibold">{step}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-3.5">
            <span className="text-[13px] text-hbaac-dim">Hạn {vnClock(c.closesAt) || '23:59'}, {vnDate(c.closesAt)}</span>
            <a href={c.registerUrl} {...external} className={`${PRIMARY} px-8`}>
              Gửi đơn đăng ký <ExternalLink size={16} />
            </a>
          </div>
        </div>
      </div>
    </Section>
  );
}

// --- A2 · Nhà tài trợ & đồng hành ---------------------------------------------------

export function Sponsors({ c, tone }: { c: C; tone: Tone }) {
  const count = new Set([...c.sponsorTiers.flatMap((t) => t.logos), ...c.patrons].map((l) => l.name.toLowerCase())).size;
  return (
    <Section id="sponsors" tone={tone} className="md:!pb-14 md:!pt-16">
      <div className="mb-8 flex flex-col items-center gap-2 text-center">
        <h2 className={`${TECH} text-2xl tracking-[0.17em] sm:text-[30px]`}><TechText text="Nhà tài trợ & đồng hành" /></h2>
        {count > 1 && (
          <p className="text-[15px] text-hbaac-lilac">
            {count} đơn vị đã đồng hành cùng HBAAC {c.season}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-6 md:gap-[22px]">
        {c.sponsorTiers.map((t, i) => (
          <div key={i} data-reveal style={revealDelay(i)} className="flex flex-col gap-3 md:flex-row md:items-center md:gap-6">
            <h3 className={`shrink-0 text-[13px] font-bold uppercase leading-[1.5] tracking-[0.15em] md:w-[220px] ${i === 0 ? 'text-brand-300' : 'text-hbaac-soft'}`}>{t.tier}</h3>
            <ul className="flex flex-wrap gap-3">
              {t.logos.map((l, k) => (
                <li key={k}>
                  <LogoTile name={l.name} image={l.image} size={i === 0 ? 'diamond' : 'small'} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Section>
  );
}

// --- 3 · Agenda ---------------------------------------------------------------

export function Agenda({ c, now, tone }: { c: C; now: number; tone: Tone }) {
  const rounds = c.highlights;
  // States only when every round has its start: otherwise nothing would be honest.
  const states = rounds.length > 0 && rounds.every((r) => r.at) ? timelineState(rounds, now) : null;
  const reach = states ? Math.max(states.indexOf('current'), states.lastIndexOf('done')) : -1;
  const n = rounds.length;

  return (
    <Section id="agenda" tone={tone} className="md:!pb-16 md:!pt-[72px]">
      <div className="mb-7 flex flex-col items-center gap-1">
        <h2 className="font-tech text-3xl tracking-[0.15em] md:text-[40px]">AGENDA</h2>
        <p className="-mt-2 font-script text-[44px] leading-none text-hbaac-pink">{countWord(n)} vòng thi</p>
      </div>

      {states && (
        <div aria-hidden data-reveal className="relative mb-7 hidden h-7 gap-6 md:grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
          <div className="absolute top-[13px] h-0.5 bg-hbaac-lilac/25" style={{ left: `${50 / n}%`, right: `${50 / n}%` }} />
          {reach > 0 && (
            <div className="hbaac-fill absolute top-[13px] h-0.5 bg-hbaac-pink/80" style={{ left: `${50 / n}%`, width: `${(reach * 100) / n}%` }} />
          )}
          <div
            className="hbaac-fill absolute top-[13px] h-0.5 bg-gradient-to-r from-hbaac-pink to-hbaac-pink/0"
            style={{ left: `${(50 + Math.max(reach, 0) * 100) / n}%`, width: `${100 / n / 2}%` }}
          />
          {rounds.map((_, i) => (
            <div key={i} className="relative flex justify-center">
              {states[i] === 'current' ? (
                <span className="h-7 w-7 rounded-full bg-hbaac-pink shadow-[0_0_0_6px_rgba(255,62,165,0.2),0_0_20px_rgba(255,62,165,0.7)]" />
              ) : states[i] === 'done' ? (
                <span className="h-7 w-7 rounded-full bg-hbaac-pink/60" />
              ) : (
                <span className="h-7 w-7 rounded-full border-2 border-hbaac-lilac/60 bg-hbaac-ink" />
              )}
            </div>
          ))}
        </div>
      )}

      <ol className="grid gap-6 md:grid-cols-3">
        {rounds.map((r, i) => (
          <li key={i} data-reveal style={revealDelay(i)} className="relative flex flex-col overflow-hidden rounded-3xl border border-hbaac-soft/30 bg-gradient-to-b from-hbaac-card to-hbaac-deep">
            {/* The round's number, drawn in the page's own type and colours rather
                than a picture: a dot grid, a glow, and the numeral in neon. */}
            <div aria-hidden className="relative flex h-[150px] items-end justify-between overflow-hidden bg-gradient-to-br from-hbaac-line/60 via-hbaac-card to-hbaac-deep px-[26px] pb-4 md:h-[170px]">
              <span className="event-grid absolute inset-0 opacity-70" />
              <span className="absolute -right-10 -top-16 h-48 w-48 rounded-full bg-hbaac-pink/25 blur-3xl" />
              <span className="relative font-tech text-xs tracking-[0.3em] text-hbaac-lilac">ROUND</span>
              <span className="relative bg-gradient-to-br from-white via-hbaac-pale to-hbaac-pink bg-clip-text font-tech text-[88px] leading-none text-transparent [filter:drop-shadow(0_0_18px_rgba(255,62,165,0.45))] md:text-[104px]">
                {String(i + 1).padStart(2, '0')}
              </span>
            </div>
            {states && (
              <span
                className={`absolute left-4 top-4 rounded-full px-3 py-1.5 text-xs font-extrabold tracking-[0.08em] ${
                  states[i] === 'current' ? 'bg-hbaac-hot text-white' : 'bg-hbaac-ink/80 text-hbaac-lilac'
                }`}
              >
                {states[i] === 'current' ? 'ĐANG DIỄN RA' : states[i] === 'done' ? 'ĐÃ DIỄN RA' : 'SẮP TỚI'}
              </span>
            )}
            <div className="flex flex-col gap-3 px-[26px] pb-[26px] pt-[22px]">
              <h3 className="text-[22px] font-extrabold leading-[1.25]">{r.title}</h3>
              {r.when && <span className="self-start rounded-full bg-hbaac-pink/15 px-3 py-1.5 text-[13px] font-bold text-hbaac-pale">{r.when}</span>}
              <p className="text-[15px] leading-[1.6] text-hbaac-mist">{r.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </Section>
  );
}

// --- 4 · Cơ cấu giải thưởng ------------------------------------------------------

/** The podium, first in the middle: block heights and colours by place (0 = first). */
const PODIUM = [
  { block: 'h-[190px] bg-gradient-to-b from-hbaac-pink to-[#8e1d6b] text-white text-[56px] shadow-[0_0_40px_rgba(255,62,165,0.35)]', order: 'sm:order-2', width: 'sm:w-[320px]' },
  { block: 'h-[150px] bg-gradient-to-b from-hbaac-violet to-hbaac-line text-white/85 text-[44px]', order: 'sm:order-1', width: 'sm:w-[300px]' },
  { block: 'h-[110px] bg-gradient-to-b from-[#5b44c9] to-[#2a1a7a] text-white/85 text-[44px]', order: 'sm:order-3', width: 'sm:w-[300px]' },
];

export function Prizes({ c, tone }: { c: C; tone: Tone }) {
  const total = prizeTotal(c.prizes);
  const podium = c.prizes.slice(0, 3);
  const extras = c.prizes.slice(3);
  return (
    <Section id="prizes" tone={tone} className="md:!pb-16 md:!pt-[72px]">
      <div className="mb-8 flex flex-col items-center gap-2.5 text-center">
        <h2 className={`${TECH} text-2xl tracking-[0.15em] sm:text-3xl md:text-[34px]`}><TechText text="Cơ cấu giải thưởng" /></h2>
        {total ? <p className="text-base text-hbaac-lilac">Tổng giá trị giải thưởng tiền mặt {formatVnd(total)}</p> : null}
      </div>
      <ol className="flex flex-col items-stretch gap-5 sm:flex-row sm:items-end sm:justify-center">
        {podium.map((p, i) => {
          const look = PODIUM[i]!;
          return (
            <li key={i} data-reveal style={revealDelay(i === 0 ? 1 : i === 1 ? 0 : 2)} className={`flex flex-col items-center gap-3 text-center sm:shrink ${look.order} ${look.width}`}>
              {i === 0 && c.prizeImage && (
                <Pic
                  image={c.prizeImage}
                  alt=""
                  widths={[320]}
                  sizes="170px"
                  className="h-[150px] w-[170px] object-cover object-[center_30%] [mask-image:radial-gradient(ellipse_at_center,#000_52%,transparent_72%)]"
                />
              )}
              {i === 0 ? (
                <span className="font-script text-[42px] leading-none text-hbaac-pink [text-shadow:0_0_18px_rgba(255,62,165,0.6)]">{p.place}</span>
              ) : (
                <span className="text-[15px] font-bold uppercase tracking-[0.13em] text-hbaac-lilac">{p.place}</span>
              )}
              <span className={`${techFont(p.value)} tabular-nums ${i === 0 ? 'text-2xl md:text-[32px]' : 'text-xl md:text-[26px]'}`}>{p.value}</span>
              <span aria-hidden className={`hidden w-full justify-center rounded-t-[20px] pt-[18px] font-tech sm:flex ${look.block}`}>
                {i + 1}
              </span>
            </li>
          );
        })}
      </ol>
      {extras.length > 0 && (
        <ul className="mt-8 flex flex-col justify-center gap-5 sm:flex-row sm:flex-wrap">
          {extras.map((p, i) => (
            <li key={i} data-reveal style={revealDelay(i)} className="flex items-center justify-between gap-4 rounded-[20px] border border-hbaac-soft/25 bg-hbaac-card px-6 py-5 sm:w-[460px]">
              <span className="text-base font-bold">{p.place}</span>
              <span className={`shrink-0 ${techFont(p.value)} text-base tabular-nums text-hbaac-soft`}>{p.value}</span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

// --- 5 · Đơn vị tổ chức, bảo trợ chuyên môn ----------------------------------------

export function Partners({ c, tone }: { c: C; tone: Tone }) {
  return (
    <Section id="partners" tone={tone} className="md:!pb-16 md:!pt-[72px]">
      <div className="flex flex-col gap-8">
        {c.organizers.length > 0 && (
          <>
            <h2 className={`${TECH} text-center text-2xl tracking-[0.18em] md:text-[28px]`}><TechText text="Đơn vị tổ chức" /></h2>
            <ul className="grid gap-6 sm:grid-cols-2">
              {c.organizers.map((o, i) => (
                <li key={i} data-reveal style={revealDelay(i)}>
                  <Pic
                    image={o.image}
                    alt={o.caption}
                    widths={[640, 960]}
                    sizes="(min-width: 640px) 620px, 100vw"
                    className="aspect-[2/1] w-full rounded-[22px] border border-hbaac-soft/30 object-cover lg:aspect-auto lg:h-[300px]"
                  />
                </li>
              ))}
            </ul>
          </>
        )}
        {c.patrons.length > 0 && (
          <div className="flex flex-col items-center justify-center gap-5 pt-2 md:flex-row md:gap-7">
            <h3 className={`${TECH} text-base tracking-[0.19em] text-hbaac-soft`}><TechText text="Bảo trợ chuyên môn" /></h3>
            <ul className="flex flex-wrap justify-center gap-4 md:gap-7">
              {c.patrons.map((p, i) => (
                <li key={i} data-reveal style={revealDelay(i)}>
                  <LogoTile name={p.name} image={p.image} size="patron" />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Section>
  );
}

// --- 6 · Hội đồng giám khảo, training ---------------------------------------------

/**
 * As in the mock, a judge is their picture: the organisers' cards carry the name
 * and title on them, so the words are for screen readers and search only.
 */
export function Judges({ c, tone }: { c: C; tone: Tone }) {
  const t = c.training;
  return (
    <Section id="judges" tone={tone} className="md:!pb-16 md:!pt-[72px]">
      {c.judges.length > 0 && (
        <>
          <div className="mb-8 flex flex-col items-center gap-2.5 text-center">
            <h2 className={`${TECH} text-2xl tracking-[0.18em] md:text-[28px]`}><TechText text="Hội đồng giám khảo chung kết" /></h2>
            <p className="text-base text-hbaac-lilac">Chuyên gia và đại diện doanh nghiệp "cầm cân nảy mực" vòng Pitching &amp; Demonstration</p>
          </div>
          <ul className="grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4">
            {c.judges.map((j, i) => (
              <li key={i} data-reveal style={revealDelay(i)}>
                <Pic image={j.image} alt={j.title ? `${j.name}, ${j.title}` : j.name} widths={[320, 640]} sizes="(min-width: 1024px) 305px, 45vw" className="aspect-square w-full rounded-[20px] object-cover" />
                <p className="sr-only">
                  {j.name}
                  {j.title ? `, ${j.title}` : ''}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
      {t.title && (
        <div data-reveal className={`flex flex-col gap-6 rounded-3xl border border-hbaac-soft/25 bg-hbaac-card p-5 sm:flex-row sm:items-center sm:gap-8 ${c.judges.length ? 'mt-8' : ''}`}>
          {t.image && <Pic image={t.image} alt="" widths={[480, 800]} sizes="(min-width: 640px) 320px, 100vw" className="aspect-[2/1] w-full shrink-0 rounded-2xl object-cover sm:h-40 sm:w-80" />}
          <div className="flex flex-col gap-2">
            <span className="font-tech text-[13px] tracking-[0.23em] text-hbaac-soft">TRAINING</span>
            <p className="text-[22px] font-extrabold leading-snug">{t.title}</p>
            {t.body && <p className="text-[15px] leading-[1.6] text-hbaac-mist">{t.body}</p>}
          </div>
        </div>
      )}
    </Section>
  );
}

// --- B1 · Đã đóng đơn (the season is over) -------------------------------------------

export function ClosedBand({ c }: { c: C }) {
  const note = c.closingNote || `Cảm ơn các đội, giám khảo và nhà tài trợ đã đồng hành cùng mùa ${c.season}. Hẹn gặp lại ở mùa sau!`;
  const small = (cls: string) => cls.replace('min-h-[54px]', 'min-h-[52px]').replace('text-base', 'text-[15px]').replace('px-7', 'px-6');
  return (
    <div data-reveal className="relative flex w-full flex-col gap-6 rounded-[28px] border border-hbaac-soft/35 bg-hbaac-card px-6 py-7 lg:flex-row lg:items-center lg:justify-between lg:gap-10 lg:px-11 lg:py-8">
      <div className="flex flex-col gap-3">
        <span className="self-start rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.17em] text-hbaac-lilac">Mùa {c.season} đã kết thúc</span>
        <h2 className={`${TECH} text-xl leading-[1.35] tracking-[0.1em] sm:text-2xl lg:text-[30px]`}><TechText text="Đã đóng đơn đăng ký HBAAC" /></h2>
        <p className="max-w-[620px] text-base leading-[1.55] text-hbaac-mist">{note}</p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-3">
        {c.contact.fanpageUrl && (
          <a href={c.contact.fanpageUrl} target="_blank" rel="noreferrer noopener" className={small(PRIMARY)}>
            Nhận tin mùa sau
          </a>
        )}
        <a href={c.summaryUrl || '/news?category=events'} {...(c.summaryUrl ? { target: '_blank', rel: 'noreferrer noopener' } : {})} className={small(SECONDARY)}>
          Đọc bài tổng kết
        </a>
      </div>
    </div>
  );
}

// --- B2 · Top finalists -----------------------------------------------------------

export function Finalists({ c, tone, phase }: { c: C; tone: Tone; phase: HbaacPhase }) {
  const n = c.finalists.length;
  return (
    <Section id="finalists" tone={tone} className="md:!pb-16 md:!pt-[72px]">
      <div className="mb-9 flex flex-col items-center gap-1 text-center">
        <h2 className="font-tech text-2xl tracking-[0.17em] sm:text-3xl md:text-4xl">TOP {n} FINALISTS</h2>
        <p className="-mt-1 font-script text-[40px] leading-none text-hbaac-pink">{countWord(n)} đội vào chung kết</p>
      </div>
      <ul className={`grid grid-cols-2 gap-[18px] ${n >= 5 ? 'md:grid-cols-3 lg:grid-cols-5' : n === 4 ? 'md:grid-cols-4' : 'md:grid-cols-3'}`}>
        {c.finalists.map((f, i) => (
          <li key={i} data-reveal style={revealDelay(i)} className="flex flex-col overflow-hidden rounded-[22px] border border-hbaac-soft/30 bg-hbaac-card">
            {f.image && <Pic image={f.image} alt={`Đội ${f.team}`} widths={[320, 640]} sizes="(min-width: 1024px) 240px, 45vw" className="aspect-square w-full object-cover" />}
            <div className="flex flex-1 flex-col gap-1.5 px-[18px] pb-[18px] pt-4">
              {f.award && <span className="text-xs font-bold uppercase tracking-[0.15em] text-hbaac-soft">{f.award}</span>}
              <span className="text-[15px] uppercase">
                <TechText text={f.team} />
              </span>
              {f.schools && <span className="text-[13px] text-hbaac-lilac">{f.schools}</span>}
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

// --- 7 · Hỏi đáp, liên hệ ---------------------------------------------------------

/** One way to reach the organisers: an icon, what it is, then the value itself. */
function ContactRow({ icon, label, value, href, external }: { icon: ReactNode; label: string; value: ReactNode; href?: string; external?: boolean }) {
  const body = (
    <>
      <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-hbaac-pink/15 text-hbaac-soft">
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-xs font-medium text-hbaac-dim">{label}</span>
        <span className="text-[15px] font-semibold leading-snug text-white">{value}</span>
      </span>
      {href && <ArrowUpRight aria-hidden size={18} className="shrink-0 text-hbaac-dim transition-[color,transform] duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-hbaac-soft motion-reduce:transition-none" />}
    </>
  );
  const box = 'flex items-center gap-3 rounded-2xl border border-hbaac-soft/15 bg-hbaac-card px-4 py-3';
  return (
    <li>
      {href ? (
        <a
          href={href}
          {...(external ? { target: '_blank', rel: 'noreferrer noopener' } : {})}
          className={`group ${box} transition-colors hover:border-hbaac-soft/40 hover:bg-hbaac-line/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white`}
        >
          {body}
        </a>
      ) : (
        <div className={box}>{body}</div>
      )}
    </li>
  );
}

export function FaqContact({ c, tone }: { c: C; tone: Tone }) {
  const { mailbox, fanpageUrl, location } = c.contact;
  // The chat with the page itself, not its wall: a question is asked there.
  const chat = fanpageUrl ? messengerLink(fanpageUrl) : null;
  const [user, domain] = mailbox.split('@');
  return (
    <Section id="faq" tone={tone} className="md:!pb-12 md:!pt-[72px]">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,432px)_1fr] lg:gap-16">
        <div className="flex flex-col gap-4">
          <p className={`${TECH} text-sm tracking-[0.28em] text-hbaac-soft`}><TechText text="Hỏi đáp" /></p>
          <h2 className="text-balance text-3xl font-extrabold leading-[1.2] md:text-[38px]">Bạn còn thắc mắc về cuộc thi?</h2>
          {(mailbox || fanpageUrl || location) && (
            <>
              <p className="text-base leading-[1.6] text-hbaac-mist">Không thấy câu trả lời, nhắn Fanpage hoặc gửi email cho Ban tổ chức.</p>
              <ul className="flex flex-col gap-2.5 pt-2">
                {fanpageUrl && (
                  <ContactRow
                    icon={<MessageCircle size={20} />}
                    label={chat ? 'Nhắn tin qua Messenger' : 'Fanpage'}
                    value="Fanpage HBAC"
                    href={chat ?? fanpageUrl}
                    external
                  />
                )}
                {mailbox && (
                  <ContactRow
                    icon={<Mail size={20} />}
                    label="Email Ban tổ chức"
                    // Breaks after the @ when it must, never inside a word.
                    value={<span className="break-words text-sm">{user}<wbr />@{domain}</span>}
                    href={`mailto:${mailbox}`}
                  />
                )}
                {location && <ContactRow icon={<MapPin size={20} />} label="Địa điểm" value={location} />}
              </ul>
            </>
          )}
        </div>
        <div className="flex flex-col gap-3">
          {c.faq.map((f, i) => (
            <details key={i} className="group overflow-hidden rounded-[18px] border border-hbaac-soft/20 bg-hbaac-card" open={i === 0}>
              <summary className="flex min-h-[60px] cursor-pointer list-none items-center justify-between gap-4 px-[22px] py-4 text-[17px] font-bold marker:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white [&::-webkit-details-marker]:hidden">
                {f.q}
                {/* A plus whose upright bar turns flat: it becomes the minus, smoothly. */}
                <span aria-hidden className="relative h-4 w-4 shrink-0">
                  <span className="absolute left-0 top-1/2 h-0.5 w-4 -translate-y-1/2 rounded-full bg-hbaac-soft" />
                  <span className="absolute left-1/2 top-0 h-4 w-0.5 -translate-x-1/2 rounded-full bg-hbaac-soft transition-transform duration-300 group-open:rotate-90 motion-reduce:transition-none" />
                </span>
              </summary>
              <p className="faq-body px-[22px] pb-[18px] text-[15px] leading-[1.65] text-hbaac-mist">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </Section>
  );
}
