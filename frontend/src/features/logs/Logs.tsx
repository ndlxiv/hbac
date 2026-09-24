import { friendlyError, type LogEntry } from '@hbac/contract';
import { Filter, Inbox, List, RefreshCw, Search } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getApi } from '../../api';
import { useAuth } from '../../contexts/auth';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { filterLogs, type LevelFilter } from './filter-logs';

export function Logs() {
  const { token } = useAuth();
  const handleAuthError = useAuthGuard();
  const toast = useToast();
  const api = getApi();

  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [level, setLevel] = useState<LevelFilter>('ALL');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getLogs({ limit: 50 }, token ?? '');
      setLogs(res.logs);
    } catch (e) {
      if (!handleAuthError(e)) toast.error('Lỗi tải log: ' + friendlyError(e));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const filteredLogs = useMemo(() => filterLogs(logs, search, level), [logs, search, level]);

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex items-end justify-between">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800 dark:text-slate-100">
          <List size={20} className="text-slate-600 dark:text-slate-300" /> Logs
        </h2>
        <button
          onClick={() => void loadLogs()}
          disabled={loading}
          className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand-600 transition-colors hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-60 dark:text-brand-400"
        >
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      <div className="sticky top-0 z-10 space-y-2 border-b border-slate-100 bg-slate-50 py-2 dark:border-navy-800 dark:bg-navy-950">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <label htmlFor="logs-search" className="sr-only">
              Tìm kiếm log
            </label>
            <input
              id="logs-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm kiếm..."
              className="w-full rounded-xl border border-slate-200 py-2 pl-8 pr-3 text-sm shadow-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-100"
            />
            <Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" />
          </div>
          <div className="relative">
            <label htmlFor="logs-level" className="sr-only">
              Lọc theo mức
            </label>
            <select
              id="logs-level"
              value={level}
              onChange={(e) => setLevel(e.target.value as LevelFilter)}
              className="appearance-none rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-9 text-sm shadow-sm outline-none focus:border-brand-500 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-100"
            >
              <option value="ALL">Tất cả</option>
              <option value="INFO">INFO</option>
              <option value="ERROR">ERROR</option>
            </select>
            <Filter size={14} className="pointer-events-none absolute left-2.5 top-2.5 text-slate-400" />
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
        <div className="flex flex-col items-center gap-2 py-12 text-slate-400">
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
                  <span className="shrink-0 text-xs text-slate-400">{log.timestamp}</span>
                </div>
                <div className="break-words text-xs text-slate-600 dark:text-slate-300">{log.details}</div>
                <div className="mt-1 flex items-end justify-between">
                  <div
                    className={`text-xs font-bold ${log.level === 'ERROR' ? 'text-rose-500' : 'text-emerald-500'}`}
                  >
                    {log.level}
                  </div>
                  <div className="font-mono text-xs text-slate-400">by: {log.user}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop: table */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm dark:border-navy-700 dark:bg-navy-800 lg:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs uppercase text-slate-500 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3 font-semibold">Action</th>
                  <th className="px-4 py-3 font-semibold">Level</th>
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
                        className={`text-xs font-bold ${log.level === 'ERROR' ? 'text-rose-500' : 'text-emerald-500'}`}
                      >
                        {log.level}
                      </span>
                    </td>
                    <td className="max-w-md px-4 py-3 text-slate-600 dark:text-slate-300">
                      <span className="line-clamp-2">{log.details}</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">{log.user}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-xs text-slate-500 dark:text-slate-400">
                      {log.timestamp}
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
