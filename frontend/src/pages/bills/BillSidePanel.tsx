import { Tabs } from '../../components/ui/Tabs';
import { mayDo, type BillDetail } from '@hbac/contract';
import { useState } from 'react';
import { BillMailPanel } from './BillMailPanel';
import { BillTimeline } from './BillWork';
import { BillReceipts } from './Receipts';

type Tab = 'history' | 'receipts' | 'mail';

/**
 * The right-hand panel of the khoản's dialog (Plan BW), as the BKO document dialog keeps its record beside
 * the work: grouped tabs, Lịch sử, Minh chứng and Mail (the facts went under the title, Plan CP 3). The history is open first: it is what a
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

  const active = items.some((item) => item.key === tab) ? tab : 'history';

  return (
    <aside aria-label="Hồ sơ của khoản" className="-mx-5 flex min-h-0 min-w-0 flex-col border-t border-slate-100 sm:-mx-6 lg:mx-0 lg:border-l lg:border-t-0 dark:border-navy-700">
      <div className="shrink-0 px-3 pt-2">
        <Tabs label="Hồ sơ của khoản" items={items} value={active} onChange={setTab} idPrefix="bill-tab-" stretch />
      </div>

      <div id="bill-tabpanel" role="tabpanel" aria-labelledby={`bill-tab-${active}`} className="scroll-inset min-h-56 flex-1 overflow-y-auto px-5 py-4 sm:px-6 lg:min-h-0 lg:px-5">
        {active === 'history' && <BillTimeline entries={bill.timeline} bare />}
        {active === 'mail' && bill.mail && <BillMailPanel rounds={bill.mail} canRetry={mayDo(bill.actions, 'retryMail')} retrying={mail.retrying} onRetry={mail.onRetry} />}
        {active === 'receipts' && <BillReceipts billId={bill.billId} attachments={bill.attachments} canAttach={attach} bare />}
      </div>
    </aside>
  );
}
