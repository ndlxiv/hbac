import { friendlyError, type CheckInResult } from '@hbac/contract';
import { AlertTriangle, Check, CheckCircle2, Clock, Loader2, QrCode } from 'lucide-react';
import { lateFrom } from './events-list';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { vnClock } from '../../lib/format';
import * as ui from '../../components/ui/styles';
import { useCheckIn } from '../../services/queries';

/**
 * Where a scanned QR lands: /checkin/:eventId?c=<code>. Signed-out members go
 * through the login screen and come straight back here (RequireAuth keeps the
 * path and query). One button, one result.
 */
export function CheckInPage() {
  const eventId = Number(useParams().eventId);
  const code = useSearchParams()[0].get('c') ?? '';
  const checkIn = useCheckIn();
  const handleAuthError = useAuthGuard();
  const [result, setResult] = useState<CheckInResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    try {
      setResult(await checkIn.mutateAsync({ eventId, code }));
    } catch (e) {
      if (!handleAuthError(e)) setError(friendlyError(e));
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-6 text-center sm:py-12">
      <div className="w-full space-y-5 rounded-3xl border border-slate-100 bg-white p-6 shadow-sm sm:p-8 dark:border-navy-700 dark:bg-navy-800" data-testid="checkin-card">
        {result ? (
          <>
            {/* As drawn (Plan BF): a tick in a green circle, what and when, whether late, then home. */}
            <span className="mx-auto grid h-[72px] w-[72px] place-items-center rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              <Check size={36} aria-hidden />
            </span>
            <div>
              <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">{result.already ? 'Bạn đã check-in rồi' : 'Check-in thành công'}</h2>
              <p className="mt-1 text-slate-600 dark:text-slate-300">{result.eventTitle}</p>
            </div>
            <p className="flex items-center justify-center gap-2">
              <span className="inline-flex h-7 items-center gap-1.5 rounded-md bg-slate-100 px-2.5 text-sm font-semibold tabular-nums text-slate-600 dark:bg-navy-700 dark:text-slate-200">
                <Clock size={14} aria-hidden /> {vnClock(result.checkedInAt).slice(0, 5)}
              </span>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${result.late ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'}`}>
                {result.late ? 'Muộn' : 'Đúng giờ'}
              </span>
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {result.late ? `Muộn sau ${lateFrom(result.startsAt, result.lateMinutes)}. ` : ''}Đã ghi vào điểm danh của bạn.
            </p>
            <Link to="/portal" className={`${ui.button.secondary} w-full`}>
              Về trang cá nhân
            </Link>
          </>
        ) : !code ? (
          <>
            <QrCode size={48} className="mx-auto text-slate-300 dark:text-navy-600" />
            <p className="text-sm text-slate-500 dark:text-slate-400">Quét mã QR đang chiếu tại sự kiện để check-in.</p>
          </>
        ) : (
          <>
            <QrCode size={48} className="mx-auto text-brand-700 dark:text-brand-300" />
            <p className="text-xl font-bold text-slate-800 dark:text-slate-100">Điểm danh</p>
            {error && (
              <p role="alert" className="flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-left text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {error}
              </p>
            )}
            <button
              onClick={() => void submit()}
              disabled={checkIn.isPending}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-700 py-4 text-lg font-bold text-white shadow-lg shadow-brand-600/20 transition-transform hover:bg-brand-800 active:scale-[0.98] disabled:opacity-60"
            >
              {checkIn.isPending ? <Loader2 size={20} className="animate-spin" /> : <CheckCircle2 size={20} />} Check-in
            </button>
          </>
        )}
      </div>
    </div>
  );
}
