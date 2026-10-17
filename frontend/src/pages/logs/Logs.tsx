import { Filter, Inbox, List, RefreshCw, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useLogs } from '../../services/queries';
import { filterLogs, type LevelFilter } from './filter-logs';
import * as ui from '../../components/ui/styles';

export function Logs() {
  const [search, setSearch] = useState('');
  const [level, setLevel] = useState<LevelFilter>('ALL');

  // The server already caps `limit`; the text search stays client-side so
  // typing does not fire a request per keystroke.
  const { data, isPending: loading, isFetching, refetch } = useLogs({ limit: 50 });
  const logs = data?.logs ?? [];

  const filteredLogs = useMemo(() => filterLogs(logs, search, level), [logs, search, level]);

  return (
    <div className={`${ui.page.manage} space-y-4`}>
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-sm text-slate-600 dark:text-slate-300">Việc đã diễn ra trên hệ thống, mới nhất ở trên.</p>
        <button onClick={() => void refetch()} disabled={isFetching} className={`${ui.button.secondarySm} shrink-0`}>
          <RefreshCw size={14} className={isFetching ? 'animate-spin' : ''} /> Tải lại
        </button>
      </div>

      <div className="sticky top-0 z-10 space-y-2 border-b border-slate-100 bg-slate-50 py-2 dark:border-navy-800 dark:bg-navy-950">
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <label htmlFor="logs-search" className="sr-only">
              Tìm kiếm log
            </label>
            <input
              id="logs-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm kiếm..."
              className={`${ui.field} pl-8 pr-3 shadow-sm`}
            />
            <Search size={14} className="absolute left-2.5 top-2.5 text-slate-500 dark:text-slate-400" />
          </div>
          <div className="relative">
            <label htmlFor="logs-level" className="sr-only">
              Lọc theo mức
            </label>
            <select
              id="logs-level"
              value={level}
              onChange={(e) => setLevel(e.target.value as LevelFilter)}
              className={`${ui.field} appearance-none pl-8 pr-9 shadow-sm`}
            >
              <option value="ALL">Tất cả</option>
              <option value="INFO">Thông tin</option>
              <option value="ERROR">Lỗi</option>
            </select>
            <Filter size={14} className="pointer-events-none absolute left-2.5 top-2.5 text-slate-500 dark:text-slate-400" />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="animate-pulse space-y-2">
          {[...Array(5)].map((_, i) => (
            <div
              key={i}
              className="h-16 rounded-xl border border-slate-100 bg-white p-3 shadow-sm dark:border-navy-700 dark:bg-navy-800"
            >
              <div className="mb-2 flex justify-between">
                <div className="h-3 w-12 rounded bg-slate-200 dark:bg-navy-700" />
                <div className="h-2 w-20 rounded bg-slate-200 dark:bg-navy-700" />
              </div>
              <div className="mt-2 h-2 w-3/4 rounded bg-slate-200 dark:bg-navy-700" />
            </div>
          ))}
        </div>
      ) : filteredLogs.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-12 text-slate-500 dark:text-slate-400">
          <Inbox size={32} strokeWidth={1.5} />
          <p className="text-xs">Không tìm thấy log phù hợp</p>
        </div>
      ) : (
        <>
          {/* Mobile: cards */}
          <div className="space-y-2 lg:hidden">
            {filteredLogs.map((log, i) => (
              <div
                key={`${log.timestamp}-${i}`}
                className="rounded-xl border border-slate-100 bg-white p-3 shadow-sm dark:border-navy-700 dark:bg-navy-800"
              >
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600 dark:bg-navy-700 dark:text-slate-200">
                    {log.action}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-slate-500 dark:text-slate-400">{when(log.timestamp)}</span>
                </div>
                <div className="break-words text-xs text-slate-600 dark:text-slate-300">{log.details}</div>
                <div className="mt-1 flex items-end justify-between">
                  <div
                    className={`text-xs font-bold ${log.level === 'ERROR' ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-700 dark:text-emerald-400'}`}
                  >
                    {LEVEL_LABEL[log.level] ?? log.level}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{log.user}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop: table */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm dark:border-navy-700 dark:bg-navy-800 lg:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs uppercase text-slate-500 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3 font-semibold">Thao tác</th>
                  <th className="px-4 py-3 font-semibold">Mức</th>
                  <th className="px-4 py-3 font-semibold">Chi tiết</th>
                  <th className="px-4 py-3 font-semibold">Người dùng</th>
                  <th className="px-4 py-3 text-right font-semibold">Thời gian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-navy-700/50">
                {filteredLogs.map((log, i) => (
                  <tr
                    key={`${log.timestamp}-${i}`}
                    className="transition-colors hover:bg-slate-50 dark:hover:bg-navy-700/40"
                  >
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600 dark:bg-navy-700 dark:text-slate-200">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-bold ${log.level === 'ERROR' ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-700 dark:text-emerald-400'}`}
                      >
                        {LEVEL_LABEL[log.level] ?? log.level}
                      </span>
                    </td>
                    <td className="max-w-md px-4 py-3 text-slate-600 dark:text-slate-300">
                      <span className="line-clamp-2">{log.details}</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">{log.user}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-xs text-slate-500 dark:text-slate-400">
                      {when(log.timestamp)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

const LEVEL_LABEL: Record<string, string> = { INFO: 'Thông tin', WARN: 'Cảnh báo', WARNING: 'Cảnh báo', ERROR: 'Lỗi' };

/** "2026-10-17 09:05:12" (Vietnam time, as stored) read as "17/10/2026 09:05". */
function when(stamp: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(stamp ?? ''));
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : String(stamp ?? '');
}
