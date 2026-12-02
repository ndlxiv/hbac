import { Loader2, QrCode } from 'lucide-react';
import { Avatar } from '../../components/ui/Avatar';
import * as ui from '../../components/ui/styles';
import { formatCurrency } from '../../lib/format';
import { dueText, type PayGroup } from './pay-groups';

/**
 * "Khoản cần trả" as a member pays it (Plan CE A2): one block per person who fronted money, with what is still to
 * transfer to them, one QR and one "Đã chuyển" for all of it; under it each khoản with its due date. Shares already
 * reported stay listed, marked, until the payer confirms them. One layout for a phone (each block a card) and a
 * computer (blocks divided inside the list's card).
 */
export function PayGroups({
  groups, today, flat, idPrefix, ring, busyPayer, avatarOf, onOpenBill, onPay, onReport,
}: {
  groups: PayGroup[];
  today: string;
  /** Inside one card (a computer) rather than a card each (a phone). */
  flat: boolean;
  /** The row ids a deep link (?bill=) scrolls to. */
  idPrefix: string;
  ring: (billId: number) => string;
  busyPayer: string | null;
  avatarOf: (memberId: string) => string | null | undefined;
  onOpenBill: (billId: number) => void;
  onPay: (group: PayGroup) => void;
  onReport: (group: PayGroup) => void;
}) {
  return (
    <ul className={flat ? 'divide-y divide-slate-100 dark:divide-navy-700' : 'space-y-3'}>
      {groups.map((g) => {
        const one = g.open.length === 1 ? g.open[0]! : null;
        const busy = busyPayer === g.payerId;
        return (
          <li key={g.payerId} id={`pay-group-${g.payerId}`} data-testid="pay-group" className={flat ? 'px-5 py-4' : `${ui.card} !px-4 !py-3.5`}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={g.payerName} url={avatarOf(g.payerId)} className="h-9 w-9 shrink-0 text-sm" />
                <div className="min-w-0">
                  <h3 className="font-semibold text-slate-800 dark:text-slate-100">Trả cho {g.payerName}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {g.open.length > 0 ? `${g.open.length} khoản` : 'Đã báo chuyển hết'}
                    {g.daysLate > 0 ? <span className="font-semibold text-rose-700 dark:text-rose-300">, quá hạn {g.daysLate} ngày</span> : null}
                  </p>
                </div>
              </div>
              <p className="shrink-0 text-right">
                <span className="block font-bold tabular-nums text-slate-800 dark:text-slate-100" data-testid="pay-group-amount">{formatCurrency(g.toPay)}</span>
                {g.reported > 0 && <span className="block text-xs text-slate-500 dark:text-slate-400">+ {formatCurrency(g.reported)} chờ xác nhận</span>}
              </p>
            </div>

            <ul className="mt-2 space-y-1 sm:pl-12">
              {g.items.map((d) => (
                <li key={d.billId} id={idPrefix + d.billId} className={`flex items-start justify-between gap-3 rounded-lg py-1 ${ring(d.billId)}`}>
                  <span className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenBill(d.billId)}
                      aria-label={`Xem chi tiết và lịch sử khoản #${d.billId}`}
                      className="break-words text-left text-sm font-medium text-slate-700 hover:text-brand-700 hover:underline dark:text-slate-200 dark:hover:text-brand-300"
                    >
                      {d.description}
                    </button>
                    <span className="block text-xs">
                      {d.pending ? (
                        <span className="font-semibold text-brand-700 dark:text-brand-300">Đã báo chuyển, chờ {g.payerName} xác nhận</span>
                      ) : (
                        <span className={d.daysPastDue > 0 ? 'font-semibold text-rose-700 dark:text-rose-300' : 'text-slate-500 dark:text-slate-400'}>{dueText(d, today)}</span>
                      )}
                    </span>
                  </span>
                  {/* One khoản alone says its amount once, in the head. */}
                  {g.items.length > 1 && (
                    <span className={`shrink-0 text-sm tabular-nums ${d.pending ? 'text-slate-500 dark:text-slate-400' : 'font-semibold text-slate-800 dark:text-slate-100'}`}>{formatCurrency(d.amount)}</span>
                  )}
                </li>
              ))}
            </ul>

            {g.open.length > 0 && (
              <div className="mt-3 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => onPay(g)}
                  aria-label={one ? `Chuyển tiền khoản #${one.billId}` : `Chuyển ${formatCurrency(g.toPay)} cho ${g.payerName}`}
                  className={`${ui.button.secondarySm} whitespace-nowrap`}
                  data-testid="pay-open"
                >
                  <QrCode size={15} aria-hidden /> Chuyển tiền
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onReport(g)}
                  aria-label={one ? `Xác nhận đã chuyển khoản khoản #${one.billId}` : `Báo đã chuyển ${g.open.length} khoản cho ${g.payerName}`}
                  className={`${ui.button.primarySm} whitespace-nowrap`}
                  data-testid="pay-report"
                >
                  {busy && <Loader2 size={15} className="animate-spin" aria-hidden />}
                  Đã chuyển{g.open.length > 1 ? ` ${g.open.length} khoản` : ''}
                </button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
