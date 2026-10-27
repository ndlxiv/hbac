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
 * What waits on the viewer, said calmly at the head of the khoản's people (Plan BV, drawn again in Plan BW):
 * one or two plain sentences and, for a reimbursement, the account to pay into. No box and no buttons:
 * the people's own rows carry the confirming, the foot carries approving and paying back.
 */
export function BillWorkNote({ bill, work }: { bill: BillDetail; work: BillWork }) {
  if (!hasWork(work)) return null;
  const lines = workSentence(bill, work);
  return (
    <section aria-label="Việc của bạn" data-testid="bill-work" className="space-y-3">
      {lines.map((t) => (
        <p key={t} className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{t}</p>
      ))}
      {work.approveBlocked && (
        <p className="flex items-start gap-2 text-xs text-amber-700 dark:text-amber-300">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden /> {work.approveBlocked}
        </p>
      )}
      {work.refund && bill.refund && (
        <div className="space-y-2 rounded-xl border border-slate-200 p-4 dark:border-navy-700" data-testid="refund-box">
          {bill.refund.bankNumber ? (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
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
    </section>
  );
}

/**
 * The foot of the dialog, only when the viewer has a decision on the whole khoản (Plan BW, as the BKO
 * dialog keeps its workflow buttons at the foot): refuse and approve a new khoản, or mark a
 * reimbursement paid back. The everyday extras (Sửa, Nhắc, Gửi lại, Huỷ) are in the ⋯ menu instead.
 */
export function BillWorkFooter({ work, doing }: { work: BillWork; doing: Doing }) {
  if (!(work.approve || work.reject || work.refund)) return null;
  const idle = doing.busy === null;
  const spin = (key: string) => doing.busy === key && <Loader2 size={16} className="animate-spin" aria-hidden />;
  return (
    <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-3 sm:px-6 dark:border-navy-700" data-testid="bill-work-actions">
      {work.reject && (
        <button type="button" onClick={() => void doing.reject()} disabled={!idle} className={ui.button.secondary}>
          {spin('reject') || <ThumbsDown size={16} aria-hidden />} Từ chối khoản
        </button>
      )}
      {work.approve && (
        <button type="button" onClick={() => void doing.approve()} disabled={!idle} className={ui.button.primary}>
          {spin('approve') || <ThumbsUp size={16} aria-hidden />} Duyệt khoản
        </button>
      )}
      {work.refund && (
        <button type="button" onClick={() => void doing.payBack()} disabled={!idle} className={ui.button.success}>
          {spin('refund') || <HandCoins size={16} aria-hidden />} Đã hoàn tiền
        </button>
      )}
    </div>
  );
}

/** The khoản's history, complete and oldest first, with when; every member on the khoản reads the same lines. */
export function BillTimeline({ entries, bare = false }: { entries: BillDetail['timeline']; bare?: boolean }) {
  if (entries.length === 0) return <p className="text-sm text-slate-500 dark:text-slate-400">Chưa có gì trong lịch sử.</p>;
  return (
    <section aria-label="Lịch sử khoản" data-testid="bill-timeline">
      {!bare && <h3 id="bill-timeline-title" className="mb-2 text-sm font-bold text-slate-800 dark:text-slate-100">Lịch sử khoản</h3>}
      <ol className="space-y-3 border-l border-slate-200 pl-3.5 dark:border-navy-700">
        {entries.map((e, i) => (
          <li key={`${e.kind}-${i}`} className="text-sm text-slate-700 dark:text-slate-200">
            <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">{timelineWhen(e)}</p>
            <p className="break-words">{timelineText(e)}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
