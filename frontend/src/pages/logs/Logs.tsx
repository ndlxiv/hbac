import { Inbox, RefreshCw, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useLogs } from '../../services/queries';
import { filterLogs, type LevelFilter } from './filter-logs';
import * as ui from '../../components/ui/styles';

export function Logs() {
  const [search, setSearch] = useState('');
  const [level, setLevel] = useState<LevelFilter>('ALL');

  // The server already caps `limit`; the text search stays client-side so
  // typing does not fire a request per keystroke.
  const [limit, setLimit] = useState(50);
  const { data, isPending: loading, isFetching, refetch } = useLogs({ limit });
  const logs = data?.logs ?? [];

  const filteredLogs = useMemo(() => filterLogs(logs, search, level), [logs, search, level]);

  const total = data?.statistics.totalLogs ?? logs.length;
  const chip = (lv: string) => (
    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-bold ${LEVEL_CHIP[lv] ?? LEVEL_CHIP.INFO}`}>{LEVEL_LABEL[lv] ?? lv}</span>
  );

  return (
    <div className={`${ui.page.manage} space-y-4`}>
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-sm text-slate-600 dark:text-slate-300">Việc đã diễn ra trên hệ thống, mới nhất ở trên.</p>
        <button onClick={() => void refetch()} disabled={isFetching} className={`${ui.button.secondarySm} shrink-0`}>
          {isFetching && <RefreshCw size={14} className="animate-spin" aria-hidden />} Tải lại
        </button>
      </div>

      {/* As drawn (Plan BF): the search and the level in the card's head, the rows under it, how
          many are shown and "Xem thêm" at its foot. */}
      <section aria-label="Nhật ký" className={`${ui.card} !p-0 overflow-hidden`}>
        <div className="flex flex-wrap gap-2 border-b border-slate-100 px-4 py-3 sm:px-5 dark:border-navy-700">
          <label className="relative block min-w-0 flex-1 sm:max-w-[16rem]">
            <span className="sr-only">Tìm trong nhật ký</span>
            <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm thao tác, người, nội dung" className={`${ui.field} pl-9`} />
          </label>
          <label className="block">
            <span className="sr-only">Lọc theo mức</span>
            <select value={level} onChange={(e) => setLevel(e.target.value as LevelFilter)} className={`${ui.fieldBox} w-36 pr-8`}>
              <option value="ALL">Mọi mức</option>
              <option value="INFO">Thông tin</option>
              <option value="ERROR">Lỗi</option>
            </select>
          </label>
        </div>

      {loading ? (
        <div className="animate-pulse space-y-3 p-5">
          {[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-5 rounded bg-slate-100 dark:bg-navy-700" />)}
        </div>
      ) : filteredLogs.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-12 text-slate-500 dark:text-slate-400">
          <Inbox size={32} strokeWidth={1.5} aria-hidden />
          <p className="text-sm">Không tìm thấy dòng nào khớp</p>
        </div>
      ) : (
        <>
          {/* A phone: one row a line, what happened first. */}
          <ul className="divide-y divide-slate-100 lg:hidden dark:divide-navy-700">
            {filteredLogs.map((log, i) => (
              <li key={`${log.timestamp}-${i}`} className="space-y-1 px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700 dark:bg-navy-700 dark:text-slate-200">{log.action}</span>
                  <span className="shrink-0 text-xs tabular-nums text-slate-500 dark:text-slate-400">{when(log.timestamp)}</span>
                </div>
                <p className="break-words text-sm text-slate-700 dark:text-slate-200">{log.details}</p>
                <div className="flex items-center justify-between gap-2">
                  {chip(log.level)}
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">{log.user}</span>
                </div>
              </li>
            ))}
          </ul>

          <table className="hidden w-full text-left text-sm lg:table">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-400">
              <tr>
                <th className="px-5 py-2.5 font-bold">Thao tác</th>
                <th className="px-3 py-2.5 font-bold">Mức</th>
                <th className="px-3 py-2.5 font-bold">Chi tiết</th>
                <th className="px-3 py-2.5 font-bold">Người dùng</th>
                <th className="px-5 py-2.5 text-right font-bold">Thời gian</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-navy-700">
              {filteredLogs.map((log, i) => (
                <tr key={`${log.timestamp}-${i}`} className="hover:bg-slate-50 dark:hover:bg-navy-700/40">
                  <td className="px-5 py-2.5">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700 dark:bg-navy-700 dark:text-slate-200">{log.action}</span>
                  </td>
                  <td className="px-3 py-2.5">{chip(log.level)}</td>
                  <td className="max-w-md px-3 py-2.5 text-slate-700 dark:text-slate-200"><span className="line-clamp-2">{log.details}</span></td>
                  <td className="px-3 py-2.5 font-mono text-xs text-slate-600 dark:text-slate-300">{log.user}</td>
                  <td className="whitespace-nowrap px-5 py-2.5 text-right text-sm tabular-nums text-slate-500 dark:text-slate-400">{when(log.timestamp)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
        {!loading && logs.length > 0 && (
          <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-xs text-slate-500 sm:px-5 dark:border-navy-700 dark:text-slate-400">
            <span>Hiện {filteredLogs.length} trên {total.toLocaleString('vi-VN')} dòng</span>
            {logs.length < total && limit < 500 && (
              <button type="button" onClick={() => setLimit((n) => Math.min(500, n + 50))} disabled={isFetching} className={ui.button.secondarySm}>
                Xem thêm
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

const LEVEL_CHIP: Record<string, string> = {
  INFO: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  WARN: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  WARNING: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  ERROR: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
};

const LEVEL_LABEL: Record<string, string> = { INFO: 'Thông tin', WARN: 'Cảnh báo', WARNING: 'Cảnh báo', ERROR: 'Lỗi' };

/** "2026-10-17 09:05:12" (Vietnam time, as stored) read as "17/10 09:05" (as drawn). */
function when(stamp: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(stamp ?? ''));
  return m ? `${m[3]}/${m[2]} ${m[4]}:${m[5]}` : String(stamp ?? '');
}
