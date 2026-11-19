import { formatMoney } from '@hbac/contract';
import type { BillDetail } from '@hbac/contract';
import { AlertTriangle } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import { dayVN } from '../../lib/format';
import { BillMailPanel } from './BillMailPanel';
import { BillTimeline } from './BillWork';
import { BillReceipts } from './Receipts';

type Tab = 'info' | 'history' | 'receipts';

const money = formatMoney;

/**
 * The right-hand panel of the khoản's dialog (Plan BW), as the BKO document dialog keeps its record beside
 * the work: tabs with an underline, Thông tin, Lịch sử, Minh chứng. The history is open first: it is what a
 * member comes back to read. From lg it fills the dialog's height and scrolls on its own.
 * `mail` is the khoản's mail (creator, payer and approvers), `onRetry` puts the failed ones back.
 */
export function BillSidePanel({ bill, mail }: { bill: BillDetail; mail: { retrying: boolean; onRetry: () => void } }) {
  const [tab, setTab] = useState<Tab>('history');
  const showReceipts = bill.canAttach || bill.attachments.length > 0;
  const items: { key: Tab; label: string }[] = [
    { key: 'info', label: 'Thông tin' },
    { key: 'history', label: 'Lịch sử' },
    ...(showReceipts ? [{ key: 'receipts' as const, label: `Minh chứng (${bill.attachments.length})` }] : []),
  ];

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = items.findIndex((t) => t.key === tab);
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: items.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = items[(to + items.length) % items.length]!;
    setTab(next.key);
    requestAnimationFrame(() => document.getElementById(`bill-tab-${next.key}`)?.focus());
  };

  const row = (k: string, v: string) => (
    <div key={k} className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
      <dt className="shrink-0 text-slate-500 dark:text-slate-400">{k}</dt>
      <dd className="min-w-0 text-right font-semibold text-slate-800 dark:text-slate-100">{v}</dd>
    </div>
  );

  return (
    <aside aria-label="Hồ sơ của khoản" className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 dark:border-navy-700">
      <div role="tablist" aria-label="Hồ sơ của khoản" onKeyDown={onKey} className="no-scrollbar flex shrink-0 overflow-x-auto border-b border-slate-200 px-2 dark:border-navy-700">
        {items.map((t) => {
          const on = tab === t.key;
          return (
            <button
              key={t.key}
              id={`bill-tab-${t.key}`}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls="bill-tabpanel"
              tabIndex={on ? 0 : -1}
              onClick={() => setTab(t.key)}
              className={`-mb-px min-h-11 shrink-0 whitespace-nowrap border-b-2 px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
                on ? 'border-brand-700 text-brand-700 dark:border-brand-300 dark:text-brand-300' : 'border-transparent text-slate-600 hover:text-slate-800 dark:text-slate-300 dark:hover:text-slate-100'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div id="bill-tabpanel" role="tabpanel" aria-labelledby={`bill-tab-${tab}`} className="min-h-56 flex-1 overflow-y-auto p-4 lg:min-h-0">
        {tab === 'info' && (
          <div className="space-y-4">
            <dl className="divide-y divide-slate-100 dark:divide-navy-700" data-testid="bill-info">
              {row('Tổng tiền', money(bill.total))}
              {row('Ngày chi', dayVN(bill.date))}
              {row('Hình thức', bill.kind === 'reimburse' ? 'Quỹ CLB hoàn ứng' : 'Chia cho thành viên')}
              {bill.approvedByName && row('Người duyệt', bill.approvedByName)}
              {bill.tag && row(bill.tag.kind === 'event' ? 'Sự kiện' : 'Dự án', bill.tag.name)}
            </dl>
            {bill.mail && bill.mail.length > 0 && (
              <BillMailPanel rounds={bill.mail} canRetry={bill.canRetryMail} retrying={mail.retrying} onRetry={mail.onRetry} />
            )}
            {bill.lockedReason && (
              <p className="flex items-start gap-2 text-xs text-amber-700 dark:text-amber-300">
                <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden /> {bill.lockedReason}
              </p>
            )}
          </div>
        )}
        {tab === 'history' && <BillTimeline entries={bill.timeline} bare />}
        {tab === 'receipts' && <BillReceipts billId={bill.billId} attachments={bill.attachments} canAttach={bill.canAttach} bare />}
      </div>
    </aside>
  );
}
