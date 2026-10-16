import type { Announcement } from '@hbac/contract';
import { CheckCircle2, Circle, Loader2, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { fold } from '../members/directory-filter';
import { useAnnouncementReceipts } from '../../services/queries';
import * as ui from '../../components/ui/styles';

type Tab = 'read' | 'unread';

/** 'dd/MM HH:mm' in Vietnam time. */
function vnStamp(iso: string): string {
  return new Date(iso).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Who has read one announcement and who has not, for its sender. */
export function ReceiptsDialog({ announcement, onClose }: { announcement: Announcement; onClose: () => void }) {
  const { data, isPending } = useAnnouncementReceipts(announcement.id);
  const [tab, setTab] = useState<Tab>('read');
  const [q, setQ] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const rows = useMemo(() => {
    const list = (tab === 'read' ? data?.read : data?.unread) ?? [];
    const needle = fold(q.trim());
    return needle ? list.filter((r) => fold(r.fullName).includes(needle)) : list;
  }, [data, tab, q]);

  const tabButton = (key: Tab, label: string, count: number | undefined) => (
    <button
      role="tab"
      aria-selected={tab === key}
      onClick={() => setTab(key)}
      className={`flex-1 rounded-lg py-2 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
        tab === key ? 'bg-white text-slate-800 shadow-sm dark:bg-navy-700 dark:text-white' : 'text-slate-600 hover:text-slate-800 dark:text-slate-300 dark:hover:text-slate-100'
      }`}
    >
      {label} {count !== undefined && <span className="tabular-nums">({count})</span>}
    </button>
  );

  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center sm:items-center sm:p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm" onClick={onClose} />
      <div
        role="dialog"
        aria-label={`Ai đã đọc: ${announcement.title}`}
        data-testid="receipts-dialog"
        className="modal-in relative flex max-h-[85dvh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:bg-navy-800"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-5 pb-4 dark:border-navy-700">
          <div className="min-w-0">
            <p className="truncate font-bold text-slate-800 dark:text-slate-100">{announcement.title}</p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Đã đọc {announcement.readCount}/{announcement.recipientCount}
              {announcement.requireAck && ' · Yêu cầu xác nhận'}
            </p>
          </div>
          <button onClick={onClose} aria-label="Đóng" className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-700">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-3 p-5 pb-3">
          <div role="tablist" className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-navy-900">
            {tabButton('read', 'Đã đọc', data?.read.length)}
            {tabButton('unread', 'Chưa đọc', data?.unread.length)}
          </div>
          <label className="relative block">
            <span className="sr-only">Tìm theo tên</span>
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm theo tên"
              className={`${ui.field} pl-9 pr-3`}
            />
          </label>
        </div>

        <div className="min-h-[12rem] flex-1 overflow-y-auto px-5 pb-5">
          {isPending && <Loader2 size={20} className="mx-auto my-8 animate-spin text-brand-700 dark:text-brand-300" />}
          {!isPending && rows.length === 0 && (
            <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              {q ? 'Không có ai khớp tên này' : tab === 'read' ? 'Chưa có ai đọc' : 'Tất cả đã đọc'}
            </p>
          )}
          <ul className="divide-y divide-slate-100 dark:divide-navy-700/60">
            {rows.map((r) => (
              <li key={r.memberId} data-testid={`receipt-${tab}`} className="flex items-center gap-3 py-2.5">
                {r.readAt ? (
                  <CheckCircle2 size={18} className="shrink-0 text-emerald-700 dark:text-emerald-400" />
                ) : (
                  <Circle size={18} className="shrink-0 text-slate-300 dark:text-navy-600" />
                )}
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-700 dark:text-slate-200">{r.fullName}</span>
                {r.genName && (
                  <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-navy-700 dark:text-slate-300">
                    {r.genName}
                  </span>
                )}
                {r.readAt && <span className="shrink-0 text-xs tabular-nums text-slate-500 dark:text-slate-400">{vnStamp(r.readAt)}</span>}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
