import { formatMoney, friendlyError } from '@hbac/contract';
import { AlertTriangle, Loader2, Trash2, X } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { Modal } from '../../components/ui/Modal';
import * as ui from '../../components/ui/styles';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useDeleteBill } from '../../services/queries';

export interface DeleteBillFacts {
  billId: number;
  description: string;
  total: number;
  people: number;
  paid: number;
  /** A reimbursement the fund already paid back. */
  reimbursed: boolean;
}

/**
 * Deleting a khoản for good (Plan CG, administrators only). It says what goes with it and, when money already
 * moved, that the figures will change; it asks for a reason and the number typed back, the focus on the reason,
 * Huỷ before Xoá vĩnh viễn.
 */
export function DeleteBillDialog({ facts, onClose, onDeleted }: { facts: DeleteBillFacts; onClose: () => void; onDeleted: () => void }) {
  const id = useId();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const del = useDeleteBill();
  const [reason, setReason] = useState('');
  const [typed, setTyped] = useState('');
  const [failed, setFailed] = useState('');
  const matches = typed.trim().replace(/^#/, '') === String(facts.billId);
  const ready = matches && reason.trim().length > 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setFailed('');
    try {
      await del.mutateAsync({ billId: facts.billId, confirm: typed.trim(), reason: reason.trim() });
      toast.success(`Đã xoá hẳn khoản #${facts.billId}`);
      onDeleted();
    } catch (err) {
      if (!handleAuthError(err)) setFailed(friendlyError(err));
    }
  };

  return (
    <Modal open onClose={onClose} size="confirm" labelledBy={`${id}-title`} closedBy={del.isPending ? 'none' : 'closerequest'} testId="bill-delete">
      <form onSubmit={(e) => void submit(e)} className="space-y-4 p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 id={`${id}-title`} className="flex items-center gap-2 text-lg font-bold text-slate-800 dark:text-slate-100">
            <Trash2 size={18} aria-hidden className="text-rose-700 dark:text-rose-300" /> Xoá vĩnh viễn khoản #{facts.billId}
          </h2>
          <button type="button" onClick={onClose} aria-label="Đóng" className={`${ui.iconButton} -mr-2 -mt-1`}>
            <X size={18} aria-hidden />
          </button>
        </div>

        <p className="text-sm text-slate-700 dark:text-slate-200">
          <strong>{facts.description}</strong> ({formatMoney(facts.total)}, {facts.people} người) sẽ bị xoá cùng phần chia, minh chứng, mail và lịch sử. Không khôi phục được; Nhật ký giữ một dòng ghi lại.
        </p>
        {(facts.paid > 0 || facts.reimbursed) && (
          <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200" data-testid="bill-delete-money">
            <AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0" />
            <span>
              {facts.reimbursed ? 'Quỹ đã hoàn tiền cho khoản này.' : `${facts.paid} người đã trả.`} Số tiền còn phải trả và số liệu quỹ sẽ đổi theo.
            </span>
          </p>
        )}

        <div>
          <label htmlFor={`${id}-reason`} className={ui.label}>Lý do xoá</label>
          <input id={`${id}-reason`} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} data-autofocus placeholder="VD: tạo nhầm hai lần" className={ui.field} />
        </div>
        <div>
          <label htmlFor={`${id}-confirm`} className={ui.label}>Gõ lại số khoản để xác nhận</label>
          <input id={`${id}-confirm`} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} placeholder={`#${facts.billId}`} className={ui.field} />
        </div>

        {failed && <p role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-300">{failed}</p>}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={ui.button.secondary}>Huỷ</button>
          <button type="submit" disabled={!ready || del.isPending} className={ui.button.danger}>
            {del.isPending ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} aria-hidden />} Xoá vĩnh viễn
          </button>
        </div>
      </form>
    </Modal>
  );
}
