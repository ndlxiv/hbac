import type { PaymentHistoryItem } from '@hbac/contract';
import { dayVN, formatCurrency } from '../../lib/format';

export function PaymentHistoryList({ items, highlight, onOpen }: {
  items: PaymentHistoryItem[];
  highlight: number | null;
  onOpen: (id: number) => void;
}) {
  const months = new Map<string, PaymentHistoryItem[]>();
  for (const item of items) {
    const month = item.paidDate?.slice(0, 7) ?? '';
    const bucket = months.get(month);
    if (bucket) bucket.push(item);
    else months.set(month, [item]);
  }
  return <div data-testid="payment-history">
    {[...months].map(([month, entries]) => (
      <section key={month}>
        <h3 className="bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700 dark:bg-navy-700 dark:text-slate-200">
          {month ? `Tháng ${month.slice(5)}/${month.slice(0, 4)}` : 'Chưa ghi ngày trả'}
        </h3>
        <ul className="divide-y divide-slate-100 dark:divide-navy-700">
          {entries.map((item) => (
            <li key={item.billId} id={`portal-bill-${item.billId}`} className={highlight === item.billId ? 'ring-2 ring-inset ring-brand-500' : ''}>
              <button type="button" onClick={() => onOpen(item.billId)}
                className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-600 dark:hover:bg-navy-700/40">
                <span className="min-w-0 flex-1 basis-36">
                  <span className="block break-words font-semibold text-slate-800 dark:text-slate-100">#{item.billId} {item.description}</span>
                  <span className="block text-sm text-slate-600 dark:text-slate-400">Người ứng {item.payerName}, {dayVN(item.date)}</span>
                </span>
                <span className="text-right">
                  <span className="block font-semibold tabular-nums">{formatCurrency(item.amount)}</span>
                  <span className="block text-xs text-emerald-700 dark:text-emerald-300">Đã trả{item.paidDate ? ` ${dayVN(item.paidDate)}` : ''}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    ))}
  </div>;
}
