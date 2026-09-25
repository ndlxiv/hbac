import { Braces, Presentation, Trophy, Users } from 'lucide-react';

const ACTIVITIES = [
  {
    icon: Presentation,
    title: 'Workshop & Training',
    body: 'Chuỗi buổi học về SQL, Python, Power BI, tư duy phân tích — do thành viên và khách mời từ doanh nghiệp dẫn dắt.',
  },
  {
    icon: Trophy,
    title: 'Cuộc thi HBAAC',
    body: 'Sân chơi phân tích kinh doanh thường niên do CLB tổ chức, mở cho sinh viên toàn quốc.',
  },
  {
    icon: Braces,
    title: 'Dự án thực tế',
    body: 'Nhóm nhỏ nhận bài toán thật từ doanh nghiệp hoặc cộng đồng, làm từ thu thập dữ liệu tới báo cáo cuối.',
  },
  {
    icon: Users,
    title: 'Kết nối & Mentoring',
    body: 'Gắn kết các khoá, kết nối cựu thành viên đang làm trong ngành để định hướng nghề nghiệp.',
  },
];

export function Activities() {
  return (
    <section id="hoat-dong" className="scroll-mt-20 bg-slate-50 py-16 md:py-24 dark:bg-navy-950">
      <div className="mx-auto w-full max-w-6xl px-4 md:px-6">
        <p className="text-xs font-bold uppercase tracking-widest text-brand-600 dark:text-brand-400">Hoạt động</p>
        <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 md:text-4xl dark:text-white">
          CLB làm gì?
        </h2>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {ACTIVITIES.map((a) => (
            <div
              key={a.title}
              className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm transition-shadow hover:shadow-md dark:border-navy-700 dark:bg-navy-800"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">
                <a.icon size={20} />
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-800 dark:text-slate-100">{a.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{a.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
