import { vnDate } from '@hbac/contract';
import { CalendarDays } from 'lucide-react';
import { Link } from 'react-router-dom';
import * as ui from '../../components/ui/styles';
import { useAuth } from '../../contexts/auth';
import { monthOf } from '../../lib/calendar';
import { paths } from '../../routes/paths';
import { useMyCalendar } from '../../services/queries';
import { weekOf } from './home-dates';

const weekdays = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật'];
const itemClass = 'block rounded-md py-2 text-sm text-slate-700 hover:underline dark:text-slate-200';

export function WeekStrip({ now }: { now: number }) {
  const { can } = useAuth();
  const days = weekOf(now);
  const startMonth = monthOf(days[0]!);
  const endMonth = monthOf(days[6]!);
  const start = useMyCalendar(startMonth);
  const end = useMyCalendar(endMonth, endMonth !== startMonth);
  const results = [start, ...(endMonth !== startMonth ? [end] : [])];
  const events = results.flatMap((query) => query.data?.events ?? []);
  const tasks = results.flatMap((query) => query.data?.tasks ?? []);
  const pending = results.some((query) => query.isPending);
  const failed = results.some((query) => query.isError);
  const today = vnDate(now);

  return (
    <section id="portal-next" aria-labelledby="week-title" className={`${ui.card} !p-0`}>
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <h2 id="week-title" className="flex items-center gap-2 text-sm font-bold">
          <CalendarDays size={17} aria-hidden /> Tuần này
        </h2>
        <Link className={ui.button.secondarySm} to={`${paths.portal}?cal=${monthOf(today)}#portal-cal`}>Lịch tháng</Link>
      </div>
      {failed && <p role="alert" className="px-4 pb-3 text-sm">Chưa đọc được lịch. <button type="button" className="underline" onClick={() => results.forEach((query) => void query.refetch())}>Thử lại</button></p>}
      <div role="region" aria-label="Lịch tuần, cuộn ngang để xem các ngày" tabIndex={0} className="snap-x snap-proximity overflow-x-auto overscroll-x-contain focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-brand-600 dark:focus-visible:outline-brand-400">
      <ol className="grid grid-flow-col auto-cols-[minmax(8.75rem,1fr)] border-t border-slate-100 dark:border-navy-700">
        {days.map((day, index) => {
          const due = tasks.filter((task) => task.dueDate === day);
          const agenda = events.filter((event) => event.startsAt.slice(0, 10) === day);
          return (
            <li key={day} aria-current={day === today ? 'date' : undefined} className={`min-h-28 min-w-0 snap-start border-r border-slate-100 p-3 last:border-r-0 dark:border-navy-700 ${day === today ? 'bg-brand-50 dark:bg-brand-500/10' : ''}`}>
              <p className="text-xs text-slate-600 dark:text-slate-300">{weekdays[index]}</p>
              <p className="text-lg font-bold tabular-nums">{Number(day.slice(8))}/{Number(day.slice(5, 7))}</p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {pending ? 'Đang tải…' : [agenda.length ? `${agenda.length} sự kiện` : '', due.length ? `${due.length} việc` : ''].filter(Boolean).join(', ') || (failed ? '' : 'Không có lịch')}
              </p>
              {agenda.length + due.length > 0 && (
                <ul className="mt-1">
                  {agenda.map((event) => <li key={`event-${event.eventId}`}><Link className={itemClass} to={can('events.manage') ? `/events/${event.eventId}` : `${paths.portal}?cal=${monthOf(day)}&day=${day}&event=${event.eventId}#portal-cal`}>{event.startsAt.slice(11, 16)} {event.title}</Link></li>)}
                  {due.map((task) => <li key={`task-${task.taskId}`}><Link className={itemClass} to={`${paths.tasks}?task=${task.publicId}`}>{task.title}</Link></li>)}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
      </div>
    </section>
  );
}
