import { ErrorState } from '../../components/ui/StatePanel';
import { RefreshCw, Search } from 'lucide-react';
import { useMemo, useState, type MutableRefObject } from 'react';
import { useLogs } from '../../services/queries';
import { filterLogs, type LevelFilter } from './filter-logs';
import * as ui from '../../components/ui/styles';
import { DataTable } from '../../components/ui/DataTable';
import { PageBar } from '../../components/ui/PageBar';
import { useMediaQuery } from '../../hooks/use-media-query';
import { usePaged } from '../../hooks/use-paged';
import { useTallest } from '../../hooks/use-tallest';
import { Select } from '../../components/ui/Select';

/** The most rows the server gives (MAX_LIMIT in api/src/db/log.ts), read once and paged here. */
const LOG_LIMIT = 500;

/** Lines written before Plan BH joined their parts with a middle dot; they read with commas now, as new ones are written. */
const readable = (text: string) => text.replace(/\s*[·—]\s*/g, ', ');

export function Logs() {
  const [search, setSearch] = useState('');
  const [level, setLevel] = useState<LevelFilter>('ALL');

  // The newest rows the server gives at most, read once and paged on the screen (Plan BK, in place
  // of "Xem thêm"); the text search stays client-side so typing does not fire a request per keystroke.
  const { data, isPending: loading, isFetching, isError, refetch } = useLogs({ limit: LOG_LIMIT });
  const logs = useMemo(() => data?.logs ?? [], [data?.logs]);

  const filteredLogs = useMemo(() => filterLogs(logs, search, level), [logs, search, level]);
  // One set of pages for the phone's rows and the table, each with its own row estimate. Rows differ in
  // height (details wrap), so the list also keeps the tallest page shown.
  const wide = useMediaQuery('(min-width: 1024px)');
  const paged = usePaged(filteredLogs, { id: 'logs', rowEstimate: wide ? 45 : 100, resetKey: `${search}|${level}` });
  const tallest = useTallest(paged.pages > 1, `${paged.per}|${search}|${level}|${wide}`);
  const holdRef = (el: HTMLElement | null) => {
    tallest.ref.current = el;
  };
  const hold = (extra: number) => Math.max(paged.minHeight ? paged.minHeight + extra : 0, tallest.minHeight ?? 0) || undefined;

  const total = data?.statistics.totalLogs ?? logs.length;
  const chip = (lv: string) => (
    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-bold ${LEVEL_CHIP[lv] ?? LEVEL_CHIP.INFO}`}>{LEVEL_LABEL[lv] ?? lv}</span>
  );

  return (
    <div className={`${ui.page.manage} space-y-4`}>
      <div className="flex items-center justify-end">
        <button onClick={() => void refetch()} disabled={isFetching} className={`${ui.button.secondarySm} shrink-0`}>
          {isFetching && <RefreshCw size={14} className="animate-spin" aria-hidden />} Tải lại
        </button>
      </div>

      {/* As drawn (Plan BF): the search and the level in the card's head, the rows under it, how
          many are shown and "Xem thêm" at its foot. */}
      <section aria-label="Nhật ký" className={`${ui.card} !p-0 overflow-clip`}>
        <div className="flex flex-wrap gap-2 border-b border-slate-100 px-4 py-3 sm:px-5 dark:border-navy-700">
          <label className="relative block min-w-0 flex-1 sm:max-w-[16rem]">
            <span className="sr-only">Tìm trong nhật ký</span>
            <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm nhật ký" className={`${ui.field} pl-9`} />
          </label>
          <label className="block">
            <span className="sr-only">Lọc theo mức</span>
            <Select value={level} onChange={(e) => setLevel(e.target.value as LevelFilter)} className={`${ui.fieldBox} w-32 pr-8 sm:w-36`}>
              <option value="ALL">Mọi mức</option>
              <option value="INFO">Thông tin</option>
              <option value="ERROR">Lỗi</option>
            </Select>
          </label>
        </div>

      {loading ? (
        <div className="animate-pulse space-y-3 p-5">
          {[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-5 rounded bg-slate-100 dark:bg-navy-700" />)}
        </div>
      ) : isError && !data ? (
        <ErrorState detail="Chưa tải được nhật ký." retry={() => void refetch()} />
      ) : filteredLogs.length === 0 ? (
        <p className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400">Không tìm thấy dòng nào khớp</p>
      ) : (
        <DataTable
          label="Nhật ký"
          rows={paged.rows}
          rowKey={(log, i) => `${log.timestamp}-${i}`}
          bodyRef={wide ? paged.listRef : undefined}
          boxRef={holdRef}
          minHeight={hold(wide ? 37 : 0)}
          // A phone: one row a line, what happened first.
          cards={{
            below: 'lg',
            ref: wide ? undefined : (paged.listRef as MutableRefObject<HTMLUListElement | null>),
            render: (log) => (
              <div className="space-y-1 px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700 dark:bg-navy-700 dark:text-slate-200">{log.action}</span>
                  <span className="shrink-0 text-xs tabular-nums text-slate-500 dark:text-slate-400">{when(log.timestamp)}</span>
                </div>
                <p className="break-words text-sm text-slate-700 dark:text-slate-200">{readable(log.details)}</p>
                <div className="flex items-center justify-between gap-2">
                  {/* Only what stands out earns a word (Plan BY): "Thông tin" stood on nearly every row. */}
                  {log.level !== 'INFO' && chip(log.level)}
                  <span className="ml-auto font-mono text-xs text-slate-500 dark:text-slate-400">{log.user}</span>
                </div>
              </div>
            ),
          }}
          columns={[
            { key: 'action', header: 'Thao tác', className: 'pl-5', cell: (log) => <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700 dark:bg-navy-700 dark:text-slate-200">{log.action}</span> },
            { key: 'level', header: 'Mức', cell: (log) => chip(log.level) },
            { key: 'details', header: 'Chi tiết', className: 'max-w-md text-slate-700 dark:text-slate-200', cell: (log) => <span className="line-clamp-2">{readable(log.details)}</span> },
            { key: 'user', header: 'Người dùng', className: 'font-mono text-xs text-slate-600 dark:text-slate-300', cell: (log) => log.user },
            { key: 'at', header: 'Thời gian', align: 'right', className: 'whitespace-nowrap pr-5 tabular-nums text-slate-500 dark:text-slate-400', cell: (log) => when(log.timestamp) },
          ]}
        />
      )}
        {/* What is shown, the rows per page and the pages (Plan BK). */}
        {!loading && (
          <PageBar
            paged={paged}
            noun="dòng"
            note={logs.length < total ? `Đang xem ${logs.length.toLocaleString('vi-VN')} dòng mới nhất trong ${total.toLocaleString('vi-VN')} dòng.` : undefined}
          />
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
