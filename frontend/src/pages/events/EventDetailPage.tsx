import { EVENT_KIND_LABEL, friendlyError, type AttendanceRow, type AttendanceStatus } from '@hbac/contract';
import { ChevronLeft, Clock, Download, Loader2, MapPin, Pencil, Presentation, Search, Timer, Trash2, Users } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { dateStamp, downloadCsv } from '../../lib/csv';
import { vnClock, wallTime } from '../../lib/format';
import { fold } from '../members/directory-filter';
import { useAvatarOf, useDeleteEvent, useEvent, useEventPush, useSetAttendance } from '../../services/queries';
import { Avatar } from '../../components/ui/Avatar';
import { EventEditor } from './EventEditor';
import { applyToReport } from './present-live';
import { useLiveChannel } from './use-live-channel';
import * as ui from '../../components/ui/styles';
import { FilterPills } from '../../components/ui/FilterPills';
import { StatCard } from '../../components/ui/StatCard';
import { Spinner } from '../../components/ui/Spinner';
import { MoreMenu } from '../../components/ui/MoreMenu';

const EMPTY: Record<Filter, string> = {
  all: 'Sự kiện chưa có ai được mời',
  present: 'Chưa có ai check-in',
  late: 'Không ai đến muộn',
  absent: 'Không ai vắng',
};

const STATUS: Record<AttendanceStatus, { label: string; cls: string }> = {
  present: { label: 'Có mặt', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  late: { label: 'Muộn', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  absent: { label: 'Vắng', cls: 'bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-300' },
};

type Filter = 'all' | AttendanceStatus;

/** One event: its attendance report, check-in on someone's behalf, CSV, and the way to the QR screen. */
export function EventDetailPage() {
  const id = Number(useParams().eventId);
  const push = useEventPush(id);
  // Check-ins arrive on the live channel as they happen (Plan AE 4.2); the poll then only
  // double-checks every 30 s, and goes back to every 5 s whenever the channel is down.
  const [liveUp, setLiveUp] = useState(false);
  const { data, isPending, isError, refetch } = useEvent(id, liveUp ? 30_000 : 5_000);
  const reload = useRef(0);
  const reloadSoon = () => {
    window.clearTimeout(reload.current);
    // A burst of check-ins reads the report once.
    reload.current = window.setTimeout(() => void refetch(), 800);
  };
  const live = useLiveChannel(
    id,
    data?.liveTicket,
    (msg) => {
      if (!push((d) => applyToReport(d, msg))) reloadSoon();
    },
    () => void refetch(),
  );
  useEffect(() => setLiveUp(live), [live]);
  useEffect(() => () => window.clearTimeout(reload.current), []);
  const setAttendance = useSetAttendance(id);
  const del = useDeleteEvent();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const navigate = useNavigate();
  const avatarOf = useAvatarOf();
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const counts = useMemo(() => {
    const c = { present: 0, late: 0, absent: 0 };
    data?.rows.forEach((r) => c[r.status]++);
    return c;
  }, [data]);

  const rows = useMemo(() => {
    const needle = fold(q.trim());
    return (data?.rows ?? []).filter((r) => (filter === 'all' || r.status === filter) && (!needle || fold(r.fullName).includes(needle)));
  }, [data, filter, q]);

  if (isPending) return <Spinner area="page" />;
  if (isError || !data) return <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">Không tìm thấy sự kiện.</p>;
  const e = data.event;

  const toggle = async (r: AttendanceRow) => {
    const present = r.status === 'absent';
    if (!present && !(await confirm(`Huỷ check-in của ${r.fullName}?`, { title: 'Huỷ check-in', danger: true, confirmText: 'Huỷ check-in' }))) return;
    setBusy(r.memberId);
    try {
      await setAttendance.mutateAsync({ memberId: r.memberId, present });
      toast.success(present ? `Đã check-in hộ ${r.fullName}` : `Đã huỷ check-in của ${r.fullName}`);
    } catch (err) {
      if (!handleAuthError(err)) toast.error(friendlyError(err));
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!(await confirm(`Xoá "${e.title}" cùng toàn bộ dữ liệu điểm danh?`, { title: 'Xoá sự kiện', danger: true, confirmText: 'Xoá' }))) return;
    try {
      await del.mutateAsync(e.id);
      toast.success('Đã xoá sự kiện');
      navigate('/events');
    } catch (err) {
      if (!handleAuthError(err)) toast.error(friendlyError(err));
    }
  };

  const exportCsv = () =>
    downloadCsv(`diem-danh-${e.id}-${dateStamp()}.csv`, [
      ['Ho ten', 'Gen', 'Trang thai', 'Gio check-in', 'Cach'],
      ...data.rows.map((r) => [
        r.fullName,
        r.genName ?? '',
        STATUS[r.status].label,
        r.checkedInAt ? vnClock(r.checkedInAt) : '',
        r.method === 'qr' ? 'QR' : r.method === 'manual' ? 'Check-in hộ' : '',
      ]),
    ]);

  const iconButton =
    'grid h-10 w-10 sm:h-9 sm:w-9 place-items-center rounded-lg text-slate-500 dark:text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 dark:hover:bg-navy-700 dark:hover:text-slate-200';

  return (
    <div className={`${ui.page.manage} space-y-4`}>
      <Link to="/events" className="-my-2 inline-flex items-center gap-1 py-2 text-xs font-semibold text-slate-500 hover:text-brand-600 dark:text-slate-400">
        <ChevronLeft size={14} /> Sự kiện
      </Link>

      <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm dark:border-navy-700 dark:bg-navy-800">
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 break-words text-xl font-bold text-slate-800 dark:text-slate-100">{e.title}</h2>
          {/* Occasional actions stay small; presenting the QR is what this page is for. */}
          <div className="-mr-1.5 -mt-1 flex shrink-0 items-center">
            <button onClick={() => setEditing(true)} aria-label="Sửa sự kiện" title="Sửa" className={iconButton}>
              <Pencil size={17} />
            </button>
            {/* Deleting sits in the ⋯ menu, apart from the everyday actions (Polaris: never a
                destructive action beside a routine one). */}
            <MoreMenu
              label="Thao tác khác với sự kiện"
              items={[
                { label: 'Xuất CSV điểm danh', icon: Download, onClick: exportCsv },
                { label: 'Xoá sự kiện', icon: Trash2, danger: true, onClick: () => void remove() },
              ]}
            />
          </div>
        </div>
        {/* Details on the left, presenting the QR in the bottom-right corner (full width on phones). */}
        <div className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <ul className="flex min-w-0 flex-wrap gap-x-4 gap-y-1.5 text-sm text-slate-500 dark:text-slate-400">
            <li className="flex items-center gap-1.5 tabular-nums"><Clock size={15} className="text-slate-500 dark:text-slate-400" /> {wallTime(e.startsAt)}</li>
            {e.location && <li className="flex items-center gap-1.5"><MapPin size={15} className="text-slate-500 dark:text-slate-400" /> {e.location}</li>}
            <li className="flex items-center gap-1.5"><Users size={15} className="text-slate-500 dark:text-slate-400" /> {e.audienceLabel}</li>
            {e.kind !== 'event' && <li className="font-semibold text-violet-600 dark:text-violet-300">{EVENT_KIND_LABEL[e.kind]}</li>}
            <li className="flex items-center gap-1.5"><Timer size={15} className="text-slate-500 dark:text-slate-400" /> Muộn sau {e.lateMinutes} phút</li>
          </ul>
          <Link
            to={`/events/${e.id}/present`}
            className="flex w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 min-h-11 py-2 text-sm font-bold text-white shadow-sm hover:bg-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 sm:w-auto"
          >
            <Presentation size={17} /> Trình chiếu QR check-in
          </Link>
        </div>
      </div>

      {/* The figures first (as drawn, Plan BD): who came on time, late, not at all, and the rate. */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Có mặt" value={counts.present} sub="đúng giờ" tone="success" />
        <StatCard label="Muộn" value={counts.late} sub={`sau ${e.lateMinutes} phút`} tone={counts.late ? 'warning' : 'plain'} />
        <StatCard label="Vắng" value={counts.absent} sub={`trên ${data.rows.length} người`} />
        <StatCard label="Tỉ lệ" value={data.rows.length ? `${Math.round(((counts.present + counts.late) / data.rows.length) * 100)}%` : '–'} sub="có mặt và muộn" />
      </div>

      <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:p-5 dark:border-navy-700 dark:bg-navy-800">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <FilterPills
            label="Lọc điểm danh"
            className="flex-wrap"
            value={filter}
            onChange={setFilter}
            items={[
              { key: 'all', label: 'Tất cả', count: data.rows.length },
              { key: 'present', label: 'Có mặt', count: counts.present },
              { key: 'late', label: 'Muộn', count: counts.late },
              { key: 'absent', label: 'Vắng', count: counts.absent },
            ]}
          />
          <label className="relative block lg:w-72">
            <span className="sr-only">Tìm theo tên</span>
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
            <input
              value={q}
              onChange={(ev) => setQ(ev.target.value)}
              placeholder="Tìm theo tên"
              className={`${ui.field} pl-9 pr-3`}
            />
          </label>
        </div>

        {rows.length === 0 && <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">{q.trim() ? 'Không ai khớp tên này' : EMPTY[filter]}</p>}
        <ul className="divide-y divide-slate-100 dark:divide-navy-700/60">
          {rows.map((r) => (
            <li key={r.memberId} data-testid="attendance-row" data-status={r.status} className="flex items-center gap-3 py-2.5">
              <Avatar name={r.fullName} url={avatarOf(r.memberId)} className="h-9 w-9 text-sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-700 dark:text-slate-200">{r.fullName}</p>
                {/* One line whatever the status, so rows keep the same height in every filter. Time only: the date is the event's. */}
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {r.genName ?? ''}
                  {r.checkedInAt && `${r.genName ? ' · ' : ''}${vnClock(r.checkedInAt).slice(0, 5)}${r.method === 'manual' ? ' · check-in hộ' : ''}`}
                </p>
              </div>
              {/* Fixed widths, so the badge and the button line up whichever filter is on. */}
              <span className={`w-16 shrink-0 rounded-full py-0.5 text-center text-xs font-bold ${STATUS[r.status].cls}`}>{STATUS[r.status].label}</span>
              <button
                onClick={() => void toggle(r)}
                disabled={busy === r.memberId}
                aria-label={`${r.status === 'absent' ? 'Check-in hộ' : 'Huỷ check-in của'} ${r.fullName}`}
                className={`${ui.button.secondarySm} shrink-0 !px-2.5 !text-xs sm:w-28 ${r.status === 'absent' ? '' : 'hover:text-rose-700 dark:hover:text-rose-300'}`}
              >
                {/* A phone keeps the name's room: the short word there. */}
                {busy === r.memberId ? <Loader2 size={13} className="mx-auto animate-spin" /> : r.status === 'absent' ? (
                  <><span className="sm:hidden">Điểm danh</span><span className="hidden sm:inline">Check-in hộ</span></>
                ) : (
                  <><span className="sm:hidden">Huỷ</span><span className="hidden sm:inline">Huỷ check-in</span></>
                )}
              </button>
            </li>
          ))}
        </ul>
      </div>

      {editing && <EventEditor event={e} onClose={() => setEditing(false)} />}
    </div>
  );
}
