import { friendlyError, type BankAdminRow, type BankInput } from '@hbac/contract';
import { Landmark, Loader2, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { fold } from '../members/directory-filter';
import { useBanksAdmin, useCreateBank, useDeleteBank, useUpdateBank } from '../../services/queries';

const FIELD =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-100 disabled:text-slate-500 dark:border-navy-600 dark:bg-navy-900 dark:text-slate-100 dark:disabled:bg-navy-800';

/** null = closed, 'new' = adding, a row = editing it. */
type Editing = null | 'new' | BankAdminRow;

/**
 * Banks members pick from for their own account. The code is what transfer
 * QR codes are built from, so it is fixed once created; a bank someone uses
 * cannot be deleted.
 */
export function BanksPanel() {
  const { data: banks, isPending } = useBanksAdmin();
  const del = useDeleteBank();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Editing>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const shown = useMemo(() => {
    const needle = fold(q.trim());
    return (banks ?? []).filter((b) => !needle || fold(b.name).includes(needle) || b.code.toLowerCase().includes(needle) || b.vietqrId.includes(needle));
  }, [banks, q]);

  const remove = async (b: BankAdminRow) => {
    const ok = await confirm(`Xoá ngân hàng ${b.code} (${b.name}) khỏi danh sách?`, { title: 'Xoá ngân hàng', danger: true, confirmText: 'Xoá' });
    if (!ok) return;
    setDeleting(b.code);
    try {
      await del.mutateAsync(b.code);
      toast.success(`Đã xoá ${b.code}`);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setDeleting(null);
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200">
          <Landmark size={16} className="text-brand-600 dark:text-brand-400" /> Ngân hàng ({banks?.length ?? 0})
        </h3>
        <button
          onClick={() => setEditing('new')}
          className="flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-2 text-xs font-bold text-white hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
        >
          <Plus size={14} /> Thêm ngân hàng
        </button>
      </div>

      <label className="relative block">
        <span className="sr-only">Tìm ngân hàng</span>
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo mã, tên hoặc BIN" className={`${FIELD} pl-9`} />
      </label>

      {isPending && <Loader2 size={20} className="mx-auto my-6 animate-spin text-brand-500" />}
      {!isPending && shown.length === 0 && (
        <p className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-400 dark:border-navy-700">
          {banks?.length ? 'Không có ngân hàng nào khớp.' : 'Chưa có ngân hàng nào. Thành viên sẽ không chọn được ngân hàng cho tài khoản của mình.'}
        </p>
      )}

      {shown.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-100 dark:border-navy-700">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 dark:bg-navy-900 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2 font-semibold">Mã</th>
                <th className="px-3 py-2 font-semibold">Tên</th>
                <th className="hidden px-3 py-2 font-semibold sm:table-cell">BIN</th>
                <th className="px-3 py-2 text-right font-semibold">Đang dùng</th>
                <th className="px-3 py-2"><span className="sr-only">Thao tác</span></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((b) => (
                <tr key={b.code} data-testid="bank-row" className="border-t border-slate-50 dark:border-navy-700/50">
                  <td className="px-3 py-2 font-mono text-xs font-bold text-slate-700 dark:text-slate-200">{b.code}</td>
                  <td className="px-3 py-2 text-slate-700 dark:text-slate-200">{b.name}</td>
                  <td className="hidden px-3 py-2 font-mono text-xs text-slate-500 sm:table-cell">{b.vietqrId || '-'}</td>
                  <td className="px-3 py-2 text-right text-xs text-slate-500">{b.memberCount}</td>
                  <td className="px-2 py-1 text-right">
                    <span className="inline-flex gap-0.5">
                      <button
                        onClick={() => setEditing(b)}
                        aria-label={`Sửa ${b.code}`}
                        className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 dark:hover:bg-navy-700 dark:hover:text-slate-200"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        onClick={() => void remove(b)}
                        disabled={b.memberCount > 0 || deleting === b.code}
                        aria-label={`Xoá ${b.code}`}
                        title={b.memberCount > 0 ? `${b.memberCount} thành viên đang dùng, không xoá được` : 'Xoá'}
                        className="rounded-lg p-2 text-rose-400 hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-30 dark:hover:bg-rose-500/10"
                      >
                        {deleting === b.code ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && <BankEditor bank={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function BankEditor({ bank, onClose }: { bank: BankAdminRow | null; onClose: () => void }) {
  const create = useCreateBank();
  const update = useUpdateBank();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const [form, setForm] = useState<BankInput>({ code: bank?.code ?? '', name: bank?.name ?? '', vietqrId: bank?.vietqrId ?? '' });
  const busy = create.isPending || update.isPending;

  const save = async () => {
    try {
      if (bank) await update.mutateAsync({ code: bank.code, data: form });
      else await create.mutateAsync(form);
      toast.success(bank ? `Đã lưu ${bank.code}` : `Đã thêm ${form.code.trim().toUpperCase()}`);
      onClose();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm" onClick={onClose} />
      <div role="dialog" aria-label={bank ? `Sửa ngân hàng ${bank.code}` : 'Thêm ngân hàng'} className="modal-in relative w-full max-w-md space-y-4 rounded-t-3xl bg-white p-5 shadow-2xl dark:bg-navy-800 sm:rounded-3xl">
        <div className="flex items-center justify-between">
          <p className="font-bold text-slate-800 dark:text-slate-100">{bank ? `Sửa ${bank.code}` : 'Thêm ngân hàng'}</p>
          <button onClick={onClose} aria-label="Đóng" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-700">
            <X size={18} />
          </button>
        </div>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Mã (dùng trong mã QR chuyển khoản)</span>
          <input
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
            disabled={Boolean(bank)}
            maxLength={20}
            placeholder="VCB"
            className={`${FIELD} font-mono uppercase`}
          />
          {bank && <span className="mt-1 block text-[11px] text-slate-400">Mã không đổi được vì tài khoản của thành viên đang trỏ tới nó.</span>}
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Tên hiển thị</span>
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={100} placeholder="Vietcombank" className={FIELD} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">BIN VietQR (không bắt buộc)</span>
          <input
            value={form.vietqrId}
            onChange={(e) => setForm({ ...form, vietqrId: e.target.value.replace(/\D/g, '') })}
            inputMode="numeric"
            maxLength={6}
            placeholder="970436"
            className={`${FIELD} font-mono`}
          />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={onClose} className="rounded-xl bg-slate-100 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-200">
            Huỷ
          </button>
          <button
            onClick={() => void save()}
            disabled={busy}
            className="flex items-center justify-center gap-2 rounded-xl bg-brand-600 py-2.5 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {busy && <Loader2 size={16} className="animate-spin" />} {bank ? 'Lưu' : 'Thêm'}
          </button>
        </div>
      </div>
    </div>
  );
}
