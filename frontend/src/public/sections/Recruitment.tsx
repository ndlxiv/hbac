import { CalendarCheck, CheckCircle2, Circle } from 'lucide-react';

/**
 * Recruitment timeline.
 *
 * Taken from how banvannghethethao presents theirs: dated milestones with a
 * clear state, so a visitor can tell at a glance whether they have missed it.
 * Edited by hand each season — a config table would be more machinery than
 * one yearly edit deserves.
 */
const SEASON = '2026';

const OPEN = false; // flip when applications open
const APPLY_URL = 'https://forms.gle/';

const STEPS = [
  { date: '01/09', title: 'Mở đơn đăng ký', done: true },
  { date: '16/09', title: 'Hạn nộp đơn', done: true },
  { date: '19/09', title: 'Phỏng vấn', done: true },
  { date: '25/09', title: 'Công bố kết quả', done: false },
];

export function Recruitment() {
  return (
    <section id="tuyen-thanh-vien" className="scroll-mt-20 bg-slate-50 py-16 md:py-24 dark:bg-navy-950">
      <div className="mx-auto w-full max-w-6xl px-4 md:px-6">
        <div className="grid gap-10 md:grid-cols-2 md:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-brand-600 dark:text-brand-400">
              Tuyển thành viên {SEASON}
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 md:text-4xl dark:text-white">
              Tham gia HBAC
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-slate-300">
              Không yêu cầu kinh nghiệm phân tích từ trước. Điều chúng tôi tìm là sự tò mò với dữ liệu và
              sẵn sàng làm việc cùng nhau.
            </p>

            <div className="mt-7">
              {OPEN ? (
                <a
                  href={APPLY_URL}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-brand-700"
                >
                  <CalendarCheck size={16} /> Đăng ký ngay
                </a>
              ) : (
                <span className="inline-flex items-center gap-2 rounded-xl bg-slate-200 px-5 py-3 text-sm font-bold text-slate-500 dark:bg-navy-800 dark:text-slate-400">
                  Cổng đăng ký đã đóng
                </span>
              )}
            </div>
          </div>

          <ol className="space-y-3">
            {STEPS.map((s) => (
              <li
                key={s.date}
                className="flex items-center gap-4 rounded-2xl border border-slate-100 bg-white p-4 dark:border-navy-700 dark:bg-navy-800"
              >
                {s.done ? (
                  <CheckCircle2 size={20} className="shrink-0 text-emerald-500" />
                ) : (
                  <Circle size={20} className="shrink-0 text-slate-300 dark:text-navy-600" />
                )}
                <span className="w-14 shrink-0 text-sm font-bold tabular-nums text-brand-600 dark:text-brand-400">
                  {s.date}
                </span>
                <span
                  className={`text-sm font-medium ${
                    s.done ? 'text-slate-400 line-through' : 'text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {s.title}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
