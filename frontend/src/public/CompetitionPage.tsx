import { Award, CalendarDays, ExternalLink, HelpCircle, Target, Trophy, Users } from 'lucide-react';

/**
 * HBAAC — the club's annual business-analytics competition.
 *
 * Information only for this release: the registration button points at a
 * Google Form. Taking sign-ups in-app means a public write endpoint, which
 * needs its own spam protection — a separate decision, deliberately not
 * bundled into a landing page.
 */
const HBAAC = {
  season: '2026',
  tagline: 'Giải phân tích kinh doanh dành cho sinh viên toàn quốc',
  registerUrl: 'https://forms.gle/',
  registrationOpen: false,
} as const;

const TIMELINE = [
  { date: '01/10', title: 'Mở đăng ký', detail: 'Đăng ký theo đội 3–4 người' },
  { date: '20/10', title: 'Vòng loại', detail: 'Bài test trắc nghiệm và tình huống ngắn' },
  { date: '05/11', title: 'Vòng bán kết', detail: 'Giải case thật từ doanh nghiệp tài trợ' },
  { date: '25/11', title: 'Chung kết', detail: 'Trình bày trước hội đồng giám khảo' },
];

const PRIZES = [
  { place: 'Quán quân', value: '20.000.000đ', cls: 'from-amber-400 to-amber-600' },
  { place: 'Á quân', value: '10.000.000đ', cls: 'from-slate-300 to-slate-500' },
  { place: 'Quý quân', value: '5.000.000đ', cls: 'from-orange-400 to-orange-700' },
];

const FAQ = [
  { q: 'Ai được tham gia?', a: 'Sinh viên đang theo học tại các trường đại học, cao đẳng trên toàn quốc. Không giới hạn ngành học.' },
  { q: 'Cần kiến thức gì trước?', a: 'Tư duy logic và sự quan tâm tới dữ liệu. Ban tổ chức có buổi training trước vòng loại cho tất cả thí sinh.' },
  { q: 'Đội thi bao nhiêu người?', a: 'Mỗi đội 3–4 thành viên, có thể đến từ nhiều trường khác nhau.' },
  { q: 'Chi phí tham gia?', a: 'Hoàn toàn miễn phí.' },
];

export function CompetitionPage() {
  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-br from-navy-900 via-navy-800 to-brand-700">
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-20">
          <div className="absolute -right-20 -top-20 h-72 w-72 rounded-full bg-brand-400 blur-3xl" />
        </div>
        <div className="relative mx-auto w-full max-w-5xl px-4 py-20 text-center md:px-6 md:py-28">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-brand-100 ring-1 ring-white/20">
            <Trophy size={12} /> Mùa {HBAAC.season}
          </span>
          <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-white md:text-6xl">HBAAC</h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-brand-100/90 md:text-lg">{HBAAC.tagline}</p>

          <div className="mt-8">
            {HBAAC.registrationOpen ? (
              <a
                href={HBAAC.registerUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-navy-900 transition-transform hover:scale-[1.02]"
              >
                Đăng ký dự thi <ExternalLink size={15} />
              </a>
            ) : (
              <span className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-6 py-3 text-sm font-bold text-white ring-1 ring-white/25">
                Đăng ký sẽ mở vào tháng 10
              </span>
            )}
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-5xl px-4 py-16 md:px-6 md:py-20">
        <div className="grid gap-5 sm:grid-cols-3">
          {[
            { icon: Target, title: 'Đề bài thật', body: 'Case do doanh nghiệp tài trợ cung cấp, có dữ liệu thật.' },
            { icon: Users, title: 'Thi theo đội', body: '3–4 thành viên, khuyến khích đội liên trường.' },
            { icon: Award, title: 'Được training', body: 'Buổi hướng dẫn miễn phí trước vòng loại.' },
          ].map((c) => (
            <div key={c.title} className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm dark:border-navy-700 dark:bg-navy-800">
              <c.icon size={20} className="text-brand-500" />
              <h3 className="mt-3 text-base font-bold text-slate-800 dark:text-slate-100">{c.title}</h3>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">{c.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-slate-50 py-16 md:py-20 dark:bg-navy-950">
        <div className="mx-auto w-full max-w-5xl px-4 md:px-6">
          <h2 className="flex items-center gap-2 text-2xl font-bold text-slate-900 md:text-3xl dark:text-white">
            <CalendarDays size={22} className="text-brand-500" /> Lịch trình
          </h2>
          <ol className="mt-8 space-y-3">
            {TIMELINE.map((t) => (
              <li
                key={t.date}
                className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-100 bg-white p-5 dark:border-navy-700 dark:bg-navy-800"
              >
                <span className="w-16 shrink-0 text-lg font-bold tabular-nums text-brand-600 dark:text-brand-400">
                  {t.date}
                </span>
                <div className="min-w-0">
                  <p className="text-base font-bold text-slate-800 dark:text-slate-100">{t.title}</p>
                  <p className="text-sm text-slate-500 dark:text-slate-400">{t.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto w-full max-w-5xl px-4 py-16 md:px-6 md:py-20">
        <h2 className="flex items-center gap-2 text-2xl font-bold text-slate-900 md:text-3xl dark:text-white">
          <Trophy size={22} className="text-brand-500" /> Giải thưởng
        </h2>
        <div className="mt-8 grid gap-5 sm:grid-cols-3">
          {PRIZES.map((p) => (
            <div key={p.place} className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm dark:border-navy-700 dark:bg-navy-800">
              <div className={`h-1.5 bg-gradient-to-r ${p.cls}`} />
              <div className="p-6">
                <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{p.place}</p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{p.value}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-slate-50 py-16 md:py-20 dark:bg-navy-950">
        <div className="mx-auto w-full max-w-3xl px-4 md:px-6">
          <h2 className="flex items-center gap-2 text-2xl font-bold text-slate-900 md:text-3xl dark:text-white">
            <HelpCircle size={22} className="text-brand-500" /> Câu hỏi thường gặp
          </h2>
          <div className="mt-8 space-y-3">
            {FAQ.map((f) => (
              <details
                key={f.q}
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
    </>
  );
}
