import { PERMISSIONS, PERMISSION_NAMES, friendlyError, isGrantable, type Permission, type RoleSummary } from '@hbac/contract';
import { AlertTriangle, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { Link, useLocation } from 'react-router-dom';
import { Avatar } from '../../components/ui/Avatar';
import { useAppData, useCreateRole, useDeleteRole, useRoles, useUpdateRole } from '../../services/queries';
import { MEMBER_PARAMS, withAccountDialog } from './account-dialog';
import { grantBlockedReason, permissionGroups } from './role-grant';
import * as ui from '../../components/ui/styles';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { MoreMenu } from '../../components/ui/MoreMenu';
import { SettingsCard } from './settings-ui';
import { SettingsActions } from './settings-actions';

const INPUT = ui.field;


const PILL = 'inline-flex h-6 items-center whitespace-nowrap rounded-full bg-slate-100 px-2.5 text-xs font-semibold text-slate-700 dark:bg-navy-700 dark:text-slate-200';

/** null = closed, 'new' = creating, a role = editing it. */
type Editing = null | 'new' | RoleSummary;

/**
 * Roles: named bundles of permissions.
 *
 * The permission catalogue itself is fixed in code — only code can give a
 * permission meaning — so this screen composes, it never invents.
 */
/**
 * Who holds a role (28/11/2026): their faces, up to four, and the count; a press opens Thành viên filtered to the role.
 * "1 người" alone said nothing about who.
 */
function Holders({ role }: { role: RoleSummary }) {
  const { data } = useAppData();
  const { search } = useLocation();
  const holders = (data?.members ?? []).filter((m) => m.status === 'active' && m.roles.some((x) => x.id === role.id));
  if (role.memberCount === 0) return <p className="text-[13px] text-slate-500 dark:text-slate-400">Chưa ai giữ</p>;
  const base = new URLSearchParams(withAccountDialog(search, 'members'));
  for (const k of MEMBER_PARAMS) base.delete(k);
  base.set('mrole', String(role.id));
  const shown = holders.slice(0, 4);
  return (
    <Link
      to={{ search: `?${base.toString()}` }}
      className="-my-1 flex w-fit items-center gap-2 rounded-xl py-1 pr-2 text-sm text-slate-700 hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:text-slate-200 dark:hover:text-brand-300 dark:focus-visible:ring-brand-400"
      aria-label={`${role.memberCount} người giữ vai trò ${role.name}: xem danh sách`}
    >
      {shown.length > 0 && (
        <span className="flex -space-x-2" aria-hidden>
          {shown.map((m) => (
            <Avatar key={m.memberId} name={m.fullName} url={m.avatarUrl} className="h-7 w-7 text-xs ring-2 ring-white dark:ring-navy-800" />
          ))}
        </span>
      )}
      <span className="whitespace-nowrap font-medium underline-offset-2 hover:underline">{role.memberCount} người</span>
    </Link>
  );
}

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
  // The system always keeps one administrator who can sign in (Plan BU); with one left, say so.
  const soleAdmin = roles?.find((r) => r.isSystem && r.memberCount === 1);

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
    <>
      <SettingsActions>
        <button type="button" onClick={() => setEditing('new')} className={ui.button.primarySm}>
          <Plus size={16} aria-hidden /> Tạo vai trò
        </button>
      </SettingsActions>

      {soleAdmin && (
        <p role="status" className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0" />
          Chỉ còn 1 quản trị viên, nên giao thêm một người.
        </p>
      )}

      {/* One row per role, as drawn (Plan BJ): name and what it holds, its permissions, who holds it, ⋯. */}
      <SettingsCard label="Danh sách vai trò">
        {isPending && (
          <p className="flex items-center gap-2 px-5 py-6 text-sm text-slate-500 dark:text-slate-400">
            <Loader2 size={16} className="animate-spin" aria-hidden /> Đang tải danh sách vai trò…
          </p>
        )}
        <ul>
          {roles?.map((r) => {
            const blocked = grantBlockedReason(mine, r);
            const perms = r.permissions;
            return (
              <li
                key={r.id}
                data-testid={`role-${r.name}`}
                className="relative grid gap-2.5 border-b border-slate-100 px-5 py-4 last:border-b-0 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_168px_44px] md:items-center md:gap-4 dark:border-navy-700"
              >
                <div className="min-w-0 pr-12 md:pr-0">
                  <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {r.name}
                    {r.isSystem && (
                      <span className="inline-flex h-[22px] items-center rounded-full bg-brand-50 px-2 text-xs font-semibold text-brand-800 dark:bg-brand-500/15 dark:text-brand-200">Hệ thống</span>
                    )}
                  </h3>
                  {/* One line under the name (28/11/2026): the description, else what a system role is. The count of
                      permissions went; the pills beside it already show them. */}
                  {(r.description || r.isSystem) && (
                    <p className="mt-0.5 line-clamp-2 text-[13px] text-slate-500 dark:text-slate-400">
                      {r.description || 'Luôn có mọi quyền, chỉ đổi được tên.'}
                    </p>
                  )}
                  {blocked && <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">{blocked}</p>}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {r.isSystem ? (
                    <span className={PILL}>Mọi quyền</span>
                  ) : perms.length === 0 ? (
                    <span className="text-[13px] text-slate-500 dark:text-slate-400">Chưa có quyền nào</span>
                  ) : (
                    <>
                      {perms.slice(0, 3).map((p) => (
                        <span key={p} className={PILL}>{PERMISSIONS[p].label}</span>
                      ))}
                      {perms.length > 3 && (
                        <span
                          title={perms.slice(3).map((p) => PERMISSIONS[p].label).join(', ')}
                          className="inline-flex h-6 items-center whitespace-nowrap rounded-full border border-slate-200 px-2.5 text-xs font-semibold text-slate-600 dark:border-navy-600 dark:text-slate-300"
                        >
                          và {perms.length - 3} quyền khác
                        </span>
                      )}
                    </>
                  )}
                </div>
                <Holders role={r} />
                <div className="absolute right-3 top-3 md:static md:justify-self-end">
                  {/* The system role can only be renamed: one action, so a button, not a menu of one (28/11/2026). */}
                  {r.isSystem ? (
                    <button type="button" onClick={() => setEditing(r)} disabled={Boolean(blocked)} aria-label={`Sửa vai trò ${r.name}`} className={ui.iconButton}>
                      <Pencil size={16} aria-hidden />
                    </button>
                  ) : (
                    <MoreMenu
                      label={`Thao tác với vai trò ${r.name}`}
                      items={[
                        { label: 'Sửa', icon: Pencil, onClick: () => setEditing(r), disabled: Boolean(blocked) },
                        { label: 'Xoá vai trò', icon: Trash2, onClick: () => void handleDelete(r), danger: true, disabled: Boolean(blocked) || deleteBusyId === r.id },
                      ]}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </SettingsCard>

      {editing && <RoleEditor role={editing === 'new' ? null : editing} mine={mine} onClose={() => setEditing(null)} />}
    </>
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
  const [perms, setPerms] = useState<Set<Permission>>(() => new Set((role?.permissions ?? []).filter(isGrantable)));
  const locked = Boolean(role?.isSystem);
  // What it adds for holders in a given Ban (Plan DG C): Trưởng ban in Truyền thông lends an article, for instance.
  const teams = (useAppData().data?.teams ?? []).filter((t) => !t.archivedAt);
  const [byBan, setByBan] = useState<Array<{ teamId: number; permission: Permission }>>(() => role?.teamPermissions ?? []);
  const grantable = PERMISSION_NAMES.filter((p) => isGrantable(p) && mine.includes(p));

  const toggle = (p: Permission) =>
    setPerms((prev) => {
      const next = new Set(prev);
      if (next.has(p)) next.delete(p);
      else next.add(p);
      return next;
    });

  const save = async () => {
    if (!name.trim()) return toast.error('Nhập tên vai trò');
    const data = { name, description, permissions: [...perms], ...(locked ? {} : { teamPermissions: byBan.filter((e) => e.teamId > 0) }) };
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
    <Modal open onClose={onClose} size="form" closedBy="closerequest" label={role ? `Sửa vai trò ${role.name}` : 'Tạo vai trò'}>
        <div className="shrink-0 border-b border-slate-100 px-5 py-4 dark:border-navy-700">
          <p className="font-bold text-slate-800 dark:text-slate-100">{role ? 'Sửa vai trò' : 'Tạo vai trò'}</p>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          <div>
            <label htmlFor="role-name" className={ui.label}>
              Tên vai trò
            </label>
            <input id="role-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={50} className={INPUT} />
          </div>
          <div>
            <label htmlFor="role-desc" className={ui.label}>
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
                <legend className="mb-1 text-xs font-semibold text-slate-500 dark:text-slate-400">{g.group}</legend>
                {g.permissions.map((p) => {
                  const lacking = !mine.includes(p);
                  return (
                    <label
                      key={p}
                      title={lacking ? 'Bạn không có quyền này nên không cấp được' : undefined}
                      className={`flex items-center gap-3 rounded-xl border p-3 ${
                        perms.has(p) || locked ? 'border-brand-300 bg-brand-50 dark:border-brand-500/40 dark:bg-brand-500/10' : 'border-slate-200 dark:border-navy-700'
                      } ${locked || lacking ? 'cursor-not-allowed' : 'cursor-pointer hover:border-brand-300 dark:hover:border-brand-500/40'}`}
                    >
                      <input
                        type="checkbox"
                        checked={locked || perms.has(p)}
                        disabled={locked || lacking || busy}
                        onChange={() => toggle(p)}
                      />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-slate-700 dark:text-slate-100">{PERMISSIONS[p].label}</span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400">{PERMISSIONS[p].description}</span>
                        {/* Why it cannot be ticked, in words a reader sees (a faded row failed contrast, Plan BW). */}
                        {lacking && !locked && <span className="mt-0.5 block text-xs text-amber-700 dark:text-amber-300">Bạn không có quyền này nên không cấp được</span>}
                      </span>
                    </label>
                  );
                })}
              </fieldset>
            ))}
          </div>

          {!locked && (
            <div className="space-y-2" data-testid="role-by-ban">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Thêm quyền khi ở Ban</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Người giữ vai trò này có thêm quyền dưới đây khi đang ở Ban đó. Ban không tự cấp quyền cho ai.</p>
              {byBan.map((e, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2">
                  <Select aria-label="Ban" value={String(e.teamId)} onChange={(ev) => setByBan((all) => all.map((x, j) => (j === i ? { ...x, teamId: Number(ev.target.value) } : x)))} className={`${ui.fieldBox} h-10 min-w-0 flex-1 !py-0 pr-9`}>
                    <option value="0">Chọn Ban</option>
                    {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </Select>
                  <Select aria-label="Quyền" value={e.permission} onChange={(ev) => setByBan((all) => all.map((x, j) => (j === i ? { ...x, permission: ev.target.value as Permission } : x)))} className={`${ui.fieldBox} h-10 min-w-0 flex-1 !py-0 pr-9`}>
                    {grantable.map((p) => <option key={p} value={p}>{PERMISSIONS[p].label}</option>)}
                  </Select>
                  <button type="button" onClick={() => setByBan((all) => all.filter((_, j) => j !== i))} className={ui.button.secondarySm}>Bỏ</button>
                </div>
              ))}
              {grantable.length > 0 && teams.length > 0 && (
                <button type="button" onClick={() => setByBan((all) => [...all, { teamId: 0, permission: grantable[0]! }])} className={ui.button.secondarySm}>
                  Thêm quyền theo Ban
                </button>
              )}
            </div>
          )}
        </div>

        <div className="grid shrink-0 grid-cols-2 gap-2 border-t border-slate-100 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] dark:border-navy-700">
          <button
            onClick={onClose}
            className="rounded-xl bg-slate-100 min-h-11 py-2 text-sm font-bold text-slate-600 hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 dark:bg-navy-700 dark:text-slate-200 dark:hover:bg-navy-600"
          >
            Huỷ
          </button>
          <button
            onClick={() => void save()}
            disabled={busy}
            className="flex items-center justify-center gap-2 rounded-xl bg-brand-700 min-h-11 py-2 text-sm font-bold text-white hover:bg-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 disabled:opacity-60"
          >
            {busy && <Loader2 size={16} className="animate-spin" />} {role ? 'Lưu' : 'Tạo vai trò'}
          </button>
        </div>
    </Modal>
  );
}
