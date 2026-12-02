import { BILL_WORK_PATH } from '@hbac/contract';
import { vnDate, type BillDetail } from '@hbac/contract';
import { useState } from 'react';
import { NameList } from '../../components/ui/NameList';
import { historyDays, type HistoryTone } from './bill-history';
import { MemberLink } from '../../components/MemberLink';
import { AlertTriangle, HandCoins, Loader2, ThumbsDown, ThumbsUp } from 'lucide-react';
import { BankAppActions } from '../../components/BankAppActions';
import { CopyValue } from '../../components/CopyValue';
import * as ui from '../../components/ui/styles';
import { formatCurrency } from '../../lib/format';
import { hasWork, workSentence, type BillWork } from './bill-work';
import type { useBillWork } from './use-bill-work';

type Doing = ReturnType<typeof useBillWork>;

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
            <>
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
            {bill.refund.qrUrl && <BankAppActions transfer={{ bankCode: bill.refund.bankCode, bankNumber: bill.refund.bankNumber, bankOwner: bill.refund.bankOwner ?? '', amount: bill.total, content: bill.refund.transferContent }} qrUrl={bill.refund.qrUrl} backTo={BILL_WORK_PATH} />}
            </>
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
      {work.refund && work.needsProof && (
        // What is missing, said beside the button (Plan AR): the transfer goes in the record first.
        <p className="mr-auto self-center text-sm text-amber-700 dark:text-amber-300" data-testid="refund-needs-proof">Đính kèm ảnh giao dịch ở Minh chứng trước khi bấm Đã hoàn tiền.</p>
      )}
      {work.refund && (
        <button type="button" onClick={() => void doing.payBack()} disabled={!idle} className={ui.button.success}>
          {spin('refund') || <HandCoins size={16} aria-hidden />} Đã hoàn tiền
        </button>
      )}
    </div>
  );
}

const DOT: Record<HistoryTone, string> = {
  good: 'bg-emerald-600 dark:bg-emerald-400',
  warn: 'bg-amber-500 dark:bg-amber-400',
  bad: 'bg-rose-600 dark:bg-rose-400',
  plain: 'bg-slate-400 dark:bg-slate-500',
};
const VERB_TONE: Record<HistoryTone, string> = {
  good: 'text-emerald-700 dark:text-emerald-300',
  warn: 'text-amber-700 dark:text-amber-300',
  bad: 'text-rose-700 dark:text-rose-300',
  plain: 'text-slate-600 dark:text-slate-300',
};

/** A reason under its line, two lines at most until asked for the rest. */
function HistoryNote({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 120;
  return (
    <div className="mt-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs leading-5 text-slate-600 dark:bg-navy-900/60 dark:text-slate-300">
      <p className={open || !long ? 'whitespace-pre-line break-words' : 'line-clamp-2 break-words'}>{text}</p>
      {long && (
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="mt-0.5 font-semibold text-brand-700 hover:underline dark:text-brand-300">
          {open ? 'Thu gọn' : 'Xem thêm'}
        </button>
      )}
    </div>
  );
}

/**
 * The khoản's history (Plan CP 1): newest first under a heading per day, no line down the side; a dot and the verb
 * in the colour of what was done (green: paid or approved, amber: reported, red: refused, taken back, cancelled),
 * the people in bold, a few names then "và N người khác", the time at the right.
 */
export function BillTimeline({ entries, bare = false }: { entries: BillDetail['timeline']; bare?: boolean }) {
  if (entries.length === 0) return <p className="text-sm text-slate-500 dark:text-slate-400">Chưa có gì trong lịch sử.</p>;
  const days = historyDays(entries, vnDate());
  return (
    <section aria-label="Lịch sử khoản" data-testid="bill-timeline" className="space-y-4">
      {!bare && <h3 id="bill-timeline-title" className="text-sm font-bold text-slate-800 dark:text-slate-100">Lịch sử khoản</h3>}
      {days.map((d) => (
        <div key={d.label}>
          <h4 className="mb-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">{d.label}</h4>
          <ol className="space-y-2.5">
            {d.lines.map((l) => (
              <li key={l.key} className="grid grid-cols-[0.5rem_minmax(0,1fr)_auto] items-start gap-x-2.5 text-sm leading-5" data-tone={l.tone}>
                <span aria-hidden className={`mt-1.5 h-2 w-2 rounded-full ${DOT[l.tone]}`} />
                <div className="min-w-0 text-slate-800 dark:text-slate-100">
                  {l.who.length > 0 && <><NameList names={l.who} strong renderName={(n, i) => <MemberLink memberId={l.whoIds[i]}>{n}</MemberLink>} />{' '}</>}
                  <span className={l.tone === 'plain' ? VERB_TONE.plain : `font-medium ${VERB_TONE[l.tone]}`}>{l.verb}</span>
                  {l.whom.length > 0 && <>{' '}<NameList names={l.whom} strong renderName={(n, i) => <MemberLink memberId={l.whomIds[i]}>{n}</MemberLink>} /></>}
                  {l.note && <HistoryNote text={l.note} />}
                </div>
                {l.time && <time className="text-xs tabular-nums text-slate-500 dark:text-slate-400">{l.time}</time>}
              </li>
            ))}
          </ol>
        </div>
      ))}
    </section>
  );
}
