import { vnDate } from '@hbac/contract';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import * as ui from '../../components/ui/styles';
import { useAuth } from '../../contexts/auth';
import { monthOf } from '../../lib/calendar';
import { paths } from '../../routes/paths';
import { useMyCalendar } from '../../services/queries';
import { asDay, shiftWeek, weekFrom } from './home-dates';

const weekdays = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật'];
const shortDays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const dm = (day: string) => `${Number(day.slice(8))}/${Number(day.slice(5, 7))}`;
const PREVIEWS = 2;

/**
 * The member's week (Plan DI E, drawn after Kaneo's Home): seven days, Monday first, that can be moved by whole weeks
 * and pressed one by one. The week (`?week=` its Monday) and the day (`?day=`, with `&event=` to mark one) are in the
 * address so Back, a reload and the links of old mails (`?cal=…&day=…`) land where they should; the day pressed shows
 * its events and tasks in full below the strip.
 */
export function WeekStrip({ now }: { now: number }) {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const today = vnDate(now);
  const askedDay = asDay(params.get('day'));
  const askedWeek = asDay(params.get('week'));
  const days = weekFrom(askedWeek ?? askedDay ?? today);
  const selected = askedDay && days.includes(askedDay) ? askedDay : days.includes(today) ? today : days[0]!;
  const markedEvent = params.get('event');

  const startMonth = monthOf(days[0]!);
  const endMonth = monthOf(days[6]!);
  const start = useMyCalendar(startMonth);
  const end = useMyCalendar(endMonth, endMonth !== startMonth);
  const results = [start, ...(endMonth !== startMonth ? [end] : [])];
  const events = results.flatMap((query) => query.data?.events ?? []);
  const tasks = results.flatMap((query) => query.data?.tasks ?? []);
  const pending = results.some((query) => query.isPending);
  const failed = results.some((query) => query.isError);

  const update = (change: (next: URLSearchParams) => void) => setParams((current) => {
    const next = new URLSearchParams(current);
    next.delete('cal');
    next.delete('event');
    change(next);
    return next;
  }, { replace: true });
  const move = (weeks: number) => update((next) => { next.set('week', shiftWeek(days[0]!, weeks)); next.delete('day'); });
  const toToday = () => update((next) => { next.delete('week'); next.delete('day'); });
  const pick = (day: string) => update((next) => { next.set('day', day); if (askedWeek) next.set('week', days[0]!); });

  const eventsOn = (day: string) => events.filter((event) => event.startsAt.slice(0, 10) === day);
  const tasksOn = (day: string) => tasks.filter((task) => task.dueDate === day);
  const agendaEvents = eventsOn(selected);
  const agendaTasks = tasksOn(selected);
  const here = days.includes(today);

  return (
    <section id="portal-next" aria-labelledby="week-title" className={`${ui.card} !p-0 overflow-hidden`} data-testid="week-strip">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <h2 id="week-title" className="flex items-center gap-2 text-sm font-bold">
          <CalendarDays size={17} aria-hidden /> {here ? 'Tuần này' : 'Tuần'} <span className="font-normal text-slate-600 dark:text-slate-300">{dm(days[0]!)} đến {dm(days[6]!)}</span>
        </h2>
        <div className="flex items-center gap-1.5">
          <button type="button" className={`${ui.iconButton} h-9 w-9`} aria-label="Tuần trước" onClick={() => move(-1)}><ChevronLeft size={18} aria-hidden /></button>
          <button type="button" className={ui.button.secondarySm} onClick={toToday} disabled={here && !askedDay && !askedWeek}>Hôm nay</button>
          <button type="button" className={`${ui.iconButton} h-9 w-9`} aria-label="Tuần sau" onClick={() => move(1)}><ChevronRight size={18} aria-hidden /></button>
        </div>
      </div>
      {failed && <p role="alert" className="px-4 pb-3 text-sm">Chưa đọc được lịch. <button type="button" className="underline" onClick={() => results.forEach((query) => void query.refetch())}>Thử lại</button></p>}
      <div role="region" aria-label="Lịch tuần, cuộn ngang để xem các ngày" tabIndex={0} className="snap-x snap-proximity overflow-x-auto overscroll-x-contain focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-brand-600 dark:focus-visible:outline-brand-400">
        <ol className="grid grid-flow-col auto-cols-[minmax(8.75rem,1fr)] border-t border-slate-100 dark:border-navy-700">
          {days.map((day, index) => {
            const agenda = eventsOn(day);
            const due = tasksOn(day);
            const count = agenda.length + due.length;
            const isToday = day === today;
            const isPicked = day === selected;
            const summary = [agenda.length ? `${agenda.length} sự kiện` : '', due.length ? `${due.length} việc` : ''].filter(Boolean).join(', ');
            const titles = [...agenda.map((event) => event.title), ...due.map((task) => task.title)];
            return (
              <li key={day} className="min-w-0 snap-start border-r border-slate-100 last:border-r-0 dark:border-navy-700">
                <button
                  type="button"
                  aria-pressed={isPicked}
                  aria-current={isToday ? 'date' : undefined}
                  data-day={day}
                  aria-label={`${weekdays[index]} ${dm(day)}${isToday ? ', hôm nay' : ''}, ${pending ? 'đang tải' : summary || 'không có lịch'}`}
                  onClick={() => pick(day)}
                  className={`flex min-h-28 w-full flex-col gap-1 p-3 text-left hover:bg-slate-50 focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-brand-600 dark:hover:bg-navy-700/40 dark:focus-visible:outline-brand-400 ${isToday ? 'bg-brand-50 dark:bg-brand-500/10' : ''} ${isPicked ? 'shadow-[inset_0_-3px_0_0] shadow-brand-600 dark:shadow-brand-400' : ''}`}
                >
                  <span className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-semibold">{isToday ? 'Hôm nay' : shortDays[index]}</span>
                    {count > 0 && <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-brand-700 px-1 text-[11px] font-semibold tabular-nums text-white">{count}</span>}
                  </span>
                  <span className="text-lg font-bold tabular-nums">{dm(day)}</span>
                  <span className="text-xs text-slate-600 dark:text-slate-300">{pending ? 'Đang tải…' : summary || (failed ? '' : 'Không có lịch')}</span>
                  {titles.slice(0, PREVIEWS).map((title, i) => <span key={i} className="truncate rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-700 dark:bg-navy-700 dark:text-slate-200">{title}</span>)}
                  {titles.length > PREVIEWS && <span className="px-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">và {titles.length - PREVIEWS} mục nữa</span>}
                </button>
              </li>
            );
          })}
        </ol>
      </div>
      <div className="border-t border-slate-100 dark:border-navy-700" data-testid="calendar-day" aria-live="polite">
        <p className="px-4 pt-3 text-xs font-bold text-slate-600 dark:text-slate-300">{weekdays[days.indexOf(selected)]}, {dm(selected)}</p>
        {agendaEvents.length + agendaTasks.length === 0 ? (
          <p className="px-4 py-3 text-sm text-slate-600 dark:text-slate-300">{pending ? 'Đang tải…' : 'Không có gì trong ngày này.'}</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-navy-700">
            {agendaEvents.map((event) => {
              const body = (
                <>
                  <span className="block font-semibold text-slate-800 dark:text-slate-100">{event.title}</span>
                  <span className="block text-xs text-slate-600 dark:text-slate-300">Sự kiện, {event.startsAt.slice(11, 16)}{event.location ? `, ${event.location}` : ''}</span>
                </>
              );
              return (
                <li key={`event-${event.eventId}`} className={markedEvent === String(event.eventId) ? 'bg-brand-50 dark:bg-brand-500/10' : undefined}>
                  {can('events.manage')
                    ? <Link to={paths.eventDetail.replace(':eventId', String(event.eventId))} className="block px-4 py-3 hover:bg-slate-50 dark:hover:bg-navy-700/40">{body}</Link>
                    : <div className="px-4 py-3">{body}</div>}
                </li>
              );
            })}
            {agendaTasks.map((task) => (
              <li key={`task-${task.taskId}`}>
                <Link to={`${paths.tasks}?task=${task.publicId}`} className="block px-4 py-3 hover:bg-slate-50 dark:hover:bg-navy-700/40">
                  <span className="block font-semibold text-slate-800 dark:text-slate-100">{task.title}</span>
                  <span className="block text-xs text-slate-600 dark:text-slate-300">Hạn việc</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
