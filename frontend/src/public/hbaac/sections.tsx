import { timelineState, vnDayMonth, vnTime, type CompetitionContent } from '@hbac/contract';
import { CheckCircle2, ChevronDown, Circle, CircleDot, ExternalLink, Mail, MapPin, MessageCircle, Trophy } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatVnd, prizeTotal } from '../../lib/prizes';
import { revealDelay } from '../components/motion';
import { PhotoCarousel } from './Gallery';
import type { HbaacPhase } from './phase';
import { vnClock, vnDate } from './phase';
import { LogoTile, Pic, PRIMARY, SECONDARY, Section, Title, type Tone } from './ui';

type C = CompetitionContent;

/** The competition's full name, the banner heading. */
export const HBAAC_FULL_NAME = 'HUST Business Analytics & AI Challenge';

// --- Banner -------------------------------------------------------------------

export function Hero({ c, phase, label }: { c: C; phase: HbaacPhase; label: string }) {
  const last = c.timeline[c.timeline.length - 1];
  const registering = phase === 'open';
  const live = phase === 'open' || phase === 'running';

  return (
    <section id="top" className="relative isolate overflow-hidden bg-hbaac-ink text-white">
      {c.keyVisual && (
        <Pic
          image={c.keyVisual}
          alt=""
          priority
          widths={[640, 1100]}
          sizes="(min-width: 768px) 58vw, 100vw"
          className="absolute inset-y-0 right-0 -z-20 h-full w-full object-cover object-top opacity-45 md:w-[58%] md:opacity-100"
        />
      )}
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-hbaac-ink via-hbaac-ink/85 to-hbaac-ink/40 md:bg-gradient-to-r md:from-hbaac-ink md:from-40% md:via-hbaac-ink/60 md:to-transparent" />

      <div className="mx-auto flex min-h-[calc(100svh-4rem)] w-full max-w-6xl flex-col justify-center gap-6 px-4 py-16 md:px-6 md:py-20">
        <div className="flex flex-wrap items-center gap-3">
          <span
            role="status"
            className="inline-flex items-center gap-2 rounded-full border border-hbaac-pink/50 bg-hbaac-pink/15 px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider text-hbaac-pale sm:text-sm"
          >
            {live && <span aria-hidden className="h-2 w-2 rounded-full bg-hbaac-pink shadow-[0_0_0_4px_rgba(255,62,165,0.25)] motion-safe:animate-pulse" />}
            {label}
          </span>
          {phase !== 'over' && <span className="text-xs font-bold uppercase tracking-[0.3em] text-hbaac-dim">Mùa {c.season}</span>}
        </div>

        <h1 className="flex flex-col" aria-label={HBAAC_FULL_NAME}>
          <span aria-hidden className="font-tech text-[1.45rem] leading-tight tracking-[0.12em] sm:text-4xl lg:text-5xl">HUST BUSINESS</span>
          <span aria-hidden className="font-tech text-[1.45rem] leading-tight tracking-[0.12em] sm:text-4xl lg:text-5xl">ANALYTICS &amp; AI</span>
          <span
            aria-hidden
            className="ml-10 font-script text-6xl leading-[0.95] text-hbaac-pink [text-shadow:0_0_24px_rgba(255,62,165,0.65)] sm:ml-24 sm:text-7xl lg:text-8xl"
          >
            Challenge
          </span>
        </h1>

        <p className="max-w-xl text-pretty text-base leading-relaxed text-hbaac-mist sm:text-lg">{c.tagline}</p>

        <div className="flex flex-wrap gap-3" data-testid="competition-cta" data-state={phase}>
          {registering ? (
            <a href={c.registerUrl} target="_blank" rel="noreferrer noopener" className={PRIMARY}>
              Đăng ký dự thi <ExternalLink size={16} />
            </a>
          ) : phase === 'over' && c.recapVideoUrl ? (
            <a href="#recap" className={PRIMARY}>
              Xem recap mùa {c.season}
            </a>
          ) : (
            <span className="inline-flex min-h-12 items-center rounded-full bg-white/10 px-7 text-base font-bold ring-1 ring-white/25">
              {phase === 'before' ? `Mở đăng ký từ ${vnDayMonth(c.opensAt)}` : phase === 'over' ? `Mùa ${c.season} đã khép lại` : 'Đã đóng đăng ký'}
            </span>
          )}
          <a href={phase === 'over' && c.finalists.length ? '#finalists' : '#agenda'} className={SECONDARY}>
            {phase === 'over' && c.finalists.length ? 'Xem kết quả' : 'Xem thể thức'}
          </a>
        </div>

        <dl className="grid max-w-2xl grid-cols-2 gap-x-8 gap-y-4 pt-4 sm:flex sm:flex-wrap">
          <Fact label="Đăng ký">
            {vnDayMonth(c.opensAt)} – {vnDate(c.closesAt)}
          </Fact>
          {last && (
            <Fact label={last.title}>
              {vnClock(last.at) ? `${vnClock(last.at)} · ` : ''}
              {vnDate(last.at)}
            </Fact>
          )}
        </dl>
      </div>

      <a
        href="#about"
        className="absolute bottom-5 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-1 text-xs font-bold uppercase tracking-[0.25em] text-hbaac-lilac hover:text-white md:flex [@media(max-height:700px)]:hidden"
      >
        Khám phá
        <ChevronDown size={18} className="motion-safe:animate-bounce" />
      </a>
    </section>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-bold uppercase tracking-widest text-hbaac-dim">{label}</dt>
      <dd className="mt-1 text-base font-bold tabular-nums sm:text-lg">{children}</dd>
    </div>
  );
}

// --- About: pictures, introduction, figures -----------------------------------

export function About({ c, tone }: { c: C; tone: Tone }) {
  const hasPhotos = c.photos.length > 0;
  return (
    <Section id="about" tone={tone}>
      {(hasPhotos || c.intro) && (
        <div className={`grid items-center gap-8 md:gap-14 ${hasPhotos ? 'md:grid-cols-[1.15fr_1fr]' : ''}`}>
          {hasPhotos && <PhotoCarousel photos={c.photos} />}
          <div className={`flex flex-col gap-4 ${hasPhotos ? '' : 'mx-auto max-w-3xl text-center'}`}>
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-hbaac-soft">Thông tin cuộc thi</p>
            <h2 className="text-balance font-display text-3xl font-extrabold leading-tight md:text-4xl">HBAAC {c.season}</h2>
            {c.intro && <p className="text-pretty text-base leading-relaxed text-hbaac-mist md:text-lg">{c.intro}</p>}
            <ul className={`flex flex-wrap gap-2 pt-1 ${hasPhotos ? '' : 'justify-center'}`}>
              {c.highlights.map((h, i) => (
                <li key={i} className="rounded-full bg-hbaac-violet/20 px-3.5 py-1.5 text-sm font-semibold text-hbaac-mist">
                  {h.title}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {c.stats.length > 0 && (
        <div className={hasPhotos || c.intro ? 'mt-16 md:mt-20' : ''}>
          <h3 className="mb-6 text-center font-display text-sm font-extrabold uppercase tracking-[0.3em] text-hbaac-lilac md:mb-8">Những con số ấn tượng</h3>
          <dl className={`grid grid-cols-2 gap-3 sm:gap-5 ${c.stats.length >= 4 ? 'md:grid-cols-4' : c.stats.length === 3 ? 'md:grid-cols-3' : ''}`}>
            {c.stats.map((s, i) => (
              <div key={i} data-reveal style={revealDelay(i)} className="flex flex-col-reverse items-center gap-1.5 rounded-3xl bg-hbaac-card px-3 py-6 text-center ring-1 ring-hbaac-soft/25 sm:py-8">
                <dt className="text-sm text-hbaac-lilac sm:text-base">{s.label}</dt>
                <dd className="font-display text-3xl font-extrabold tabular-nums tracking-tight text-hbaac-pink [text-shadow:0_0_18px_rgba(255,62,165,0.45)] sm:text-4xl lg:text-5xl">
                  {s.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </Section>
  );
}

// --- Registration ------------------------------------------------------------

export function Register({ c, now, tone }: { c: C; now: number; tone: Tone }) {
  const left = Math.max(0, vnTime(c.closesAt) - now);
  const units: Array<[number, string]> = [
    [Math.floor(left / 86_400_000), 'ngày'],
    [Math.floor((left % 86_400_000) / 3_600_000), 'giờ'],
    [Math.floor((left % 3_600_000) / 60_000), 'phút'],
  ];
  return (
    <Section id="register" tone={tone}>
      <div className={`grid items-center gap-10 ${c.registerPoster ? 'md:grid-cols-[1fr_20rem]' : ''}`}>
        <div className="flex flex-col gap-5">
          <div>
            <p className="font-display text-2xl font-extrabold uppercase tracking-[0.08em] sm:text-3xl md:text-4xl">Đơn đăng ký</p>
            <p className="mt-1 font-script text-4xl leading-none text-hbaac-pink md:text-5xl">mùa {c.season}</p>
          </div>
          <p className="max-w-xl text-base leading-relaxed text-hbaac-mist">
            Đăng ký theo đội qua đơn của Ban tổ chức. Đơn đóng lúc {vnClock(c.closesAt) || '23:59'} ngày {vnDate(c.closesAt)}.
          </p>
          <div className="flex w-fit flex-col gap-2 rounded-3xl border border-hbaac-pink/40 bg-hbaac-pink/10 px-5 py-4" aria-label="Thời gian còn lại">
            <span className="text-xs font-bold uppercase tracking-widest text-hbaac-soft">Đơn đóng sau</span>
            <div className="flex gap-5">
              {units.map(([v, u]) => (
                <span key={u} className="flex flex-col items-center">
                  <span className="font-display text-3xl font-extrabold tabular-nums sm:text-4xl">{String(v).padStart(2, '0')}</span>
                  <span className="text-xs text-hbaac-lilac">{u}</span>
                </span>
              ))}
            </div>
          </div>
          <a href={c.registerUrl} target="_blank" rel="noreferrer noopener" className={`${PRIMARY} w-fit`}>
            Mở đơn đăng ký <ExternalLink size={16} />
          </a>
        </div>
        {c.registerPoster && (
          <a href={c.registerUrl} target="_blank" rel="noreferrer noopener" className="mx-auto block w-full max-w-xs overflow-hidden rounded-3xl ring-1 ring-hbaac-soft/35 transition-transform hover:-translate-y-1 motion-reduce:transition-none">
            <Pic image={c.registerPoster} alt={`Poster đăng ký HBAAC ${c.season}, có mã QR tới đơn đăng ký`} widths={[480, 640]} sizes="320px" className="aspect-square w-full object-cover" />
          </a>
        )}
      </div>
    </Section>
  );
}

// --- Rounds -------------------------------------------------------------------

export function Agenda({ c, now, tone }: { c: C; now: number; tone: Tone }) {
  const states = timelineState(c.timeline, now);
  return (
    <Section id="agenda" tone={tone}>
      <Title tech="AGENDA" script={`${c.highlights.length} vòng thi`} />
      <ol className="grid gap-5 md:grid-cols-3">
        {c.highlights.map((h, i) => (
          <li key={i} className="relative flex flex-col gap-3 overflow-hidden rounded-3xl bg-gradient-to-b from-hbaac-card to-hbaac-deep p-6 ring-1 ring-hbaac-soft/30 md:p-7">
            <span
              aria-hidden
              className="pointer-events-none absolute -right-2 -top-6 select-none font-tech text-[7.5rem] leading-none text-white/[0.06]"
            >
              {i + 1}
            </span>
            <h3 className="text-xl font-extrabold leading-snug md:text-2xl">{h.title}</h3>
            <p className="text-sm leading-relaxed text-hbaac-mist md:text-base">{h.body}</p>
          </li>
        ))}
      </ol>

      {c.timeline.length > 0 && (
        <div className="mt-8 rounded-3xl bg-hbaac-ink/50 p-4 ring-1 ring-white/10 sm:p-5">
          <p className="text-xs font-bold uppercase tracking-widest text-hbaac-dim">Các mốc</p>
          {/* Names only, no dates (decided 26/09/2026); the dates still decide each state. */}
          <ol className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
            {c.timeline.map((t, i) => (
              <li
                key={i}
                data-state={states[i]}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold ${
                  states[i] === 'current'
                    ? 'bg-hbaac-hot text-white shadow-[0_0_18px_rgba(255,62,165,0.45)]'
                    : states[i] === 'done'
                      ? 'bg-white/5 text-hbaac-dim'
                      : 'bg-white/10 text-white'
                }`}
              >
                {states[i] === 'done' ? <CheckCircle2 size={15} /> : states[i] === 'current' ? <CircleDot size={15} /> : <Circle size={15} className="text-hbaac-dim" />}
                {t.title}
                {states[i] === 'current' && <span className="sr-only"> (đang diễn ra)</span>}
              </li>
            ))}
          </ol>
        </div>
      )}
    </Section>
  );
}

// --- Prizes ------------------------------------------------------------------

/** Podium blocks by place (0 = first): heights and colours; first stands in the middle from sm. */
const PODIUM = [
  { block: 'h-40 sm:h-48 bg-gradient-to-b from-hbaac-pink to-hbaac-hot/70 shadow-[0_0_40px_rgba(255,62,165,0.35)]', order: 'sm:order-2', big: true },
  { block: 'h-28 sm:h-36 bg-gradient-to-b from-hbaac-violet to-hbaac-line', order: 'sm:order-1', big: false },
  { block: 'h-24 sm:h-28 bg-gradient-to-b from-hbaac-violet/80 to-hbaac-line/80', order: 'sm:order-3', big: false },
];

export function Prizes({ c, tone }: { c: C; tone: Tone }) {
  const total = prizeTotal(c.prizes);
  const podium = c.prizes.slice(0, 3);
  const extras = c.prizes.slice(3);
  return (
    <Section id="prizes" tone={tone}>
      <Title title="Cơ cấu giải thưởng" script={total ? `tổng ${formatVnd(total)}` : undefined} />
      <ol className="mx-auto grid max-w-4xl grid-cols-1 gap-4 sm:grid-cols-3 sm:items-end sm:gap-5">
        {podium.map((p, i) => {
          const look = PODIUM[i]!;
          return (
            <li key={i} data-reveal style={revealDelay(i)} className={`flex flex-col items-center gap-2 text-center ${look.order}`}>
              {i === 0 && <Trophy size={40} className="text-hbaac-pale drop-shadow-[0_0_12px_rgba(255,62,165,0.8)]" aria-hidden />}
              <span className={i === 0 ? 'font-script text-4xl leading-none text-hbaac-pink' : 'text-sm font-bold uppercase tracking-widest text-hbaac-lilac'}>{p.place}</span>
              <span className={`font-display font-extrabold tabular-nums ${look.big ? 'text-3xl md:text-4xl' : 'text-2xl md:text-3xl'}`}>{p.value}</span>
              <span aria-hidden className={`mt-2 hidden w-full items-start justify-center rounded-t-3xl pt-4 font-tech text-4xl text-white/85 sm:flex ${look.block}`}>
                {i + 1}
              </span>
            </li>
          );
        })}
      </ol>
      {extras.length > 0 && (
        <ul className={`mx-auto mt-6 grid max-w-4xl gap-3 ${extras.length > 1 ? 'sm:grid-cols-2' : ''}`}>
          {extras.map((p, i) => (
            <li key={i} className="flex items-center justify-between gap-4 rounded-2xl bg-hbaac-card px-5 py-4 ring-1 ring-hbaac-soft/25">
              <span className="font-semibold">{p.place}</span>
              <span className="shrink-0 font-bold tabular-nums text-hbaac-soft">{p.value}</span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

// --- People and partners -----------------------------------------------------

export function Judges({ c, tone }: { c: C; tone: Tone }) {
  const t = c.training;
  return (
    <Section id="judges" tone={tone}>
      {c.judges.length > 0 && (
        <>
          <Title title="Hội đồng giám khảo" kicker="Chung kết" />
          <ul className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
            {c.judges.map((j, i) => (
              <li key={i} data-reveal style={revealDelay(i)} className="flex flex-col gap-3">
                <Pic image={j.image} alt={j.name} widths={[320, 640]} sizes="(min-width: 1024px) 280px, 45vw" className="aspect-square w-full rounded-3xl object-cover" />
                <div>
                  <p className="font-bold leading-snug">{j.name}</p>
                  {j.title && <p className="mt-1 text-sm leading-relaxed text-hbaac-lilac">{j.title}</p>}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {t.title && (
        <div className={`flex flex-col gap-5 rounded-3xl bg-hbaac-card p-5 ring-1 ring-hbaac-soft/25 sm:flex-row sm:items-center sm:p-6 ${c.judges.length ? 'mt-12' : ''}`}>
          {t.image && <Pic image={t.image} alt="" widths={[480, 800]} sizes="(min-width: 640px) 320px, 100vw" className="aspect-[2/1] w-full shrink-0 rounded-2xl object-cover sm:w-80" />}
          <div className="flex flex-col gap-2">
            <span className="font-tech text-xs tracking-[0.3em] text-hbaac-soft">TRAINING</span>
            <p className="text-xl font-extrabold">{t.title}</p>
            {t.body && <p className="text-sm leading-relaxed text-hbaac-mist md:text-base">{t.body}</p>}
          </div>
        </div>
      )}
    </Section>
  );
}

export function Partners({ c, tone }: { c: C; tone: Tone }) {
  return (
    <Section id="partners" tone={tone}>
      {c.organizers.length > 0 && (
        <>
          <Title title="Đơn vị tổ chức" />
          <ul className="grid gap-5 sm:grid-cols-2">
            {c.organizers.map((o, i) => (
              <li key={i}>
                <Pic image={o.image} alt={o.caption} widths={[640, 960]} sizes="(min-width: 640px) 560px, 100vw" className="aspect-[2/1] w-full rounded-3xl object-cover ring-1 ring-hbaac-soft/30" />
              </li>
            ))}
          </ul>
        </>
      )}
      {c.patrons.length > 0 && (
        <div className={`flex flex-col items-center gap-4 ${c.organizers.length ? 'mt-12' : ''}`}>
          <h3 className="font-display text-sm font-extrabold uppercase tracking-[0.3em] text-hbaac-soft">Bảo trợ chuyên môn</h3>
          <ul className="flex flex-wrap justify-center gap-3 sm:gap-4">
            {c.patrons.map((p, i) => (
              <li key={i}>
                <LogoTile name={p.name} image={p.image} big />
              </li>
            ))}
          </ul>
        </div>
      )}
    </Section>
  );
}

export function Sponsors({ c, tone }: { c: C; tone: Tone }) {
  // Everyone who stood behind the season, each once: the tiers and the expert patrons.
  const count = new Set([...c.sponsorTiers.flatMap((t) => t.logos), ...c.patrons].map((l) => l.name.toLowerCase())).size;
  return (
    <Section id="sponsors" tone={tone}>
      <Title title="Nhà tài trợ và đồng hành" script={count > 1 ? `${count} đơn vị đồng hành` : undefined} />
      <div className="flex flex-col gap-8 md:gap-6">
        {c.sponsorTiers.map((t, i) => (
          <div key={i} className="flex flex-col gap-3 md:flex-row md:items-center md:gap-6">
            <h3 className={`shrink-0 text-xs font-extrabold uppercase tracking-[0.2em] md:w-52 ${i === 0 ? 'text-brand-300' : 'text-hbaac-soft'}`}>{t.tier}</h3>
            <ul className="flex flex-wrap gap-3">
              {t.logos.map((l, k) => (
                <li key={k}>
                  <LogoTile name={l.name} image={l.image} big={i === 0} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Section>
  );
}

export function Finalists({ c, tone, phase }: { c: C; tone: Tone; phase: HbaacPhase }) {
  const n = c.finalists.length;
  return (
    <Section id="finalists" tone={tone}>
      <Title tech={`TOP ${n} FINALISTS`} script={phase === 'over' ? 'kết quả chung kết' : 'các đội vào chung kết'} />
      <ul className={`grid grid-cols-2 gap-4 sm:gap-5 ${n >= 5 ? 'md:grid-cols-3 lg:grid-cols-5' : n === 4 ? 'md:grid-cols-4' : 'md:grid-cols-3'}`}>
        {c.finalists.map((f, i) => (
          <li key={i} className="flex flex-col overflow-hidden rounded-3xl bg-hbaac-card ring-1 ring-hbaac-soft/25">
            {f.image && <Pic image={f.image} alt={`Đội ${f.team}`} widths={[320, 640]} sizes="(min-width: 1024px) 220px, 45vw" className="aspect-square w-full object-cover" />}
            <div className="flex flex-1 flex-col gap-1.5 p-4">
              {f.award && <span className="text-xs font-extrabold uppercase tracking-wider text-hbaac-soft">{f.award}</span>}
              <span className="font-display text-base font-extrabold uppercase leading-snug tracking-wide">{f.team}</span>
              {f.schools && <span className="text-sm text-hbaac-lilac">{f.schools}</span>}
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

// --- Questions and contact ----------------------------------------------------

export function FaqContact({ c, tone }: { c: C; tone: Tone }) {
  const { mailbox, fanpageUrl, location } = c.contact;
  const hasContact = Boolean(mailbox || fanpageUrl || location);
  const row =
    'flex min-h-12 items-center gap-3 rounded-2xl bg-hbaac-card px-4 py-3 text-sm font-semibold ring-1 ring-hbaac-soft/20';
  return (
    <Section id="faq" tone={tone}>
      <div className={`grid gap-10 ${hasContact ? 'md:grid-cols-[22rem_1fr] md:gap-14' : ''}`}>
        <div className="flex flex-col gap-4">
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-hbaac-soft">Hỏi đáp</p>
          <h2 className="text-balance font-display text-3xl font-extrabold leading-tight md:text-4xl">Bạn còn thắc mắc về cuộc thi?</h2>
          {hasContact && (
            <>
              <p className="text-base leading-relaxed text-hbaac-mist">Không thấy câu trả lời, hãy nhắn Fanpage hoặc gửi thư cho Ban tổ chức.</p>
              <ul className="flex flex-col gap-2.5 pt-1">
                {fanpageUrl && (
                  <li>
                    <a href={fanpageUrl} target="_blank" rel="noreferrer noopener" className={`${row} transition-colors hover:bg-hbaac-line/60`}>
                      <MessageCircle size={18} className="shrink-0 text-hbaac-soft" /> Fanpage HBAC
                    </a>
                  </li>
                )}
                {mailbox && (
                  <li>
                    <a href={`mailto:${mailbox}`} className={`${row} transition-colors hover:bg-hbaac-line/60`}>
                      <Mail size={18} className="shrink-0 text-hbaac-soft" />
                      {/* Breaks after the @ when it must, never inside a word. */}
                      <span className="min-w-0 break-normal">
                        {mailbox.split('@')[0]}
                        <wbr />@{mailbox.split('@')[1]}
                      </span>
                    </a>
                  </li>
                )}
                {location && (
                  <li className={row}>
                    <MapPin size={18} className="shrink-0 text-hbaac-soft" /> {location}
                  </li>
                )}
              </ul>
            </>
          )}
        </div>
        <div className="flex flex-col gap-3">
          {c.faq.map((f, i) => (
            <details key={i} className="group rounded-2xl bg-hbaac-card ring-1 ring-hbaac-soft/20" open={i === 0}>
              <summary className="flex cursor-pointer list-none items-start justify-between gap-4 p-5 text-base font-bold marker:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white [&::-webkit-details-marker]:hidden">
                {f.q}
                <ChevronDown size={18} className="mt-0.5 shrink-0 text-hbaac-soft transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" />
              </summary>
              <p className="faq-body -mt-1 px-5 pb-5 text-sm leading-relaxed text-hbaac-mist md:text-base">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </Section>
  );
}
