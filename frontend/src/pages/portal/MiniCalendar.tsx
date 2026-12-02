import { vnDate } from '@hbac/contract';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/auth';
import { dayLabel, marksByDay, monthFromParam, monthGrid, shiftMonth } from '../../lib/calendar';
import { paths } from '../../routes/paths';
import { useMyCalendar } from '../../services/queries';
import * as ui from '../../components/ui/styles';

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

/**
 * A small month on Cá nhân (Plan DI E): a dot under a day with an event (brand) or a task due (amber), the counts in
 * each day's label so colour is never the only word. The month is in the address (`?cal=YYYY-MM`).
 */
export function MiniCalendar() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const today = vnDate();
  const month = monthFromParam(params.get('cal'));
  const [picked, setPicked] = useState<string | null>(null);
  const cal = useMyCalendar(month);

  const marks = useMemo(() => marksByDay(cal.data?.events ?? [], cal.data?.tasks ?? []), [cal.data]);
  const grid = useMemo(() => monthGrid(month), [month]);
  const askedDay = params.get('day');
  const selectedDay = picked ?? askedDay;
  const day = selectedDay && /^\d{4}-\d{2}-\d{2}$/.test(selectedDay) && selectedDay.startsWith(month) ? selectedDay : null;
  const dayEvents = day ? (cal.data?.events ?? []).filter((e) => e.startsAt.startsWith(day)) : [];
  const dayTasks = day ? (cal.data?.tasks ?? []).filter((t) => t.dueDate === day) : [];

  const go = (by: number) => {
    const next = new URLSearchParams(params);
    next.set('cal', shiftMonth(month, by));
    next.delete('day');
    next.delete('event');
    setParams(next, { replace: true });
    setPicked(null);
  };
  const [y, m] = month.split('-');

  return (
    <section aria-labelledby="portal-cal" className={`${ui.card} !p-0 overflow-hidden`} data-testid="mini-calendar">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-1 dark:border-navy-700">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3">
          <h2 id="portal-cal" className="text-sm font-bold text-slate-800 dark:text-slate-100">Lịch tháng {Number(m)}/{y}</h2>
          <p className="flex gap-x-3 text-xs text-slate-600 dark:text-slate-300">
            <span className="flex items-center gap-1"><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-brand-600 dark:bg-brand-400" />Sự kiện</span>
            <span className="flex items-center gap-1"><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-amber-500" />Hạn việc</span>
          </p>
        </div>
        <div className="flex shrink-0 items-center">
          <button type="button" onClick={() => go(-1)} aria-label="Tháng trước" className="grid h-10 w-10 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-navy-700">
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </button>
          <button type="button" onClick={() => go(1)} aria-label="Tháng sau" className="grid h-10 w-10 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-navy-700">
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>
      <div className="px-2 pb-2 pt-1 sm:px-4">
        <div className="grid grid-cols-7 text-center text-xs font-semibold text-slate-500 dark:text-slate-400" aria-hidden>
          {WEEKDAYS.map((w) => <span key={w} className="py-0.5">{w}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-y-0.5">
          {grid.flat().map((d, i) => {
            if (!d) return <span key={`b${i}`} />;
            const mk = marks.get(d);
            const isToday = d === today;
            const isPicked = d === day;
            return (
              <button
                key={d}
                type="button"
                onClick={() => setPicked(isPicked ? null : d)}
                aria-label={dayLabel(d, mk, isToday)}
                aria-pressed={isPicked}
                data-day={d}
                className={`flex h-9 w-full flex-col items-center justify-center rounded-lg text-sm leading-none tabular-nums sm:h-10 hover:bg-slate-100 dark:hover:bg-navy-700 ${isToday ? 'font-bold text-brand-700 ring-2 ring-brand-500 dark:text-brand-300' : 'text-slate-800 dark:text-slate-100'} ${isPicked ? 'bg-brand-50 dark:bg-navy-700' : ''}`}
              >
                <span aria-hidden>{Number(d.slice(8, 10))}</span>
                <span aria-hidden className="mt-0.5 flex h-1.5 gap-0.5">
                  {mk?.events ? <span className="h-1.5 w-1.5 rounded-full bg-brand-600 dark:bg-brand-400" /> : null}
                  {mk?.tasks ? <span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> : null}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      {day && (
        <div className="border-t border-slate-100 dark:border-navy-700" data-testid="calendar-day">
          <p className="px-5 pt-3 text-xs font-bold text-slate-500 dark:text-slate-400">Ngày {Number(day.slice(8, 10))}/{Number(m)}</p>
          {dayEvents.length + dayTasks.length === 0 ? (
            <p className="px-5 py-3 text-sm text-slate-500 dark:text-slate-400">Không có gì trong ngày này.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-navy-700">
              {dayEvents.map((e) => {
                const body = (
                  <>
                    <span className="block font-semibold text-slate-800 dark:text-slate-100">{e.title}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">Sự kiện, {e.startsAt.slice(11, 16)}{e.location ? `, ${e.location}` : ''}</span>
                  </>
                );
                return (
                  <li key={`e${e.eventId}`} className={params.get('event') === String(e.eventId) ? 'bg-brand-50 dark:bg-brand-500/10' : undefined}>
                    {can('events.manage') ? (
                      <Link to={paths.eventDetail.replace(':eventId', String(e.eventId))} className="block px-5 py-3 hover:bg-slate-50 dark:hover:bg-navy-700/40">{body}</Link>
                    ) : (
                      <div className="px-5 py-3">{body}</div>
                    )}
                  </li>
                );
              })}
              {dayTasks.map((t) => (
                <li key={`t${t.taskId}`}>
                  <Link to={`${paths.tasks}?task=${t.publicId}`} className="block px-5 py-3 hover:bg-slate-50 dark:hover:bg-navy-700/40">
                    <span className="block font-semibold text-slate-800 dark:text-slate-100">{t.title}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">Hạn việc</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
