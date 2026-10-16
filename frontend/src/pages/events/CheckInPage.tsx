import { friendlyError, type CheckInResult } from '@hbac/contract';
import { AlertTriangle, CheckCircle2, Clock, Loader2, QrCode } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { vnClock } from '../../lib/format';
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
            <CheckCircle2 size={56} className="mx-auto text-emerald-700 dark:text-emerald-400" />
            <div>
              <p className="text-xl font-bold text-slate-800 dark:text-slate-100">{result.already ? 'Bạn đã check-in rồi' : 'Check-in thành công'}</p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{result.eventTitle}</p>
            </div>
            <p className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold text-slate-600 dark:bg-navy-700 dark:text-slate-200">
              <Clock size={14} /> {vnClock(result.checkedInAt)}
              {result.late && <span className="ml-1 rounded-full bg-amber-100 px-2 text-xs font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">Muộn</span>}
            </p>
            <Link to="/portal" className="block text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300">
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
