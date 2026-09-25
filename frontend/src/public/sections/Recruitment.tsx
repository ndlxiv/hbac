import { registrationState, timelineState, vnDayMonth } from '@hbac/contract';
import { CalendarCheck, CheckCircle2, Circle, CircleDot } from 'lucide-react';
import { useNow } from '../../hooks/use-now';
import { usePublicSiteContent } from '../../services/public-queries';

/**
 * Recruitment timeline.
 *
 * Dated milestones with a clear state, so a visitor can tell at a glance
 * whether they have missed it. Everything here is edited on the web
 * (Nội dung trang → Tuyển thành viên), and the state is computed from the
 * dates in Vietnam time — nobody flips a "done" flag by hand any more.
 *
 * Switched off outside the season: the section (and its menu link in the
 * header) is simply not there, rather than showing last year's calendar.
 */
export function Recruitment() {
  const { content } = usePublicSiteContent();
  const now = useNow();
  if (!content?.recruitment.enabled) return null;

  const r = content.recruitment;
  const states = timelineState(r.steps, now);
  const reg = registrationState(r.opensAt, r.closesAt, now);

  return (
    <section id="tuyen-thanh-vien" className="scroll-mt-20 bg-slate-50 py-16 md:py-24 dark:bg-navy-950">
      <div className="mx-auto w-full max-w-6xl px-4 md:px-6">
        <div className="grid gap-10 md:grid-cols-2 md:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-brand-600 dark:text-brand-400">
              Tuyển thành viên {r.season}
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 md:text-4xl dark:text-white">
              Tham gia HBAC
            </h2>
            <p className="mt-4 whitespace-pre-line text-base leading-relaxed text-slate-600 dark:text-slate-300">
              {r.intro}
            </p>

            <div className="mt-7" data-testid="recruitment-cta" data-state={reg}>
              {reg === 'open' ? (
                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href={r.applyUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-brand-700"
                  >
                    <CalendarCheck size={16} /> Đăng ký ngay
                  </a>
                  <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                    Hạn nộp {vnDayMonth(r.closesAt)} lúc {r.closesAt.slice(11)}
                  </span>
                </div>
              ) : (
                <span className="inline-flex items-center gap-2 rounded-xl bg-slate-200 px-5 py-3 text-sm font-bold text-slate-500 dark:bg-navy-800 dark:text-slate-400">
                  {reg === 'before' ? `Mở đơn từ ${vnDayMonth(r.opensAt)}` : 'Cổng đăng ký đã đóng'}
                </span>
              )}
            </div>
          </div>

          <ol className="space-y-3" data-testid="recruitment-steps">
            {r.steps.map((s, i) => {
              const state = states[i];
              return (
                <li
                  key={i}
                  data-state={state}
                  className={`flex items-center gap-4 rounded-2xl border bg-white p-4 dark:bg-navy-800 ${
                    state === 'current'
                      ? 'border-brand-300 ring-2 ring-brand-500/20 dark:border-brand-500/50'
                      : 'border-slate-100 dark:border-navy-700'
                  }`}
                >
                  {state === 'done' ? (
                    <CheckCircle2 size={20} className="shrink-0 text-emerald-500" />
                  ) : state === 'current' ? (
                    <CircleDot size={20} className="shrink-0 animate-pulse text-brand-500" />
                  ) : (
                    <Circle size={20} className="shrink-0 text-slate-300 dark:text-navy-600" />
                  )}
                  <span className="w-14 shrink-0 text-sm font-bold tabular-nums text-brand-600 dark:text-brand-400">
                    {vnDayMonth(s.at)}
                  </span>
                  <span
                    className={`text-sm font-medium ${
                      state === 'done' ? 'text-slate-400 line-through' : 'text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {s.title}
                  </span>
                  {state === 'current' && (
                    <span className="ml-auto rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-bold text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                      Đang diễn ra
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
