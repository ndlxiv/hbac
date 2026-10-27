import type { BillDetail } from '@hbac/contract';
import { AlertTriangle, Check, Copy, HandCoins, Loader2, ThumbsDown, ThumbsUp } from 'lucide-react';
import { useState } from 'react';
import * as ui from '../../components/ui/styles';
import { copyToClipboard, formatCurrency } from '../../lib/format';
import { hasWork, timelineText, timelineWhen, workSentence, type BillWork } from './bill-work';
import type { useBillWork } from './use-bill-work';

type Doing = ReturnType<typeof useBillWork>;

function CopyValue({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <span className="text-slate-500 dark:text-slate-400">{label}</span>
      <span className="flex min-w-0 items-center gap-1.5">
        <strong className="min-w-0 break-all tabular-nums text-slate-800 dark:text-slate-100">{value}</strong>
        <button
          type="button"
          aria-label={`Sao chép ${label.toLowerCase()}`}
          onClick={() => void copyToClipboard(value).then((ok) => { if (ok) { setCopied(true); setTimeout(() => setCopied(false), 1500); } })}
          className={ui.iconButton}
        >
          {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
        </button>
      </span>
    </div>
  );
}

/**
 * "Việc của bạn" (Plan BV), at the head of the khoản's dialog when something waits on the viewer: one
 * sentence saying what, the buttons for it, and for a reimbursement the account to pay into. It
 * goes away by itself once the work is done and the khoản is read again.
 */
export function BillWorkBox({ bill, work, doing }: { bill: BillDetail; work: BillWork; doing: Doing }) {
  if (!hasWork(work)) return null;
  const { busy } = doing;
  const idle = busy === null;
  const spin = (key: string) => busy === key && <Loader2 size={16} className="animate-spin" aria-hidden />;
  return (
    <section aria-labelledby="bill-work-title" data-testid="bill-work" className="mb-4 rounded-2xl border border-brand-200 bg-brand-50/60 p-4 dark:border-brand-500/30 dark:bg-brand-500/10">
      <h2 id="bill-work-title" className="text-sm font-bold text-brand-700 dark:text-brand-300">Việc của bạn</h2>
      {workSentence(bill, work).map((t) => (
        <p key={t} className="mt-1 text-sm text-slate-700 dark:text-slate-200">{t}</p>
      ))}

      {(work.approve || work.reject) && (
        <>
          {work.approveBlocked && (
            <p className="mt-2 flex items-start gap-2 text-xs text-amber-700 dark:text-amber-300">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden /> {work.approveBlocked}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {work.approve && (
              <button type="button" onClick={() => void doing.approve()} disabled={!idle} className={ui.button.primary}>
                {spin('approve') || <ThumbsUp size={16} aria-hidden />} Duyệt khoản
              </button>
            )}
            {work.reject && (
              <button type="button" onClick={() => void doing.reject()} disabled={!idle} className={ui.button.secondary}>
                {spin('reject') || <ThumbsDown size={16} aria-hidden />} Từ chối khoản
              </button>
            )}
          </div>
        </>
      )}

      {work.toConfirm.length >= 2 && (
        <div className="mt-3">
          <button type="button" onClick={() => void doing.confirmAll(work.toConfirm)} disabled={!idle} className={ui.button.success}>
            {spin('all') || <Check size={16} aria-hidden />} Xác nhận cả {work.toConfirm.length} phần
          </button>
        </div>
      )}
      {work.toConfirm.length === 1 && (
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Xác nhận ở dòng của {work.toConfirm[0]!.memberName} trong bảng bên dưới.</p>
      )}

      {work.refund && bill.refund && (
        <div className="mt-3 space-y-2 rounded-xl bg-white p-3 dark:bg-navy-900" data-testid="refund-box">
          {bill.refund.bankNumber ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <div className="min-w-0 flex-1 space-y-1.5">
                <CopyValue label="Ngân hàng" value={bill.refund.bankCode} />
                <CopyValue label="Số tài khoản" value={bill.refund.bankNumber} />
                {bill.refund.bankOwner && <CopyValue label="Chủ tài khoản" value={bill.refund.bankOwner} />}
                <CopyValue label="Số tiền" value={formatCurrency(bill.total)} />
                <CopyValue label="Nội dung" value={bill.refund.transferContent} />
              </div>
              {bill.refund.qrUrl && (
                <img src={bill.refund.qrUrl} alt={`Mã QR chuyển ${formatCurrency(bill.total)} cho ${bill.payerName}`} className="mx-auto h-40 w-40 rounded-lg border border-slate-100 object-contain dark:border-navy-700" />
              )}
            </div>
          ) : (
            <p className="flex items-start gap-2 text-xs text-amber-700 dark:text-amber-300">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden /> {bill.payerName} chưa điền tài khoản ngân hàng. Nhờ họ điền ở Cài đặt tài khoản rồi chuyển khoản.
            </p>
          )}
        </div>
      )}
      {work.refund && (
        <div className="mt-3">
          <button type="button" onClick={() => void doing.payBack()} disabled={!idle} className={ui.button.success}>
            {spin('refund') || <HandCoins size={16} aria-hidden />} Đã hoàn tiền
          </button>
        </div>
      )}
    </section>
  );
}

/** The khoản's history, oldest first, one line each with when. */
export function BillTimeline({ entries }: { entries: BillDetail['timeline'] }) {
  if (entries.length === 0) return null;
  return (
    <section aria-labelledby="bill-timeline-title" className="mt-4" data-testid="bill-timeline">
      <h3 id="bill-timeline-title" className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Lịch sử khoản</h3>
      <ol className="space-y-1.5 border-l border-slate-200 pl-3 dark:border-navy-700">
        {entries.map((e, i) => (
          <li key={`${e.kind}-${i}`} className="text-sm text-slate-700 dark:text-slate-200">
            <span>{timelineText(e)}</span>
            <span className="ml-2 whitespace-nowrap text-xs text-slate-500 tabular-nums dark:text-slate-400">{timelineWhen(e)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
