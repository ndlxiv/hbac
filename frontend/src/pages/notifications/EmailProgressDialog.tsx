import { friendlyError, type Announcement, type EmailRound } from '@hbac/contract';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Loader2, Mail } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useEmailAnnouncement } from '../../services/queries';
import { qk } from '../../services/keys';
import { useModal } from '../../hooks/use-modal';

/**
 * How far an announcement's email has got (28/11/2026: one send, one bar). The mail went into the outbox with the
 * announcement and started at once; while this is open it keeps asking the server to send on (each call sends for
 * about 20 s), and closing it stops nothing: the minute job sends the rest. Only the day's limit or a missing account
 * stops it, said in words.
 */
export function EmailProgressDialog({ announcement, onClose }: { announcement: Announcement; onClose: () => void }) {
  const dialogRef = useModal<HTMLDivElement>(onClose);
  const round = useEmailAnnouncement();
  const qc = useQueryClient();
  const [state, setState] = useState<EmailRound | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(true);
  const stop = useRef(false);
  const roundRef = useRef(round);
  roundRef.current = round;

  useEffect(() => {
    stop.current = false;
    void (async () => {
      try {
        let before = -1;
        for (;;) {
          const r = await roundRef.current.mutateAsync(announcement.id);
          setState(r);
          if (r.stopped || r.pending === 0 || stop.current) break;
          // Nothing moved: another run is sending them right now (the one started with the announcement). Ask again
          // in a moment rather than at once, so the bar follows it without hammering the server.
          const moved = r.sent + r.failed;
          if (moved === before) await new Promise((res) => setTimeout(res, 1500));
          before = moved;
        }
      } catch (e) {
        setError(friendlyError(e));
      } finally {
        setRunning(false);
        void qc.invalidateQueries({ queryKey: qk.announcements });
      }
    })();
    return () => {
      stop.current = true;
    };
  }, [announcement.id, qc]);

  const total = state ? state.sent + state.failed + state.pending : announcement.recipientCount;
  const done = state ? state.sent + state.failed : 0;
  const pct = total ? Math.round((done / total) * 100) : 0;

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center sm:p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm" onClick={onClose} />
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Gửi email thông báo" data-testid="email-progress" className="modal-in relative w-full max-w-md space-y-4 rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl dark:bg-navy-800">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
            {running ? <Loader2 size={20} className="animate-spin" /> : state?.stopped || error ? <AlertTriangle size={20} /> : <CheckCircle2 size={20} />}
          </span>
          <div className="min-w-0">
            <p className="font-bold text-slate-800 dark:text-slate-100">{running ? 'Đang gửi email…' : state?.stopped || error ? 'Email chưa gửi hết' : 'Đã gửi email xong'}</p>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">{announcement.title}</p>
          </div>
        </div>

        <div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-navy-900">
            <div className="h-full rounded-full bg-brand-500 transition-[width] duration-500" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 flex justify-between text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400" data-testid="email-progress-count">
            <span>
              <Mail size={12} className="-mt-0.5 mr-1 inline" />
              {state?.sent ?? 0}/{total} đã gửi
            </span>
            {(state?.failed ?? 0) > 0 && <span className="text-rose-600 dark:text-rose-300">{state?.failed} lỗi</span>}
          </p>
        </div>

        {running && (
          <p className="text-sm text-slate-600 dark:text-slate-300">Bạn có thể đóng cửa sổ này, hệ thống vẫn gửi tiếp cho đến hết.</p>
        )}

        {(state?.stopped || error) && (
          <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
            {state?.stopped ?? error}
          </p>
        )}

        <button
          onClick={() => {
            stop.current = true;
            onClose();
          }}
          className="w-full rounded-xl bg-slate-100 min-h-11 py-2 text-sm font-bold text-slate-700 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-200 dark:hover:bg-navy-600"
        >
          Đóng
        </button>
      </div>
    </div>
  );
}
