import { isMailAccountNo, MAIL_SENDER_LIMITS, mailAccountName, type MailAccountBudget, type MailSender } from '@hbac/contract';
import { useId } from 'react';
import * as ui from '../../components/ui/styles';
import { senderOptions, senderProblem } from './sender-options';
import { Select } from '../../components/ui/Select';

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
          <Select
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
          </Select>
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
  const on = accounts.filter((a) => a.enabled !== false);
  const left = on.reduce((n, a) => n + a.left, 0);
  const total = on.reduce((n, a) => n + a.budget, 0);
  const soonest = accounts.filter((a) => a.left === 0 && a.freeAt).map((a) => a.freeAt!).sort()[0];
  const several = accounts.length > 1;
  // What is left, said once (28/11/2026: the card said each figure twice, and a table of past days sat above it).
  // One account is one line and its bar; several add a line each, the name, its bar and what it has left.
  return (
    <section aria-label="Hạn mức gửi mail" className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-navy-700 dark:bg-navy-800 md:px-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1" data-testid="mail-quota-total">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          <strong className={`text-lg tabular-nums ${left === 0 ? 'text-rose-700 dark:text-rose-300' : 'text-slate-900 dark:text-white'}`}>Còn {left}/{total} lượt</strong>{' '}
          gửi trong 24 giờ
        </p>
        {left === 0 && soonest && <p className="text-xs text-rose-700 dark:text-rose-300">Có lại lượt từ {freeWhen(soonest)}</p>}
      </div>
      {!several && accounts[0] && <Bar a={accounts[0]} />}
      {several && (
        <ul className="mt-2 space-y-1.5" data-testid="account-budgets">
          {accounts.map((a, i) => (
            <li key={a.account} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] items-center gap-3 text-sm">
              <span className="truncate text-slate-600 dark:text-slate-300" title={a.address}>{mailAccountName(i, accounts.length)}</span>
              <Bar a={a} />
              <span className={`tabular-nums ${a.enabled === false ? 'text-slate-500 dark:text-slate-400' : a.left === 0 ? 'font-semibold text-rose-700 dark:text-rose-300' : 'font-semibold text-slate-900 dark:text-slate-100'}`}>
                {a.enabled === false ? 'Đang tắt' : a.paused && a.left > 0 ? 'Tạm nghỉ' : `${a.left}/${a.budget}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** What an account has left, as a bar that empties. */
function Bar({ a }: { a: MailAccountBudget }) {
  const share = a.enabled === false ? 0 : Math.max(0, Math.min(100, (a.left / Math.max(1, a.budget)) * 100));
  return (
    <span aria-hidden className="mt-2 block h-1.5 overflow-hidden rounded-full bg-slate-100 first:mt-0 dark:bg-navy-700 [li_&]:mt-0">
      <span className={`block h-full rounded-full ${a.left === 0 ? 'bg-rose-600 dark:bg-rose-400' : 'bg-brand-600 dark:bg-brand-400'}`} style={{ width: `${share}%` }} />
    </span>
  );
}
