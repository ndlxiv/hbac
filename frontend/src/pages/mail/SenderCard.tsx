import { MAIL_SENDER_LIMITS, type MailAccountBudget, type MailSender } from '@hbac/contract';
import { useId } from 'react';
import * as ui from '../../components/ui/styles';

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
  const accountLabel = (a: MailAccountBudget) => `${a.account === 1 ? 'Tài khoản chính' : 'Tài khoản dự phòng'}: ${a.address || 'chưa cài'}`;
  const chosen = accounts.find((a) => a.account === value.account);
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
            onChange={(e) => set({ account: e.target.value === '2' ? 2 : e.target.value === '1' ? 1 : null })}
            className={ui.field}
          >
            <option value="">{accounts.length > 1 ? 'Tự động (hết hạn mức thì sang tài khoản kia)' : 'Tài khoản gửi của CLB'}</option>
            {accounts.map((a) => <option key={a.account} value={a.account}>{accountLabel(a)}</option>)}
          </select>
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

/** Each account's day as a bar (Plan CG 4): sent of its budget, and when it has room again once it has none. */
export function AccountBudgets({ accounts }: { accounts: MailAccountBudget[] }) {
  const when = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
  return (
    <div className="grid gap-3 sm:grid-cols-2" data-testid="account-budgets">
      {accounts.map((a) => (
        <div key={a.account} className="min-w-0 rounded-xl border border-slate-200 px-4 py-3 dark:border-navy-700">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-slate-600 dark:text-slate-300" title={a.address}>
              {a.account === 1 ? 'Tài khoản chính' : 'Tài khoản dự phòng'}
            </span>
            <span className="whitespace-nowrap font-bold tabular-nums text-slate-900 dark:text-slate-100">Hôm nay {a.sent24h}/{a.budget}</span>
          </div>
          <div aria-hidden className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-navy-700">
            <div className={`h-full rounded-full ${a.left === 0 ? 'bg-rose-600 dark:bg-rose-400' : 'bg-brand-600 dark:bg-brand-400'}`}
              style={{ width: `${Math.min(100, (a.sent24h / Math.max(1, a.budget)) * 100)}%` }} />
          </div>
          <p className="mt-1.5 truncate text-xs text-slate-500 dark:text-slate-400">
            {a.left === 0 && a.freeAt ? `Hết lượt, có lại từ ${when(a.freeAt)}` : a.paused ? 'Tạm nghỉ một giờ sau khi chạm giới hạn' : a.address}
          </p>
        </div>
      ))}
    </div>
  );
}
