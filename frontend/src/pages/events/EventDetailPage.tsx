import { friendlyError, type AttendanceRow, type AttendanceStatus } from '@hbac/contract';
import { ChevronLeft, Download, Loader2, MapPin, Pencil, Presentation, Search, Trash2, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { dateStamp, downloadCsv } from '../../lib/csv';
import { vnClock, wallTime } from '../../lib/format';
import { fold } from '../members/directory-filter';
import { useDeleteEvent, useEvent, useSetAttendance } from '../../services/queries';
import { EventEditor } from './EventEditor';

const STATUS: Record<AttendanceStatus, { label: string; cls: string }> = {
  present: { label: 'Có mặt', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  late: { label: 'Muộn', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  absent: { label: 'Vắng', cls: 'bg-slate-100 text-slate-500 dark:bg-navy-700 dark:text-slate-300' },
};

type Filter = 'all' | AttendanceStatus;

/** One event: its attendance report, check-in on someone's behalf, CSV, and the way to the QR screen. */
export function EventDetailPage() {
  const id = Number(useParams().eventId);
  const { data, isPending, isError } = useEvent(id);
  const setAttendance = useSetAttendance(id);
  const del = useDeleteEvent();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const navigate = useNavigate();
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

  if (isPending) return <Loader2 size={24} className="mx-auto my-12 animate-spin text-brand-500" />;
  if (isError || !data) return <p className="py-12 text-center text-sm text-slate-400">Không tìm thấy sự kiện.</p>;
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

  const filterButton = (key: Filter, label: string, n: number) => (
    <button
      role="tab"
      aria-selected={filter === key}
      onClick={() => setFilter(key)}
      className={`shrink-0 rounded-lg px-3 py-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
        filter === key ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-300 dark:hover:bg-navy-600'
      }`}
    >
      {label} <span className="tabular-nums">{n}</span>
    </button>
  );

  const secondary =
    'flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 dark:bg-navy-700 dark:text-slate-200 dark:hover:bg-navy-600';

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <Link to="/events" className="-my-2 inline-flex items-center gap-1 py-2 text-xs font-semibold text-slate-500 hover:text-brand-600 dark:text-slate-400">
        <ChevronLeft size={14} /> Sự kiện
      </Link>

      <div className="space-y-4 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm dark:border-navy-700 dark:bg-navy-800">
        <div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">{e.title}</h2>
          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-slate-500 dark:text-slate-400">
            <span className="tabular-nums">{wallTime(e.startsAt)}</span>
            {e.location && <span className="flex items-center gap-1"><MapPin size={14} /> {e.location}</span>}
            <span className="flex items-center gap-1"><Users size={14} /> {e.audienceLabel}</span>
            <span>Muộn sau {e.lateMinutes} phút</span>
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <Link
            to={`/events/${e.id}/present`}
            className="col-span-2 flex items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 sm:col-span-1"
          >
            <Presentation size={16} /> Trình chiếu QR check-in
          </Link>
          <button onClick={exportCsv} className={secondary}>
            <Download size={16} /> Xuất CSV
          </button>
          <button onClick={() => setEditing(true)} className={secondary}>
            <Pencil size={16} /> Sửa
          </button>
          <button onClick={() => void remove()} aria-label="Xoá sự kiện" className={`${secondary} col-span-2 text-rose-600 sm:col-span-1 dark:text-rose-300`}>
            <Trash2 size={16} /> Xoá
          </button>
        </div>
      </div>

      <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:p-5 dark:border-navy-700 dark:bg-navy-800">
        <div role="tablist" aria-label="Lọc điểm danh" className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1">
          {filterButton('all', 'Tất cả', data.rows.length)}
          {filterButton('present', 'Có mặt', counts.present)}
          {filterButton('late', 'Muộn', counts.late)}
          {filterButton('absent', 'Vắng', counts.absent)}
        </div>
        <label className="relative block">
          <span className="sr-only">Tìm theo tên</span>
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={q}
            onChange={(ev) => setQ(ev.target.value)}
            placeholder="Tìm theo tên"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-700 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-600 dark:bg-navy-900 dark:text-slate-100"
          />
        </label>

        {rows.length === 0 && <p className="py-8 text-center text-sm text-slate-400">Không có ai</p>}
        <ul className="divide-y divide-slate-100 dark:divide-navy-700/60">
          {rows.map((r) => (
            <li key={r.memberId} data-testid="attendance-row" data-status={r.status} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-700 dark:text-slate-200">{r.fullName}</p>
                <p className="text-xs text-slate-400">
                  {r.genName ?? ''}
                  {r.checkedInAt && `${r.genName ? ' · ' : ''}${vnClock(r.checkedInAt)}${r.method === 'manual' ? ' · check-in hộ' : ''}`}
                </p>
              </div>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS[r.status].cls}`}>{STATUS[r.status].label}</span>
              <button
                onClick={() => void toggle(r)}
                disabled={busy === r.memberId}
                className={`w-28 shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-60 ${
                  r.status === 'absent'
                    ? 'bg-brand-50 text-brand-700 hover:bg-brand-100 dark:bg-brand-500/15 dark:text-brand-300'
                    : 'text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-500/10'
                }`}
              >
                {busy === r.memberId ? <Loader2 size={13} className="mx-auto animate-spin" /> : r.status === 'absent' ? 'Check-in hộ' : 'Huỷ check-in'}
              </button>
            </li>
          ))}
        </ul>
      </div>

      {editing && <EventEditor event={e} onClose={() => setEditing(false)} />}
    </div>
  );
}
