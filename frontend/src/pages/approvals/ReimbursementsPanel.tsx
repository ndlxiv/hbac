import { friendlyError, type Reimbursement } from '@hbac/contract';
import { Copy, HandCoins, Loader2, Paperclip, Tag } from 'lucide-react';
import { useState } from 'react';
import * as ui from '../../components/ui/styles';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useMarkReimbursed, useReimbursements } from '../../services/queries';
import { useModal } from '../../hooks/use-modal';

const money = (n: number) => `${n.toLocaleString('vi-VN')} đ`;

/**
 * "Quỹ CLB cần hoàn" (Plan R): approved reimbursements, each with the QR to
 * transfer into the requester's account and the button to record it as paid.
 * Holders of bills.approve only; nobody pays back their own.
 */
export function ReimbursementsPanel({ onOpen }: { onOpen: (billId: number) => void }) {
  const { data, isPending } = useReimbursements();
  const { member } = useAuth();
  const mark = useMarkReimbursed();
  const confirm = useConfirm();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const [busy, setBusy] = useState<number | null>(null);
  const [qr, setQr] = useState<Reimbursement | null>(null);
  const qrRef = useModal<HTMLDivElement>(() => setQr(null), qr !== null);
  const isAdmin = member?.roles.some((r) => r.isSystem) ?? false;
  const list = data ?? [];

  const paid = async (r: Reimbursement) => {
    if (!(await confirm(`Xác nhận đã chuyển khoản hoàn ${money(r.amount)} cho ${r.requesterName}?`, { title: 'Đã hoàn tiền', confirmText: 'Đã hoàn' }))) return;
    setBusy(r.billId);
    try {
      await mark.mutateAsync(r.billId);
      toast.success(`Đã ghi nhận hoàn tiền cho ${r.requesterName}`);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  const copy = (text: string) => {
    void navigator.clipboard?.writeText(text).then(() => toast.success('Đã sao chép'), () => undefined);
  };

  return (
    <div className="space-y-3" data-testid="reimbursements">
      <p className="text-xs text-slate-500 dark:text-slate-400">Khoản thành viên đã ứng cho CLB, đã duyệt: chuyển khoản hoàn bằng mã QR rồi bấm Đã hoàn tiền.</p>
      {isPending && <Loader2 size={18} className="animate-spin text-brand-700 dark:text-brand-300" />}
      {!isPending && list.length === 0 && (
        <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500 dark:text-slate-400 dark:border-navy-700">Không có khoản nào cần hoàn</p>
      )}
      {list.map((r) => {
        const own = r.requesterId === member?.memberId && !isAdmin;
        return (
          <div key={r.billId} className={`${ui.card} !p-4`}>
            <div className="flex gap-4">
              {r.qrUrl ? (
                <button type="button" onClick={() => setQr(r)} aria-label="Phóng to mã QR" className="shrink-0 overflow-hidden rounded-xl border border-slate-100 bg-white p-1 dark:border-navy-700">
                  <img src={r.qrUrl} alt={`QR chuyển khoản cho ${r.requesterName}`} loading="lazy" className="h-24 w-24 object-contain" />
                </button>
              ) : (
                <div className="grid h-24 w-24 shrink-0 place-items-center rounded-xl bg-slate-50 px-2 text-center text-[11px] text-slate-500 dark:text-slate-400 dark:bg-navy-900">
                  Chưa có tài khoản ngân hàng
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <button type="button" onClick={() => onOpen(r.billId)} className="min-w-0 text-left">
                    <p className="truncate text-sm font-bold text-slate-800 hover:underline dark:text-slate-100">
                      {r.requesterName}
                    </p>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">#{r.billId} · {r.description}</p>
                  </button>
                  <span className="shrink-0 text-base font-bold tabular-nums text-amber-700 dark:text-amber-400">{money(r.amount)}</span>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  {r.bankNumber && (
                    <button type="button" onClick={() => copy(r.bankNumber)} className="-my-1 inline-flex min-h-8 items-center gap-1 rounded-md font-mono hover:text-brand-700 dark:hover:text-brand-300" title="Sao chép số tài khoản" aria-label={`Sao chép số tài khoản ${r.bankNumber}`}>
                      {r.bankCode} {r.bankNumber} <Copy size={11} />
                    </button>
                  )}
                  <button type="button" onClick={() => copy(r.transferContent)} className="-my-1 inline-flex min-h-8 items-center gap-1 rounded-md hover:text-brand-700 dark:hover:text-brand-300" title="Sao chép nội dung chuyển khoản">
                    {r.transferContent} <Copy size={11} />
                  </button>
                  {r.tag && (
                    <span className="inline-flex items-center gap-1">
                      <Tag size={11} /> {r.tag.name}
                    </span>
                  )}
                  {r.attachmentCount > 0 && (
                    <button type="button" onClick={() => onOpen(r.billId)} className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline dark:text-brand-400">
                      <Paperclip size={11} /> {r.attachmentCount} minh chứng
                    </button>
                  )}
                </div>
                <div className="mt-3 flex justify-end">
                  {own ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">Khoản của bạn, chờ người khác hoàn</p>
                  ) : (
                    <button onClick={() => void paid(r)} disabled={busy === r.billId} className={ui.button.success}>
                      {busy === r.billId ? <Loader2 size={16} className="animate-spin" /> : <HandCoins size={16} />} Đã hoàn tiền
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })}
      {qr && (
        <div ref={qrRef} role="dialog" aria-modal="true" aria-label="Mã QR" onClick={() => setQr(null)} className="overlay-in fixed inset-0 z-[160] grid cursor-zoom-out place-items-center bg-navy-950/85 p-4">
          <div className="rounded-2xl bg-white p-3 text-center shadow-2xl">
            <img src={qr.qrUrl} alt={`QR chuyển khoản cho ${qr.requesterName}`} className="h-[min(80vw,24rem)] w-[min(80vw,24rem)] object-contain" />
            <p className="mt-2 text-sm font-bold text-slate-800">{qr.requesterName} · {money(qr.amount)}</p>
          </div>
        </div>
      )}
    </div>
  );
}
