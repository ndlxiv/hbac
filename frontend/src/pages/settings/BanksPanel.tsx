import { friendlyError, type BankAdminRow, type BankInput } from '@hbac/contract';
import { Loader2, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { fold } from '../members/directory-filter';
import { useBanksAdmin, useCreateBank, useDeleteBank, useUpdateBank } from '../../services/queries';
import * as ui from '../../components/ui/styles';
import { DataTable } from '../../components/ui/DataTable';
import { MoreMenu } from '../../components/ui/MoreMenu';
import { Modal } from '../../components/ui/Modal';
import { SettingsActions } from './settings-actions';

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

  const refuseInUse = (b: BankAdminRow) => toast.error(`${b.memberCount} thành viên đang dùng ${b.code}, không xoá được.`);

  return (
    <>
      <SettingsActions>
        <button type="button" onClick={() => setEditing('new')} className={ui.button.primarySm}>
          <Plus size={16} aria-hidden /> Thêm ngân hàng
        </button>
      </SettingsActions>

      {/* A SettingsCard without overflow-hidden: a row's ⋯ menu opens below it and must not be cut off at the card's foot. */}
      <section aria-label="Danh sách ngân hàng" className="rounded-2xl border border-slate-200 bg-white dark:border-navy-700 dark:bg-navy-800">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6 dark:border-navy-700">
          <p className="text-[13px] text-slate-500 dark:text-slate-400">
            {banks ? `${banks.length} ngân hàng thành viên chọn được khi nhập tài khoản nhận tiền.` : 'Đang tải danh sách ngân hàng…'}
          </p>
          <div className="relative sm:w-72">
            <label htmlFor="bank-search" className="sr-only">Tìm ngân hàng</label>
            <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
            <input id="bank-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo mã, tên hoặc BIN" className={`${ui.field} pl-9`} />
          </div>
        </div>

        <DataTable
          label="Ngân hàng"
          loading={isPending}
          rows={shown}
          rowKey={(b) => b.code}
          rowProps={() => ({ testId: 'bank-row' })}
          empty={
            <p className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              {banks?.length ? 'Không có ngân hàng nào khớp.' : 'Chưa có ngân hàng nào. Thành viên sẽ không chọn được ngân hàng cho tài khoản của mình.'}
            </p>
          }
          columns={[
            { key: 'code', header: 'Mã', cell: (b) => b.code, className: 'pl-4 font-mono text-xs font-bold text-slate-900 sm:pl-6 dark:text-slate-100' },
            { key: 'name', header: 'Tên', cell: (b) => b.name, className: 'text-slate-700 dark:text-slate-200' },
            { key: 'bin', header: 'BIN', hideBelow: 'sm', cell: (b) => b.vietqrId || '-', className: 'font-mono text-xs text-slate-500 dark:text-slate-400' },
            { key: 'used', header: 'Đang dùng', align: 'right', cell: (b) => b.memberCount, className: 'tabular-nums text-slate-600 dark:text-slate-300' },
            {
              key: 'actions',
              header: 'Thao tác',
              srHeader: true,
              align: 'right',
              width: 'w-14',
              className: '!py-1 sm:pr-4',
              cell: (b) =>
                deleting === b.code ? (
                  <span className="inline-grid h-10 w-10 place-items-center text-slate-500 dark:text-slate-400">
                    <Loader2 size={16} className="animate-spin" aria-label={`Đang xoá ${b.code}`} />
                  </span>
                ) : (
                  <span className="inline-flex">
                    <MoreMenu
                      label={`Thao tác với ${b.code}`}
                      items={[
                        { label: 'Sửa', icon: Pencil, onClick: () => setEditing(b) },
                        // Kept enabled so pressing it says why: a disabled menu item cannot.
                        { label: 'Xoá', icon: Trash2, danger: true, onClick: () => (b.memberCount > 0 ? refuseInUse(b) : void remove(b)) },
                      ]}
                    />
                  </span>
                ),
            },
          ]}
        />
      </section>

      {editing && <BankEditor bank={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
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
    <Modal open onClose={onClose} size="short" closedBy="closerequest" labelledBy="bank-editor-title">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-navy-700">
        <h2 id="bank-editor-title" className="text-base font-bold text-slate-900 dark:text-slate-100">{bank ? `Sửa ngân hàng ${bank.code}` : 'Thêm ngân hàng'}</h2>
        <button type="button" onClick={onClose} aria-label="Đóng" className={`${ui.iconButton} -mr-2`}>
          <X size={18} aria-hidden />
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
        <div>
          <label htmlFor="bank-code" className={ui.label}>Mã (dùng trong mã QR chuyển khoản)</label>
          <input
            id="bank-code"
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
            disabled={Boolean(bank)}
            maxLength={20}
            placeholder="VCB"
            aria-describedby={bank ? 'bank-code-hint' : undefined}
            className={`${ui.field} font-mono uppercase`}
          />
          {bank && <p id="bank-code-hint" className="mt-1 text-xs text-slate-500 dark:text-slate-400">Mã không đổi được vì tài khoản của thành viên đang trỏ tới nó.</p>}
        </div>
        <div>
          <label htmlFor="bank-name" className={ui.label}>Tên hiển thị</label>
          <input id="bank-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={100} placeholder="Vietcombank" className={ui.field} />
        </div>
        <div>
          <label htmlFor="bank-bin" className={ui.label}>BIN VietQR (không bắt buộc)</label>
          <input
            id="bank-bin"
            value={form.vietqrId}
            onChange={(e) => setForm({ ...form, vietqrId: e.target.value.replace(/\D/g, '') })}
            inputMode="numeric"
            maxLength={6}
            placeholder="970436"
            className={`${ui.field} font-mono`}
          />
        </div>
      </div>
      <div className="grid shrink-0 grid-cols-2 gap-2 border-t border-slate-100 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] dark:border-navy-700">
          <button type="button" onClick={onClose} className={ui.button.secondary}>
            Huỷ
          </button>
          <button type="button" onClick={() => void save()} disabled={busy} className={ui.button.primary}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden />} {bank ? 'Lưu' : 'Thêm'}
          </button>
      </div>
    </Modal>
  );
}
