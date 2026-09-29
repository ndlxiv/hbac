import { FileText, Loader2, Mail } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Avatar } from '../../components/ui/Avatar';
import * as ui from '../../components/ui/styles';
import { formatVnd } from './bill-form';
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
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

const dayText = (iso: string) => {
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}/${m}/${y}` : iso;
};

/** Everything the bill will hold, read back before it is created. Nothing is sent until Xác nhận. */
export function BillReview(p: BillReviewProps) {
  const confirmRef = useRef<HTMLButtonElement>(null);
  const { busy, onCancel } = p;

  useEffect(() => {
    confirmRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onCancel]);

  const allocated = p.people.reduce((s, x) => s + x.share, 0);
  const row = 'grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 py-1.5 text-sm';
  const term = 'text-slate-500 dark:text-slate-400';
  const value = 'min-w-0 font-semibold text-slate-800 dark:text-slate-100';

  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm" onClick={busy ? undefined : onCancel} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bill-review-title"
        className="modal-in relative flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-2xl dark:bg-navy-800 sm:rounded-3xl"
        data-testid="bill-review"
      >
        <div className="space-y-0.5 px-5 pb-2 pt-5 sm:px-6">
          <p id="bill-review-title" className="text-lg font-bold text-slate-800 dark:text-slate-100">Xem lại bill</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Bill chỉ được tạo sau khi bạn xác nhận.</p>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-3 sm:px-6">
          <div className="rounded-2xl bg-brand-50 px-4 py-3 dark:bg-brand-500/10">
            <p className="text-2xl font-extrabold tabular-nums text-brand-700 dark:text-brand-300">{formatVnd(p.amount)} đ</p>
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
                {p.payer && <Avatar name={p.payer.fullName} url={p.payer.avatarUrl} className="h-6 w-6 text-[11px]" />}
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
                  <span className="font-normal text-slate-400">Không có</span>
                ) : (
                  <span className="flex flex-wrap gap-1.5">
                    {p.files.map((f, i) => (
                      <span key={`${f.name}-${i}`} title={f.name} className="grid h-11 w-11 place-items-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-navy-600 dark:bg-navy-900">
                        {f.type === 'application/pdf' ? <FileText size={18} className="text-rose-500" /> : <LocalImage file={f} />}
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
                <span>Người trả · {p.people.length}</span>
                <span>Số tiền</span>
              </div>
              <ul className="max-h-60 divide-y divide-slate-100 overflow-y-auto dark:divide-navy-700" data-testid="bill-review-people">
                {p.people.map((x) => (
                  <li key={x.memberId} className="flex items-center gap-2.5 px-4 py-2 text-sm">
                    <Avatar name={x.fullName} url={x.avatarUrl} className="h-6 w-6 text-[11px]" />
                    <span className="min-w-0 flex-1 truncate text-slate-700 dark:text-slate-200">{x.fullName}</span>
                    <span className="shrink-0 font-bold tabular-nums text-slate-800 dark:text-slate-100">{formatVnd(x.share)} đ</span>
                  </li>
                ))}
              </ul>
              <div className="flex justify-between border-t border-slate-200 px-4 py-2.5 text-sm font-extrabold text-brand-700 dark:border-navy-600 dark:text-brand-300">
                <span>Tổng</span>
                <span className="tabular-nums">{formatVnd(allocated)} đ</span>
              </div>
            </div>
          ) : (
            <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
              Quỹ CLB hoàn {formatVnd(p.amount)} đ cho {p.payer?.fullName} sau khi được duyệt.
            </p>
          )}

          <div className="space-y-1 text-xs text-slate-500 dark:text-slate-400">
            {p.kind === 'split' && (
              <p className="flex items-center gap-2">
                <Mail size={14} className="shrink-0" />
                {p.sendEmail ? `Gửi email thông báo cho ${p.people.length} người` : 'Không gửi email thông báo'}
              </p>
            )}
            {p.needsApproval && <p className="font-semibold text-amber-600 dark:text-amber-400">Bill sẽ chờ duyệt trước khi có hiệu lực.</p>}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 border-t border-slate-100 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 dark:border-navy-700 sm:px-6">
          <button type="button" onClick={onCancel} disabled={busy} className={ui.button.secondary}>
            Quay lại sửa
          </button>
          <button ref={confirmRef} type="button" onClick={p.onConfirm} disabled={busy} className={ui.button.primary} data-testid="bill-review-confirm">
            {busy && <Loader2 size={16} className="animate-spin" />}
            {p.needsApproval ? 'Xác nhận gửi duyệt' : 'Xác nhận tạo bill'}
          </button>
        </div>
      </div>
    </div>
  );
}
