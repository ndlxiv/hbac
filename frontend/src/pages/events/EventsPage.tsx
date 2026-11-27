import { EmptyState, ErrorState } from '../../components/ui/StatePanel';
import { EVENT_KIND_LABEL, vnNowString } from '@hbac/contract';
import { ChevronRight, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { FilterPills } from '../../components/ui/FilterPills';
import { PageBar } from '../../components/ui/PageBar';
import { usePaged } from '../../hooks/use-paged';
import { dateBlock, eventWhen, filterEvents, type EventFilter } from './events-list';
import { useEvents } from '../../services/queries';
import { EventEditor } from './EventEditor';
import { Spinner } from '../../components/ui/Spinner';
import * as ui from '../../components/ui/styles';

/**
 * Events and meetings: the list, and creating one; everything else is on the event's own page.
 * As drawn (Plan BD): all, those to come or those past (in the address, ?show=), each row with
 * its date in a block, what it is, and how many checked in.
 */
export function EventsPage() {
  const { data: events, isPending, isError, refetch } = useEvents();
  const [creating, setCreating] = useState(false);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  // The phone bar's "+" comes here with ?new=1 (Plan BY): the form opens, and the key goes, so Back does not reopen it.
  useEffect(() => {
    if (!params.has('new')) return;
    setCreating(true);
    setParams((p) => { const next = new URLSearchParams(p); next.delete('new'); return next; }, { replace: true });
  }, [params, setParams]);
  const show = (['all', 'upcoming', 'past'] as const).find((k) => k === params.get('show')) ?? 'all';
  const now = vnNowString();
  const all = events ?? [];
  const list = filterEvents(all, show, now);
  const count = (f: EventFilter) => (isPending ? undefined : filterEvents(all, f, now).length);
  // Pages (Plan BK): each row carries its own gap below it, so the first row's height is a whole step.
  const paged = usePaged(list, { id: 'events', rowEstimate: 96, resetKey: show });

  return (
    <div className={`${ui.page.manage} space-y-4`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <FilterPills
          label="Sự kiện nào"
          value={show}
          onChange={(k) => setParams(k === 'all' ? {} : { show: k }, { replace: true })}
          items={[
            { key: 'all', label: 'Tất cả', count: count('all') },
            { key: 'upcoming', label: 'Sắp tới', count: count('upcoming') },
            { key: 'past', label: 'Đã qua', count: count('past') },
          ]}
        />
        {/* On a phone the bar's "+" starts one (Plan BY). */}
        <button type="button" onClick={() => setCreating(true)} className={`${ui.button.primary} hidden md:inline-flex`}>
          <Plus size={16} aria-hidden /> Tạo sự kiện
        </button>
      </div>

      {isPending && <Spinner />}
      {isError && !events && <ErrorState detail="Chưa tải được sự kiện." retry={() => void refetch()} />}
      {!isPending && !isError && list.length === 0 && (
        all.length === 0
          ? <EmptyState title="Chưa có sự kiện nào" detail="Tạo sự kiện để mời thành viên và chuẩn bị điểm danh."
            action={<button type="button" className={ui.button.primary} onClick={() => setCreating(true)}>Tạo sự kiện đầu tiên</button>} />
          : <EmptyState title={show === 'upcoming' ? 'Không có sự kiện sắp tới' : 'Chưa có sự kiện nào đã qua'}
            detail="Bạn có thể xem các sự kiện ở những mốc thời gian khác."
            action={<button type="button" className={ui.button.secondarySm} onClick={() => setParams({}, { replace: true })}>Bỏ lọc</button>} />
      )}

      <div ref={paged.listRef} style={paged.minHeight ? { minHeight: paged.minHeight } : undefined}>
        {paged.rows.map((e) => {
          const d = dateBlock(e.startsAt);
          return (
            <div key={e.id} className="pb-3">
            <Link
              to={`/events/${e.publicId}`}
              data-testid="event-row"
              className="flex items-center gap-4 rounded-2xl border border-slate-100 bg-white p-4 transition-colors hover:border-brand-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 sm:px-5 dark:focus-visible:ring-brand-400 dark:border-navy-700 dark:bg-navy-800 dark:hover:border-brand-500/40"
            >
              <span aria-hidden className="flex w-12 shrink-0 flex-col items-center border-r border-slate-100 pr-4 dark:border-navy-700">
                <span className="text-xs font-bold text-brand-700 dark:text-brand-300">{d.month}</span>
                <span className="text-2xl font-extrabold leading-7 tabular-nums text-slate-800 dark:text-white">{d.day}</span>
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-bold text-slate-800 dark:text-slate-100">
                  {e.title}
                  {e.kind !== 'event' && (
                    <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-bold text-brand-700 dark:bg-brand-500/15 dark:text-brand-200">
                      {EVENT_KIND_LABEL[e.kind]}
                    </span>
                  )}
                  {e.live && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Đang trình chiếu
                    </span>
                  )}
                </p>
                {/* As drawn (Plan BF): when, where and for whom, in words. */}
                <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-slate-600 dark:text-slate-300">
                  {[eventWhen(e.startsAt), e.location, e.audienceLabel].filter(Boolean).map((t, i) => <span key={i}>{t}</span>)}
                </p>
              </div>
              <span className="shrink-0 text-right">
                <span className="block text-xl font-extrabold tabular-nums text-slate-800 dark:text-white">
                  {e.checkedInCount}{e.invitedCount > 0 && <span className="text-sm font-medium text-slate-500 dark:text-slate-400">/{e.invitedCount}</span>}
                </span>
                <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">đã điểm danh</span>
              </span>
              <ChevronRight size={16} aria-hidden className="hidden shrink-0 text-slate-400 sm:block" />
            </Link>
            </div>
          );
        })}
      </div>
      {/* The rows are cards of their own, so the bar stands under them without a line of its own. */}
      {!isPending && <PageBar paged={paged} noun="sự kiện" className="!mt-1 !border-t-0 !px-0" />}

      {creating && <EventEditor event={null} onClose={() => setCreating(false)} onSaved={(e) => navigate(`/events/${e.publicId}`)} />}
    </div>
  );
}
