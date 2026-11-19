import { formatMoney } from '@hbac/contract';
import { FileText, Mail } from 'lucide-react';
import { Avatar } from '../../components/ui/Avatar';
import { LocalImage } from './Receipts';

export interface ReviewPerson {
  memberId: string;
  fullName: string;
  avatarUrl: string | null;
  share: number;
}

export interface BillReviewProps {
  kind: 'split' | 'reimburse';
  amount: number;
  description: string;
  date: string;
  payer: { fullName: string; avatarUrl: string | null } | null;
  tagLabel: string | null;
  files: File[];
  custom: boolean;
  people: ReviewPerson[];
  sendEmail: boolean;
  needsApproval: boolean;
}

const dayText = (iso: string) => {
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}/${m}/${y}` : iso;
};

/**
 * What the bill will hold, read back: the last step of the form, on every screen (Plan BD;
 * before, a dialog on a computer). Nothing is sent until its button.
 */
export function BillReviewBody(p: BillReviewProps) {
  const allocated = p.people.reduce((s, x) => s + x.share, 0);
  const row = 'grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 py-1.5 text-sm';
  const term = 'text-slate-500 dark:text-slate-400';
  const value = 'min-w-0 font-semibold text-slate-800 dark:text-slate-100';
  return (
    <>
    <div className="rounded-2xl bg-brand-50 px-4 py-3 dark:bg-brand-500/10">
      <p className="text-2xl font-extrabold tabular-nums text-brand-700 dark:text-brand-300">{formatMoney(p.amount)}</p>
      <p className="break-words text-sm font-semibold text-slate-800 dark:text-slate-100">{p.description}</p>
    </div>

    <dl className="divide-y divide-slate-100 dark:divide-navy-700">
      <div className={row}>
        <dt className={term}>Loại</dt>
        <dd className={value}>{p.kind === 'reimburse' ? 'Quỹ CLB hoàn ứng' : 'Chia cho thành viên'}</dd>
      </div>
      <div className={row}>
        <dt className={term}>Ngày</dt>
        <dd className={value}>{dayText(p.date)}</dd>
      </div>
      <div className={row}>
        <dt className={term}>Người ứng</dt>
        <dd className={`${value} flex items-center gap-2`}>
          {p.payer && <Avatar name={p.payer.fullName} url={p.payer.avatarUrl} className="h-6 w-6 text-xs" />}
          <span className="truncate">{p.payer?.fullName}</span>
        </dd>
      </div>
      {p.tagLabel && (
        <div className={row}>
          <dt className={term}>Gắn với</dt>
          <dd className={value}>{p.tagLabel}</dd>
        </div>
      )}
      <div className={row}>
        <dt className={term}>Minh chứng</dt>
        <dd className={value}>
          {p.files.length === 0 ? (
            <span className="font-normal text-slate-500 dark:text-slate-400">Không có</span>
          ) : (
            <span className="flex flex-wrap gap-1.5">
              {p.files.map((f, i) => (
                <span key={`${f.name}-${i}`} title={f.name} className="grid h-11 w-11 place-items-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-navy-600 dark:bg-navy-900">
                  {f.type === 'application/pdf' ? <FileText size={18} className="text-rose-600 dark:text-rose-400" /> : <LocalImage file={f} />}
                </span>
              ))}
            </span>
          )}
        </dd>
      </div>
      {p.kind === 'split' && (
        <div className={row}>
          <dt className={term}>Cách chia</dt>
          <dd className={value}>{p.custom ? 'Tuỳ chỉnh' : 'Chia đều'}</dd>
        </div>
      )}
    </dl>

    {p.kind === 'split' ? (
      <div className="overflow-hidden rounded-2xl border border-slate-100 dark:border-navy-700">
        <div className="flex justify-between bg-slate-50 px-4 py-2 text-xs font-bold text-slate-500 dark:bg-navy-900/60 dark:text-slate-400">
          <span>Người trả ({p.people.length})</span>
          <span>Số tiền</span>
        </div>
        <ul className="max-h-60 divide-y divide-slate-100 overflow-y-auto dark:divide-navy-700" data-testid="bill-review-people">
          {p.people.map((x) => (
            <li key={x.memberId} className="flex items-center gap-2.5 px-4 py-2 text-sm">
              <Avatar name={x.fullName} url={x.avatarUrl} className="h-6 w-6 text-xs" />
              <span className="min-w-0 flex-1 truncate text-slate-700 dark:text-slate-200">{x.fullName}</span>
              <span className="shrink-0 font-bold tabular-nums text-slate-800 dark:text-slate-100">{formatMoney(x.share)}</span>
            </li>
          ))}
        </ul>
        <div className="flex justify-between border-t border-slate-200 px-4 py-2.5 text-sm font-extrabold text-brand-700 dark:border-navy-600 dark:text-brand-300">
          <span>Tổng</span>
          <span className="tabular-nums">{formatMoney(allocated)}</span>
        </div>
      </div>
    ) : (
      <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
        Quỹ CLB hoàn {formatMoney(p.amount)} cho {p.payer?.fullName} sau khi được duyệt.
      </p>
    )}

    <div className="space-y-1 text-xs text-slate-500 dark:text-slate-400">
      {p.kind === 'split' && (
        <p className="flex items-center gap-2">
          <Mail size={14} className="shrink-0" />
          {p.sendEmail ? `Gửi email thông báo cho ${p.people.length} người` : 'Không gửi email thông báo'}
        </p>
      )}
      {p.needsApproval && <p className="font-semibold text-amber-700 dark:text-amber-400">Khoản sẽ chờ duyệt trước khi có hiệu lực.</p>}
    </div>
    </>
  );
}
