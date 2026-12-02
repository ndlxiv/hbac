import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronRight, FolderKanban, GraduationCap, History, Wallet } from 'lucide-react';
import type { HomeActivity } from '@hbac/contract';
import { MoreMenu } from '../../components/ui/MoreMenu';
import * as ui from '../../components/ui/styles';
import { useAuth } from '../../contexts/auth';
import { formatCurrency, vnClock } from '../../lib/format';
import { createEntries } from '../../routes/create-menu';
import { paths } from '../../routes/paths';
import { useHomeActivity, useHomeProjects } from '../../services/home-queries';
import { useMyDebts, usePendingCounts } from '../../services/queries';
import { greetingFor, homeDate } from './home-dates';
import { MiniCalendar } from './MiniCalendar';
import { MyActions } from './MyActions';
import { debtSummary } from './pay-groups';
import { WeekStrip } from './WeekStrip';

const metadata = 'text-sm text-slate-600 dark:text-slate-300';

export function Portal() {
  const [params] = useSearchParams();
  if (params.has('bill') || params.get('focus') === 'payments') {
    const target = new URLSearchParams(params);
    target.delete('focus');
    target.set('payment', '1');
    return <Navigate replace to={{ pathname: paths.bills, search: target.toString() }} />;
  }
  return <Home />;
}

function Home() {
  const { member, isAlumni, can } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [now, setNow] = useState(Date.now);
  const projects = useHomeProjects(!isAlumni);
  const create = createEntries(can, paths.portal);
  if (projects.data?.length || can('tasks.manage')) {
    create.push({ key: 'task', label: 'Công việc', to: `${paths.tasks}?new=1`, icon: FolderKanban, home: paths.tasks });
  }

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const calendarOpen = params.has('cal');
  useEffect(() => {
    if (calendarOpen) document.getElementById('portal-cal')?.scrollIntoView({ block: 'start' });
    else if (params.get('focus') === 'upcoming') document.getElementById('portal-next')?.scrollIntoView({ block: 'start' });
  }, [calendarOpen, params]);

  return (
    <div data-testid="member-home" className={`${ui.page.manage} space-y-5`}>
      <header className="flex items-end justify-between gap-4 pt-2">
        <div className="min-w-0">
          <p className={metadata}>{homeDate(now)}</p>
          <p className="mt-1 break-words text-2xl font-bold tracking-tight sm:text-3xl">{greetingFor(now)}{member?.fullName ? `, ${member.fullName}` : ''}</p>
        </div>
        {!isAlumni && <div className="hidden shrink-0 md:block"><MoreMenu label="Tạo mới" triggerLabel="Tạo" items={create.map((entry) => ({ label: entry.label, icon: entry.icon, onClick: () => navigate(entry.to) }))} /></div>}
      </header>
      {isAlumni ? (
        <div data-testid="alumni-banner" className="flex items-center gap-3 rounded-xl bg-brand-50 p-4 text-sm text-brand-900 dark:bg-brand-500/10 dark:text-brand-200">
          <GraduationCap size={20} aria-hidden className="shrink-0" /> Bạn vẫn có thể thanh toán và xác nhận các khoản cũ.
        </div>
      ) : <WeekStrip now={now} />}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0 space-y-5">
          <MyActions />
          {!isAlumni && (
            <section aria-labelledby="home-projects-title" className={`${ui.card} space-y-3`}>
              <div className="flex items-center justify-between gap-3">
                <h2 id="home-projects-title" className="text-sm font-bold">Dự án của bạn</h2>
                <Link to={paths.tasks} className={ui.button.secondarySm}>Tất cả dự án</Link>
              </div>
              {projects.isPending ? <p className={metadata}>Đang tải dự án…</p>
                : projects.isError ? <Retry label="Chưa đọc được dự án." retry={() => void projects.refetch()} />
                : projects.data.length === 0 ? <p className={metadata}>Bạn chưa tham gia dự án đang hoạt động.</p>
                : <ul className="grid gap-3 sm:grid-cols-2">
                    {projects.data.map((project) => (
                      <li key={project.publicId} className="min-w-0">
                        <Link to={`${paths.tasks}?project=${project.publicId}`} className="block rounded-xl border border-slate-200 p-3 hover:border-brand-500 dark:border-navy-600 dark:hover:border-brand-400">
                          <p className="break-words font-semibold">{project.name}</p>
                          <p className={metadata}>{project.done}/{project.total} việc đã xong</p>
                          {project.total > 0 && <progress aria-label={`Tiến độ ${project.name}`} className="my-1 h-2 w-full accent-brand-600" value={project.done} max={project.total} />}
                          <p className={metadata}>{project.remaining} việc của bạn còn lại</p>
                        </Link>
                      </li>
                    ))}
                  </ul>}
            </section>
          )}
        </div>
        <div className="min-w-0 space-y-5">
          {isAlumni ? <Link className={ui.button.secondary} to={paths.notifications}>Thông báo</Link> : <ActivityFeed now={now} />}
          <FinanceSummary />
        </div>
      </div>
      {!isAlumni && calendarOpen && <MiniCalendar />}
    </div>
  );
}

function Retry({ label, retry }: { label: string; retry: () => void }) {
  return <p className={metadata} role="alert">{label} <button type="button" className="font-semibold text-brand-700 underline dark:text-brand-300" onClick={retry}>Thử lại</button></p>;
}

const activityLabel: Record<HomeActivity['kind'], string> = {
  status: 'đổi trạng thái công việc', comment: 'bình luận trong công việc',
  announcement: 'gửi thông báo', event: 'tạo sự kiện', document: 'cập nhật tài liệu',
};
const relative = new Intl.RelativeTimeFormat('vi-VN', { numeric: 'auto' });

function ActivityFeed({ now }: { now: number }) {
  const feed = useHomeActivity(true);
  const items = feed.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <section aria-labelledby="home-activity-title" className={`${ui.card} space-y-3`}>
      <h2 id="home-activity-title" className="flex items-center gap-2 text-sm font-bold"><History size={17} aria-hidden /> Hoạt động</h2>
      {feed.isPending && <p className={metadata}>Đang tải hoạt động…</p>}
      {feed.isError && <Retry label="Chưa đọc được hoạt động." retry={() => void (items.length ? feed.fetchNextPage() : feed.refetch())} />}
      {feed.isSuccess && items.length === 0 && <p className={metadata}>Chưa có hoạt động.</p>}
      <ul className="divide-y divide-slate-100 dark:divide-navy-700">
        {items.map((item) => {
          const minutes = Math.max(0, Math.floor((now - Date.parse(item.at)) / 60_000));
          const when = minutes < 60 ? relative.format(-minutes, 'minute')
            : minutes < 1440 ? relative.format(-Math.floor(minutes / 60), 'hour')
            : relative.format(-Math.floor(minutes / 1440), 'day');
          return (
            <li key={item.id}>
              <Link className="block py-3 hover:underline" to={item.link}>
                <p className="break-words text-sm"><strong>{item.actor}</strong> {activityLabel[item.kind]} <strong>{item.title}</strong></p>
                <time dateTime={item.at} title={vnClock(item.at)} className="text-xs text-slate-500 dark:text-slate-400">{when}</time>
              </Link>
            </li>
          );
        })}
      </ul>
      {feed.hasNextPage && <button type="button" disabled={feed.isFetchingNextPage} className={ui.button.secondarySm} onClick={() => void feed.fetchNextPage()}>{feed.isFetchingNextPage ? 'Đang tải…' : 'Xem thêm'}</button>}
    </section>
  );
}

function FinanceSummary() {
  const { isAlumni } = useAuth();
  const debts = useMyDebts();
  const counts = usePendingCounts();
  const amount = debtSummary(debts.data?.debts ?? []).toPay;
  const pending = counts.data?.ownerPending ?? 0;
  if (!isAlumni && debts.isSuccess && counts.isSuccess && amount === 0 && pending === 0) return null;
  return (
    <section aria-labelledby="home-finance-title" className={`${ui.card} space-y-3`}>
      <h2 id="home-finance-title" className="flex items-center gap-2 text-sm font-bold"><Wallet size={17} aria-hidden /> Tài chính của tôi</h2>
      <Link to={`${paths.bills}?payment=1`} className="flex items-center justify-between gap-3 py-2 text-sm hover:underline">
        Tôi cần trả <strong data-testid="portal-to-pay">{debts.isError ? 'Chưa tải được' : debts.isPending ? 'Đang tải…' : formatCurrency(amount)}</strong>
      </Link>
      <Link to={paths.approvals} className="flex items-center justify-between gap-3 py-2 text-sm hover:underline">
        Chờ tôi xác nhận <strong>{counts.isError ? 'Chưa tải được' : counts.isPending ? 'Đang tải…' : pending}</strong>
      </Link>
      <Link to={paths.bills} className={ui.button.secondarySm}>Thu/Chi <ChevronRight size={16} aria-hidden /></Link>
    </section>
  );
}
