import type { BillMailRound } from '@hbac/contract';
import { AlertTriangle, BellRing, CheckCircle2, Loader2, Mail, MailWarning, RotateCw } from 'lucide-react';
import * as ui from '../../components/ui/styles';
import { mailErrorText } from '../../lib/bill-mail-progress';
import { vnClock } from '../../lib/format';

const TITLE: Record<BillMailRound['kind'], string> = { notice: 'Mail thông báo', remind: 'Mail nhắc nợ' };

/**
 * A bill's mail as its creator, payer and approvers see it (Plan BM): for the notice and the last
 * reminder, how many got it, who is still waiting, who failed and why, who needed none. Kept current
 * by the live channel while the bill is open; "Gửi lại cho người lỗi" puts the failed ones back.
 */
export function BillMailPanel({ rounds, canRetry, retrying, onRetry }: { rounds: BillMailRound[]; canRetry: boolean; retrying: boolean; onRetry: () => void }) {
  const failed = rounds.reduce((n, r) => n + r.failed, 0);
  return (
    <section aria-labelledby="bill-mail-title" className="mt-4 rounded-xl border border-slate-100 p-3 dark:border-navy-700" data-testid="bill-mail-status">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 id="bill-mail-title" className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
          <Mail size={16} aria-hidden className="text-slate-500 dark:text-slate-400" /> Mail
        </h4>
        {canRetry && failed > 0 && (
          <button type="button" onClick={onRetry} disabled={retrying} className={ui.button.secondarySm}>
            {retrying ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <RotateCw size={14} aria-hidden />} Gửi lại cho {failed} người lỗi
          </button>
        )}
      </div>
      <ul className="mt-2 space-y-3">
        {rounds.map((r) => (
          <MailRound key={r.kind} round={r} />
        ))}
      </ul>
    </section>
  );
}

function MailRound({ round: r }: { round: BillMailRound }) {
  const handled = r.sent + r.failed + r.skipped;
  const share = r.total ? Math.round((handled / r.total) * 100) : 0;
  const sending = r.pending > 0;
  const Icon = r.failed > 0 ? MailWarning : sending ? Loader2 : r.kind === 'remind' ? BellRing : CheckCircle2;
  const tone = r.failed > 0 ? 'text-rose-700 dark:text-rose-300' : sending ? 'text-brand-700 dark:text-brand-300' : 'text-emerald-700 dark:text-emerald-300';
  const headline = sending
    ? `Đang gửi: ${handled}/${r.total}`
    : r.failed > 0
      ? `Đã gửi ${r.sent}/${r.total}, ${r.failed} người chưa nhận được`
      : `Đã gửi đến ${r.sent}/${r.total} người`;

  return (
    <li>
      <div className="flex items-start gap-2">
        <Icon size={16} aria-hidden className={`mt-0.5 shrink-0 ${tone} ${sending && r.failed === 0 ? 'animate-spin motion-reduce:animate-none' : ''}`} />
        <div className="min-w-0 flex-1">
          <p className="text-sm text-slate-700 dark:text-slate-200">
            <span className="font-semibold">{TITLE[r.kind]}</span>
            <span className={`ml-2 font-semibold ${tone}`}>{headline}</span>
          </p>
          {r.lastAt && !sending && <p className="text-xs text-slate-500 dark:text-slate-400">Lần gửi gần nhất: {vnClock(r.lastAt)}</p>}
          {sending && (
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-navy-700" role="progressbar" aria-label={`${TITLE[r.kind]}: đã gửi`} aria-valuenow={share} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full rounded-full bg-brand-600 transition-[width] duration-300 motion-reduce:transition-none dark:bg-brand-400" style={{ width: `${Math.max(4, share)}%` }} />
            </div>
          )}
          {r.paused && (
            <p className="mt-1.5 flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-300">
              <AlertTriangle size={12} aria-hidden className="mt-0.5 shrink-0" /> {r.paused}
            </p>
          )}
          {r.failures.length > 0 && (
            <ul className="mt-1.5 space-y-1" aria-label="Người chưa nhận được mail">
              {r.failures.map((f) => (
                <li key={f.memberId} className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs dark:bg-rose-500/10">
                  <span className="font-semibold text-rose-700 dark:text-rose-300">{f.memberName}</span>
                  <span className="text-slate-600 dark:text-slate-300">: {mailErrorText(f.error)}</span>
                  {f.willRetry && <span className="block text-slate-500 dark:text-slate-400">Hệ thống sẽ tự thử lại sau ít phút.</span>}
                </li>
              ))}
            </ul>
          )}
          {r.skips.length > 0 && (
            <details className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              <summary className="-my-1 cursor-pointer py-1 hover:text-slate-700 dark:hover:text-slate-200">{r.skips.length} người không cần gửi</summary>
              <ul className="mt-1 space-y-0.5">
                {r.skips.map((s) => (
                  <li key={s.memberId}>
                    {s.memberName}: {s.reason}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </div>
    </li>
  );
}
