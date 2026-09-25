import { BarChart3, GraduationCap, Users2 } from 'lucide-react';

/**
 * Figures are declared here rather than counted from the database.
 *
 * Reading them live would mean a public endpoint touching the members table,
 * which is precisely the boundary the whole public surface is built to avoid.
 * They change once a year; editing a constant is the cheaper trade.
 */
const STATS = [
  { icon: Users2, value: '120+', label: 'Thành viên' },
  { icon: GraduationCap, value: '2019', label: 'Năm thành lập' },
  { icon: BarChart3, value: '30+', label: 'Dự án & hoạt động' },
];

export function About() {
  return (
    <section id="ve-hbac" className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-16 md:px-6 md:py-24">
      <div className="grid gap-10 md:grid-cols-2 md:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-brand-600 dark:text-brand-400">Về chúng tôi</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 md:text-4xl dark:text-white">
            HBAC là gì?
          </h2>
          <div className="mt-5 space-y-4 text-base leading-relaxed text-slate-600 dark:text-slate-300">
            <p>
              <strong className="text-slate-800 dark:text-slate-100">HUST Business Analytics Club</strong> là câu lạc bộ
              học thuật trực thuộc Đại học Bách khoa Hà Nội, quy tụ những sinh viên quan tâm tới phân tích kinh doanh,
              dữ liệu và công nghệ.
            </p>
            <p>
              Chúng tôi tin rằng dữ liệu chỉ có giá trị khi trở thành quyết định. Vì vậy mọi hoạt động của CLB đều xoay
              quanh việc <em>làm thật</em> — từ workshop, dự án cộng đồng tới các cuộc thi phân tích quy mô toàn quốc.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-3 gap-4">
            {STATS.map((s) => (
              <div key={s.label}>
                <s.icon size={18} className="text-brand-500" />
                <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">{s.value}</p>
                <p className="text-xs text-slate-400">{s.label}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="overflow-hidden rounded-3xl shadow-xl ring-1 ring-slate-200 dark:ring-navy-700">
          <img src="/logo/cover.png" alt="Hoạt động của CLB HBAC" className="h-full w-full object-cover" />
        </div>
      </div>
    </section>
  );
}
