import { mayDo, type BillDetail } from '@hbac/contract';
import { useState, type KeyboardEvent } from 'react';
import { BillMailPanel } from './BillMailPanel';
import { BillTimeline } from './BillWork';
import { BillReceipts } from './Receipts';

type Tab = 'history' | 'receipts' | 'mail';

/**
 * The right-hand panel of the khoản's dialog (Plan BW), as the BKO document dialog keeps its record beside
 * the work: tabs with an underline, Lịch sử, Minh chứng and Mail (the facts went under the title, Plan CP 3). The history is open first: it is what a
 * member comes back to read. From lg it fills the dialog's height and scrolls on its own.
 * `mail` is the khoản's mail (creator, payer and approvers), `onRetry` puts the failed ones back.
 */
export function BillSidePanel({ bill, mail }: { bill: BillDetail; mail: { retrying: boolean; onRetry: () => void } }) {
  const [tab, setTab] = useState<Tab>('history');
  const attach = mayDo(bill.actions, 'attach');
  const showReceipts = attach || bill.attachments.length > 0;
  const showMail = Boolean(bill.mail && bill.mail.length > 0);
  // The facts went under the title (Plan CP 3): the panel keeps what is read now and then, each on its own tab.
  const items: { key: Tab; label: string }[] = [
    { key: 'history', label: 'Lịch sử' },
    ...(showReceipts ? [{ key: 'receipts' as const, label: `Minh chứng (${bill.attachments.length})` }] : []),
    ...(showMail ? [{ key: 'mail' as const, label: 'Mail' }] : []),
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

  return (
    <aside aria-label="Hồ sơ của khoản" className="-mx-5 flex min-h-0 min-w-0 flex-col border-t border-slate-100 sm:-mx-6 lg:mx-0 lg:border-l lg:border-t-0 dark:border-navy-700">
      <div role="tablist" aria-label="Hồ sơ của khoản" onKeyDown={onKey} className="no-scrollbar flex shrink-0 overflow-x-auto border-b border-slate-100 px-3 dark:border-navy-700">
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

      <div id="bill-tabpanel" role="tabpanel" aria-labelledby={`bill-tab-${tab}`} className="scroll-inset min-h-56 flex-1 overflow-y-auto px-5 py-4 sm:px-6 lg:min-h-0 lg:px-5">
        {tab === 'history' && <BillTimeline entries={bill.timeline} bare />}
        {tab === 'mail' && bill.mail && <BillMailPanel rounds={bill.mail} canRetry={mayDo(bill.actions, 'retryMail')} retrying={mail.retrying} onRetry={mail.onRetry} />}
        {tab === 'receipts' && <BillReceipts billId={bill.billId} attachments={bill.attachments} canAttach={attach} bare />}
      </div>
    </aside>
  );
}
