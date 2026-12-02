import { ChevronRight, HandCoins } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Avatar } from '../../components/ui/Avatar';
import * as ui from '../../components/ui/styles';
import { formatCurrency } from '../../lib/format';
import { BILL_PAYMENTS_PATH } from '@hbac/contract';
import { useAvatarOf, useMyDebts } from '../../services/queries';
import { debtSummary, payGroups } from '../portal/pay-groups';

/**
 * "Tôi cần trả" at the head of Thu/Chi (Plan CE A3). A member who pressed Thu/Chi to see what they owe used to
 * meet the form to create a khoản ("Cần tài khoản ngân hàng"), since the list held only the khoản they created.
 * Now what they owe stands first, by person, with the way to pay it (the payment view, where one transfer covers a person).
 * Nothing owed and nothing waiting: nothing shown.
 */
export function OwedCard({ onPaymentsPage = false, history = false, compact = false }: { onPaymentsPage?: boolean; history?: boolean; compact?: boolean }) {
  const debts = useMyDebts();
  const avatarOf = useAvatarOf();
  const items = debts.data?.debts ?? [];
  if (items.length === 0) return null;
  const summary = debtSummary(items);
  const groups = payGroups(items);
  const paymentPath = BILL_PAYMENTS_PATH;
  const toGroup = (id?: string) => `#${id ? `pay-group-${id}` : 'pay-groups'}`;
  const groupLink = (id?: string) => onPaymentsPage ? toGroup(id) : history ? paymentPath + toGroup(id) : paymentPath;
  return (
    <section aria-labelledby="bills-owed-title" className={`${ui.card} !p-0 overflow-hidden`} data-testid="bills-owed">
      <div className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5 ${compact ? '' : 'border-b border-slate-100 dark:border-navy-700'}`}>
        <div className="flex min-w-0 items-center gap-3">
          <HandCoins size={20} aria-hidden className="shrink-0 text-brand-700 dark:text-brand-300" />
          <div className="min-w-0">
            <h2 id="bills-owed-title" className="text-sm font-bold text-slate-800 dark:text-slate-100">Tôi cần trả</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              <span data-testid={onPaymentsPage || history ? 'portal-to-pay' : undefined}>{formatCurrency(summary.toPay)}</span>
              {summary.toPay > 0 && ` cho ${summary.people} người`}
              {summary.reported > 0 && <>
                {', '}<span data-testid={onPaymentsPage || history ? 'portal-reported' : undefined}>đã báo chuyển {formatCurrency(summary.reported)}, chờ xác nhận</span>
              </>}
            </p>
          </div>
        </div>
        {(summary.toPay > 0 || compact) && (
          onPaymentsPage
            ? <a href={groupLink()} className={ui.button.primarySm}>Chuyển tiền</a>
            : <Link to={groupLink()} className={ui.button.primarySm} data-testid="bills-owed-pay">Chuyển tiền</Link>
        )}
      </div>
      {!compact && <ul className="divide-y divide-slate-100 dark:divide-navy-700">
        {groups.map((g) => {
          const className = 'flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50 sm:px-5 dark:hover:bg-navy-700/40';
          const content = (<>
              <span className="flex min-w-0 items-center gap-3">
                <Avatar name={g.payerName} url={avatarOf(g.payerId)} className="h-8 w-8 shrink-0 text-xs" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-slate-800 dark:text-slate-100">Trả cho {g.payerName}</span>
                  <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                    {g.open.length > 0 ? `${g.open.length} khoản` : 'Chờ xác nhận'}
                    {g.daysLate > 0 ? `, quá hạn ${g.daysLate} ngày` : ''}
                  </span>
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-1 text-sm font-bold tabular-nums text-slate-800 dark:text-slate-100">
                {formatCurrency(g.toPay > 0 ? g.toPay : g.reported)}
                <ChevronRight size={16} aria-hidden className="text-slate-500 dark:text-slate-400" />
              </span>
          </>);
          return (
            <li key={g.payerId}>
              {onPaymentsPage
                ? <a className={className} href={groupLink(g.payerId)}>{content}</a>
                : <Link className={className} to={groupLink(g.payerId)}>{content}</Link>}
            </li>
          );
        })}
      </ul>}
    </section>
  );
}
