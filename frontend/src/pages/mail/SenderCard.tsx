import { isMailAccountNo, MAIL_SENDER_LIMITS, mailAccountName, type MailAccountBudget, type MailSender } from '@hbac/contract';
import { useId } from 'react';
import * as ui from '../../components/ui/styles';
import { senderOptions, senderProblem } from './sender-options';

/**
 * Who a mail is from and how it ends (Plan CG 5): the account (or the first with room), the name shown,
 * a Reply-To, a signature and the line saying why the reader gets it, on unless turned off.
 */
export function SenderCard({ value, onChange, accounts, club, disabled = false }: {
  value: MailSender;
  onChange: (s: MailSender) => void;
  accounts: MailAccountBudget[];
  club: string;
  disabled?: boolean;
}) {
  const id = useId();
  const set = (patch: Partial<MailSender>) => onChange({ ...value, ...patch });
  const chosen = accounts.find((a) => a.account === value.account);
  const problem = senderProblem(accounts, value.account);
  return (
    <section aria-labelledby={`${id}-title`} className={`${ui.card} space-y-4`} data-testid="sender-card">
      <h3 id={`${id}-title`} className={ui.sectionTitle}>Người gửi và chân mail</h3>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-account`} className={ui.label}>Gửi từ</label>
          <select
            id={`${id}-account`}
            value={value.account ?? ''}
            disabled={disabled}
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? `${id}-account-problem` : undefined}
            // Any account set up, up to six (Plan CL 1); '' is Tự động.
            onChange={(e) => set({ account: isMailAccountNo(Number(e.target.value)) && e.target.value !== '' ? Number(e.target.value) : null })}
            className={`${ui.field} ${problem ? 'border-rose-600 dark:border-rose-400' : ''}`}
            data-testid="sender-account"
          >
            {senderOptions(accounts, value.account).map((o) => (
              <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>
            ))}
          </select>
          {problem && (
            <p id={`${id}-account-problem`} role="alert" className="mt-1.5 text-[13px] text-rose-700 dark:text-rose-300" data-testid="sender-account-problem">
              {problem}
            </p>
          )}
        </div>
        <div>
          <label htmlFor={`${id}-name`} className={ui.label}>Tên hiển thị</label>
          <input id={`${id}-name`} value={value.fromName} maxLength={MAIL_SENDER_LIMITS.fromName} disabled={disabled}
            onChange={(e) => set({ fromName: e.target.value })} placeholder={chosen?.sender.split(' <')[0] || club} className={ui.field} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor={`${id}-reply`} className={ui.label}>Trả lời tới (không bắt buộc)</label>
          <input id={`${id}-reply`} type="email" value={value.replyTo} maxLength={MAIL_SENDER_LIMITS.replyTo} disabled={disabled}
            onChange={(e) => set({ replyTo: e.target.value })} placeholder="VD: doingoai@hbac.io.vn" className={ui.field} />
        </div>
      </div>

      <div>
        <label htmlFor={`${id}-signature`} className={ui.label}>Chữ ký</label>
        <textarea id={`${id}-signature`} rows={3} value={value.signature} maxLength={MAIL_SENDER_LIMITS.signature} disabled={disabled}
          onChange={(e) => set({ signature: e.target.value })} placeholder={'VD: Ban Đối ngoại HBAC\n0901 234 567'} className={ui.field} />
      </div>

      <div className="space-y-2">
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
          <input type="checkbox" checked={value.reasonEnabled} disabled={disabled} onChange={(e) => set({ reasonEnabled: e.target.checked })} />
          Dòng cuối cho biết vì sao người nhận nhận mail
        </label>
        {value.reasonEnabled && (
          <div>
            <label htmlFor={`${id}-reason`} className="sr-only">Nội dung dòng cuối</label>
            <input id={`${id}-reason`} value={value.reasonLine} maxLength={MAIL_SENDER_LIMITS.reasonLine} disabled={disabled}
              onChange={(e) => set({ reasonLine: e.target.value })} placeholder={`Bạn nhận mail này từ ${club}.`} className={ui.field} />
          </div>
        )}
      </div>
    </section>
  );
}

/** When an account has room again, as a reader says it. */
const freeWhen = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });

/**
 * What is left to send (Plan CH): the total over the accounts first, large, then each account's mails sent from the
 * web in 24 hours out of its limit (Gmail's 500 unless set), what is left, and when an account out of room has some again.
 */
export function AccountBudgets({ accounts }: { accounts: MailAccountBudget[] }) {
  const left = accounts.reduce((n, a) => n + a.left, 0);
  const total = accounts.reduce((n, a) => n + (a.enabled === false ? 0 : a.budget), 0);
  const soonest = accounts.filter((a) => a.left === 0 && a.freeAt).map((a) => a.freeAt!).sort()[0];
  // One card, no empty room: the total at the left (on top on a phone), each account one line beside it.
  return (
    <section aria-label="Hạn mức gửi mail" className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-navy-700 dark:bg-navy-800 md:flex md:items-center md:gap-6 md:px-5">
      <div className="shrink-0" data-testid="mail-quota-total">
        <p className="text-xl font-bold tabular-nums leading-tight text-slate-900 dark:text-white">Còn {left}/{total} lượt</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {left === 0 && soonest ? `Có lại lượt từ ${freeWhen(soonest)}` : `trong 24 giờ tới${accounts.length > 1 ? `, ${accounts.length} tài khoản` : ''}`}
        </p>
      </div>
      <ul className="mt-3 min-w-0 flex-1 space-y-2.5 border-t border-slate-100 pt-3 dark:border-navy-700 md:mt-0 md:border-l md:border-t-0 md:pl-6 md:pt-0" data-testid="account-budgets">
        {accounts.map((a) => (
          <li key={a.account} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="order-1 min-w-0 flex-1 truncate text-slate-600 dark:text-slate-300 md:w-36 md:flex-none" title={a.address}>
              {mailAccountName(accounts.indexOf(a), accounts.length)}
            </span>
            <span className="order-2 whitespace-nowrap tabular-nums md:order-3">
              <span className="text-xs text-slate-500 dark:text-slate-400">Đã gửi {a.sent24h}/{a.budget}, </span>
              {a.enabled === false ? <strong>Đang tắt</strong> : <strong className={a.left === 0 ? 'text-rose-700 dark:text-rose-300' : 'text-slate-900 dark:text-slate-100'}>còn {a.left}</strong>}
            </span>
            <span aria-hidden className="order-3 h-2 basis-full overflow-hidden rounded-full bg-slate-100 dark:bg-navy-700 md:order-2 md:min-w-24 md:flex-1 md:basis-auto">
              <span className={`block h-full rounded-full ${a.left === 0 ? 'bg-rose-600 dark:bg-rose-400' : 'bg-brand-600 dark:bg-brand-400'}`}
                style={{ width: `${Math.min(100, (a.sent24h / Math.max(1, a.budget)) * 100)}%` }} />
            </span>
            {(a.paused || (a.left === 0 && a.freeAt)) && (
              <span className="order-4 basis-full text-xs text-rose-700 dark:text-rose-300">
                {a.left === 0 && a.freeAt ? `Có lại lượt từ ${freeWhen(a.freeAt)}` : 'Tạm nghỉ một giờ sau khi Gmail báo chạm mức'}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
