import { EVENT_KIND_LABEL } from '@hbac/contract';
import { CalendarCheck, MapPin, Plus, Radio, Users } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { wallTime } from '../../lib/format';
import { useEvents } from '../../services/queries';
import { EventEditor } from './EventEditor';
import { Spinner } from '../../components/ui/Spinner';
import * as ui from '../../components/ui/styles';

/** Events and meetings: the list, and creating one. Everything else is on the event's own page. */
export function EventsPage() {
  const { data: events, isPending } = useEvents();
  const [creating, setCreating] = useState(false);
  const navigate = useNavigate();

  return (
    <div className={`${ui.page.manage} space-y-4`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800 dark:text-slate-100">
          <CalendarCheck size={20} className="text-brand-700 dark:text-brand-400" /> Sự kiện & điểm danh
        </h2>
        <button
          onClick={() => setCreating(true)}
          className="flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 min-h-11 py-2 text-sm font-bold text-white hover:bg-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400"
        >
          <Plus size={16} /> Tạo sự kiện
        </button>
      </div>

      {isPending && <Spinner />}
      {!isPending && (events?.length ?? 0) === 0 && (
        <p className="rounded-2xl border border-dashed border-slate-200 py-14 text-center text-sm text-slate-500 dark:text-slate-400 dark:border-navy-700">Chưa có sự kiện nào</p>
      )}

      <div className="space-y-3">
        {events?.map((e) => (
          <Link
            key={e.id}
            to={`/events/${e.id}`}
            data-testid="event-row"
            className="flex items-center gap-4 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm transition-colors hover:border-brand-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 dark:border-navy-700 dark:bg-navy-800 dark:hover:border-brand-500/40"
          >
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 font-bold text-slate-800 dark:text-slate-100">
                {e.title}
                {e.kind !== 'event' && (
                  <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-bold text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
                    {EVENT_KIND_LABEL[e.kind]}
                  </span>
                )}
                {e.live && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                    <Radio size={11} /> Đang trình chiếu
                  </span>
                )}
              </p>
              <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span className="tabular-nums">{wallTime(e.startsAt)}</span>
                {e.location && <span className="flex items-center gap-1"><MapPin size={12} /> {e.location}</span>}
                <span className="flex items-center gap-1"><Users size={12} /> {e.audienceLabel}</span>
              </p>
            </div>
            <span className="shrink-0 text-right">
              <span className="block text-lg font-extrabold tabular-nums text-slate-800 dark:text-white">{e.checkedInCount}</span>
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">đã check-in</span>
            </span>
          </Link>
        ))}
      </div>

      {creating && <EventEditor event={null} onClose={() => setCreating(false)} onSaved={(e) => navigate(`/events/${e.id}`)} />}
    </div>
  );
}
