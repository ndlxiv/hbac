import { PERMISSIONS, friendlyError, type Permission, type RoleSummary } from '@hbac/contract';
import { Loader2, Pencil, Plus, ShieldCheck, Tag, Trash2, Users } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useCreateRole, useDeleteRole, useRoles, useUpdateRole } from '../../services/queries';
import { grantBlockedReason, permissionGroups } from './role-grant';

const INPUT =
  'w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-brand-500 dark:border-navy-600 dark:bg-navy-900 dark:text-slate-100';

/** null = closed, 'new' = creating, a role = editing it. */
type Editing = null | 'new' | RoleSummary;

/**
 * Roles: named bundles of permissions.
 *
 * The permission catalogue itself is fixed in code — only code can give a
 * permission meaning — so this screen composes, it never invents.
 */
export function RolesPanel() {
  const { data: roles, isPending } = useRoles();
  const { member: me } = useAuth();
  const confirm = useConfirm();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const deleteRole = useDeleteRole();
  const [editing, setEditing] = useState<Editing>(null);
  const [deleteBusyId, setDeleteBusyId] = useState<number | null>(null);
  const mine = me?.permissions ?? [];

  const handleDelete = async (r: RoleSummary) => {
    const ok = await confirm(
      r.memberCount > 0
        ? `Xoá vai trò "${r.name}"? ${r.memberCount} người đang mang vai trò này sẽ mất các quyền của nó ngay lập tức.`
        : `Xoá vai trò "${r.name}"?`,
      { title: 'Xoá vai trò', danger: true, confirmText: 'Xoá' },
    );
    if (!ok) return;
    setDeleteBusyId(r.id);
    try {
      await deleteRole.mutateAsync(r.id);
      toast.success('Đã xoá vai trò');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setDeleteBusyId(null);
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-600 dark:text-slate-200">
          <Tag size={16} /> Vai trò &amp; quyền
        </h3>
        <button
          onClick={() => setEditing('new')}
          className="flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-2 text-xs font-bold text-white hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
        >
          <Plus size={14} /> Tạo vai trò
        </button>
      </div>
      <p className="text-xs text-slate-400">
        Gộp quyền thành vai trò rồi gán cho thành viên ở mục Thành viên. Một người có thể mang nhiều vai trò; quyền là
        tổng các vai trò. Bạn chỉ tạo, sửa, xoá được vai trò gồm những quyền mình đang có.
      </p>

      {isPending && <Loader2 size={20} className="mx-auto animate-spin text-brand-500" />}

      <div className="grid gap-3 md:grid-cols-2">
        {roles?.map((r) => {
          const blocked = grantBlockedReason(mine, r);
          return (
            <div
              key={r.id}
              data-testid={`role-${r.name}`}
              className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-navy-700 dark:bg-navy-900"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-sm font-bold text-slate-700 dark:text-slate-100">
                    {r.isSystem ? <ShieldCheck size={14} className="text-amber-500" /> : <Tag size={14} className="text-brand-500" />}
                    {r.name}
                  </p>
                  {r.description && <p className="text-xs text-slate-500 dark:text-slate-400">{r.description}</p>}
                </div>
                <span className="flex shrink-0 items-center gap-1 text-[11px] font-semibold text-slate-400" title="Số người đang mang">
                  <Users size={12} /> {r.memberCount}
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                {r.permissions.length === 0 && <span className="text-[11px] italic text-slate-400">Chưa có quyền nào</span>}
                {r.permissions.map((p) => (
                  <span
                    key={p}
                    className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200 dark:bg-navy-800 dark:text-slate-300 dark:ring-navy-700"
                  >
                    {PERMISSIONS[p].label}
                  </span>
                ))}
              </div>
              <div className="mt-auto flex items-center justify-end gap-1 pt-1">
                {blocked && <span className="mr-auto text-[11px] text-slate-400">{blocked}</span>}
                <button
                  onClick={() => setEditing(r)}
                  disabled={Boolean(blocked)}
                  aria-label={`Sửa vai trò ${r.name}`}
                  className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-navy-700"
                >
                  <Pencil size={13} /> Sửa
                </button>
                {!r.isSystem && (
                  <button
                    onClick={() => void handleDelete(r)}
                    disabled={Boolean(blocked) || deleteBusyId === r.id}
                    aria-label={`Xoá vai trò ${r.name}`}
                    className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-40 dark:text-rose-300 dark:hover:bg-rose-500/10"
                  >
                    {deleteBusyId === r.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />} Xoá
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {editing && <RoleEditor role={editing === 'new' ? null : editing} mine={mine} onClose={() => setEditing(null)} />}
    </div>
  );
}

function RoleEditor({ role, mine, onClose }: { role: RoleSummary | null; mine: readonly Permission[]; onClose: () => void }) {
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const create = useCreateRole();
  const update = useUpdateRole();
  const busy = create.isPending || update.isPending;

  const [name, setName] = useState(role?.name ?? '');
  const [description, setDescription] = useState(role?.description ?? '');
  const [perms, setPerms] = useState<Set<Permission>>(() => new Set(role?.permissions ?? []));
  const locked = Boolean(role?.isSystem);

  const toggle = (p: Permission) =>
    setPerms((prev) => {
      const next = new Set(prev);
      if (next.has(p)) next.delete(p);
      else next.add(p);
      return next;
    });

  const save = async () => {
    if (!name.trim()) return toast.error('Nhập tên vai trò');
    const data = { name, description, permissions: [...perms] };
    try {
      if (role) await update.mutateAsync({ roleId: role.id, data });
      else await create.mutateAsync(data);
      toast.success(role ? 'Đã lưu vai trò' : 'Đã tạo vai trò');
      onClose();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm" onClick={onClose} />
      <div
        role="dialog"
        aria-label={role ? `Sửa vai trò ${role.name}` : 'Tạo vai trò'}
        className="modal-in relative flex max-h-[90vh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-2xl dark:bg-navy-800 sm:rounded-3xl"
      >
        <div className="border-b border-slate-100 px-5 py-4 dark:border-navy-700">
          <p className="font-bold text-slate-800 dark:text-slate-100">{role ? 'Sửa vai trò' : 'Tạo vai trò'}</p>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div>
            <label htmlFor="role-name" className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Tên vai trò
            </label>
            <input id="role-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={50} className={INPUT} />
          </div>
          <div>
            <label htmlFor="role-desc" className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Mô tả
            </label>
            <input
              id="role-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={200}
              className={INPUT}
            />
          </div>

          <div className="space-y-3">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Quyền</p>
            {locked && (
              <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                Vai trò hệ thống luôn có mọi quyền, kể cả quyền thêm vào sau này. Chỉ đổi được tên và mô tả.
              </p>
            )}
            {permissionGroups().map((g) => (
              <fieldset key={g.group} className="space-y-1.5">
                <legend className="mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">{g.group}</legend>
                {g.permissions.map((p) => {
                  const lacking = !mine.includes(p);
                  return (
                    <label
                      key={p}
                      title={lacking ? 'Bạn không có quyền này nên không cấp được' : undefined}
                      className={`flex items-start gap-3 rounded-xl border border-slate-200 p-3 dark:border-navy-700 ${
                        locked || lacking ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={locked || perms.has(p)}
                        disabled={locked || lacking || busy}
                        onChange={() => toggle(p)}
                        className="mt-0.5 h-4 w-4 rounded text-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/60"
                      />
                      <span>
                        <span className="block text-sm font-semibold text-slate-700 dark:text-slate-100">{PERMISSIONS[p].label}</span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400">{PERMISSIONS[p].description}</span>
                      </span>
                    </label>
                  );
                })}
              </fieldset>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-slate-100 p-4 dark:border-navy-700">
          <button
            onClick={onClose}
            className="rounded-xl bg-slate-100 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 dark:bg-navy-700 dark:text-slate-200 dark:hover:bg-navy-600"
          >
            Huỷ
          </button>
          <button
            onClick={() => void save()}
            disabled={busy}
            className="flex items-center justify-center gap-2 rounded-xl bg-brand-600 py-2.5 text-sm font-bold text-white hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-60"
          >
            {busy && <Loader2 size={16} className="animate-spin" />} {role ? 'Lưu' : 'Tạo vai trò'}
          </button>
        </div>
      </div>
    </div>
  );
}
