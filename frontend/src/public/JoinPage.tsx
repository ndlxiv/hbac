import { registrationState, timelineState, vnDayMonth } from '@hbac/contract';
import {
  CalendarCheck, CheckCircle2, FolderKanban, Home, GraduationCap, Handshake, HelpCircle, Lightbulb, Rocket, Route, Sparkles, Trophy, UserSearch, Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { SITE_TITLE, useDocumentTitle } from '../hooks/use-document-title';
import { publicPaths } from '../routes/paths';
import { useNow } from '../hooks/use-now';
import { usePublicSiteContent } from '../services/public-queries';
import { BackHome } from './components/BackHome';
import { ClosingCta, EventHero, EventSection, FaqList, Journey } from './components/event';
import { Skeleton } from './components/Skeleton';
import { SocialButtons } from './components/SocialLinks';
import { revealDelay } from './components/motion';

/**
 * Tuyển thành viên, the club's own page (it used to be a block at the foot of
 * the home page). Same design as /hbaac.
 *
 * With the round switched off the address stays (a link shared last season must not
 * be dead) but shows only that the round is closed, where to follow the club and the
 * way home: none of the round's content, no form (decided 17/10/2026; the server keeps
 * it out of the index and the sitemap). The process, with dates, only shows during a
 * round: applicants need the deadline, unlike the competition page.
 */

/** Each benefit position keeps its icon. */
const BENEFIT_ICONS = [GraduationCap, FolderKanban, Trophy, Handshake, Lightbulb, Rocket];

type Tone = 'white' | 'grey';

export function JoinPage() {
  const { content } = usePublicSiteContent();
  useDocumentTitle(content && !content.recruitment.enabled ? `Đợt tuyển thành viên đã đóng | ${SITE_TITLE}` : `Tuyển thành viên | ${SITE_TITLE}`);
  const now = useNow();

  if (!content) {
    return (
      <div className="min-h-hero mx-auto w-full max-w-5xl space-y-6 px-4 py-16 md:px-6">
        <Skeleton className="h-64" />
        <Skeleton className="h-40" />
      </div>
    );
  }

  const r = content.recruitment;
  if (!r.enabled) return <RecruitmentClosed />;
  // 'idle' = no round announced (the switch is off).
  const phase = r.enabled ? registrationState(r.opensAt, r.closesAt, now) : 'idle';
  const states = timelineState(r.steps, now);

  // Parts that have content, then alternate backgrounds in the order they appear.
  const parts = [
    r.benefits.length > 0 && 'benefits',
    r.audience.length > 0 && 'audience',
    r.enabled && r.steps.length > 0 && 'process',
    r.faq.length > 0 && 'faq',
  ].filter(Boolean) as string[];
  const tone = (id: string): Tone => (parts.indexOf(id) % 2 === 0 ? 'white' : 'grey');

  const apply = (
    <a
      href={r.applyUrl}
      target="_blank"
      rel="noreferrer noopener"
      className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-navy-900 transition-transform hover:scale-[1.02] active:scale-[0.98]"
    >
      <CalendarCheck size={16} /> Đăng ký ngay
    </a>
  );
  const deadline = `Hạn nộp ${vnDayMonth(r.closesAt)} lúc ${r.closesAt.slice(11)}`;

  return (
    <>
      <EventHero
        back={<BackHome tone="onDark" />}
        badge={
          <>
            <Users size={12} /> {phase === 'idle' ? 'Tuyển thành viên' : `Tuyển thành viên mùa ${r.season}`}
          </>
        }
        title="Tham gia HBAC"
        lead={r.intro}
        stats={content.about.stats}
        next={parts[0] ?? 'faq'}
        action={
          <div data-testid="recruitment-cta" data-state={phase} className="flex flex-col items-center gap-3">
            {phase === 'open' ? (
              <>
                {apply}
                <span className="text-sm font-medium text-brand-100/90">{deadline}</span>
              </>
            ) : (
              <span className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-6 py-3 text-sm font-bold text-white ring-1 ring-white/25">
                {phase === 'before'
                  ? `Mở đơn từ ${vnDayMonth(r.opensAt)}`
                  : phase === 'closed'
                    ? `Đợt tuyển ${r.season} đã đóng đơn`
                    : 'Hiện chưa mở đợt tuyển'}
              </span>
            )}
          </div>
        }
      />

      {r.benefits.length > 0 && (
        <EventSection id="benefits" tone={tone('benefits')} icon={Sparkles} eyebrow="Vì sao chọn HBAC" title="Vào HBAC, bạn được gì">
          {/* A row to swipe on phones (keeps the part to one screen), a grid from sm. */}
          {/* Focusable, so the row can be scrolled from the keyboard too (axe: scrollable-region-focusable). */}
          <div
            tabIndex={0}
            role="region"
            aria-label="Quyền lợi khi vào HBAC"
            className={`no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:snap-none sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0 sm:grid-cols-2 ${
              r.benefits.length === 3 || r.benefits.length > 4 ? 'lg:grid-cols-3' : ''
            }`}
          >
            {r.benefits.map((b, i) => {
              const Icon = BENEFIT_ICONS[i] ?? Sparkles;
              return (
                <div
                  key={i}
                  data-reveal
                  style={revealDelay(i)}
                  className="flex w-[82%] shrink-0 snap-start flex-col gap-3 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:w-auto sm:flex-row sm:gap-4 sm:p-6 dark:border-navy-700 dark:bg-navy-800"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                    <Icon size={20} />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">{b.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{b.body}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </EventSection>
      )}

      {r.audience.length > 0 && (
        <EventSection id="audience" tone={tone('audience')} icon={UserSearch} eyebrow="Chân dung thành viên" title="Chúng tôi tìm ai" width="max-w-6xl">
          <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.1fr]">
            <ul className="space-y-3">
              {r.audience.map((line, i) => (
                <li key={i} data-reveal style={revealDelay(i)} className="flex items-start gap-3 text-base text-slate-700 dark:text-slate-200">
                  <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-emerald-500" />
                  {line}
                </li>
              ))}
            </ul>
            {/* The members' photo, laptops only: phones keep the part to one screen. */}
            <figure data-reveal className="hidden lg:block">
              <picture>
                <source media="(min-width: 1024px)" srcSet="/images/hero-members-800.webp 800w, /images/hero-members-1200.webp 1200w" sizes="560px" />
                <img
                  src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="
                  width={1200}
                  height={800}
                  alt="Thành viên HBAC"
                  loading="lazy"
                  decoding="async"
                  className="aspect-[3/2] w-full rounded-3xl object-cover shadow-xl ring-1 ring-slate-200 dark:ring-navy-700"
                />
              </picture>
            </figure>
          </div>
        </EventSection>
      )}

      {r.enabled && r.steps.length > 0 && (
        <EventSection id="process" tone={tone('process')} icon={Route} eyebrow={`Mùa ${r.season}`} title="Quy trình tuyển">
          <Journey stages={r.steps.map((s, i) => ({ title: s.title, meta: vnDayMonth(s.at), state: states[i] }))} />
        </EventSection>
      )}

      {r.faq.length > 0 && (
        <EventSection id="faq" tone={tone('faq')} icon={HelpCircle} eyebrow="Hỏi đáp" title="Câu hỏi thường gặp">
          <FaqList items={r.faq} />
        </EventSection>
      )}

      {phase === 'open' ? (
        <ClosingCta title="Sẵn sàng tham gia HBAC?" lead={deadline}>
          {apply}
        </ClosingCta>
      ) : (
        <ClosingCta
          title="Theo dõi HBAC để không lỡ đợt tuyển tiếp theo"
          lead="Mỗi năm một đợt. Thông báo mở đơn luôn được đăng trên Fanpage trước tiên."
        >
          <SocialButtons />
        </ClosingCta>
      )}
    </>
  );
}

/** What an old link to /join shows while no round is open. */
function RecruitmentClosed() {
  return (
    <div data-testid="recruitment-closed">
      <EventHero
        badge={
          <>
            <Users size={12} /> Tuyển thành viên
          </>
        }
        title="Đợt tuyển thành viên đã đóng"
        lead={'Hiện HBAC chưa mở đợt tuyển mới.\nThông báo mở đơn luôn được đăng trên Fanpage trước tiên.'}
        action={
          <div className="flex flex-col items-center gap-5">
            <SocialButtons />
            <Link
              to={publicPaths.home}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-6 text-sm font-bold text-navy-900 transition-colors hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            >
              <Home size={16} aria-hidden /> Về trang chủ
            </Link>
          </div>
        }
      />
    </div>
  );
}
