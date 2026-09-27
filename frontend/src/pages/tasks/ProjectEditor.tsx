import { friendlyError, PROJECT_ROLE_LABEL, type Project, type ProjectRole } from '@hbac/contract';
import { Loader2, Search, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useAppData, useDeleteProject, useSaveProject } from '../../services/queries';
import { fold } from '../members/directory-filter';
import { initial } from './task-board';

const FIELD =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-600 dark:bg-navy-900 dark:text-slate-100';
const LABEL = 'mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300';
const ROLES: ProjectRole[] = ['manager', 'member'];

/**
 * A project's details and members. Its managers (and tasks.manage holders)
 * edit; everyone else sees who is in it. project = null creates one, with the
 * creator already a manager.
 */
export function ProjectEditor({ project, canEdit, onClose, onSaved }: {
  project: Project | null;
  canEdit: boolean;
  onClose: () => void;
  onSaved?: (p: Project) => void;
}) {
  const { member } = useAuth();
  const { data: appData } = useAppData();
  const save = useSaveProject();
  const del = useDeleteProject();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const [name, setName] = useState(project?.name ?? '');
  const [description, setDescription] = useState(project?.description ?? '');
  const [roles, setRoles] = useState<Map<string, ProjectRole>>(
    () => new Map(project ? project.members.map((m) => [m.memberId, m.role]) : member ? [[member.memberId, 'manager' as const]] : []),
  );
  const [q, setQ] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Current club members, plus anyone already in the project.
  const people = useMemo(() => {
    const current = (appData?.members ?? []).filter((m) => m.active && m.status === 'active').map((m) => ({ memberId: m.memberId, fullName: m.fullName }));
    const extra = (project?.members ?? []).filter((m) => !current.some((c) => c.memberId === m.memberId));
    return [...current, ...extra].sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
  }, [appData, project]);
  const shown = useMemo(() => {
    const needle = fold(q.trim());
    // Chosen people first, so the list reads as "who is in it" before "who could be".
    const list = needle ? people.filter((p) => fold(p.fullName).includes(needle)) : people;
    return [...list.filter((p) => roles.has(p.memberId)), ...list.filter((p) => !roles.has(p.memberId))];
  }, [people, q, roles]);

  const toggle = (id: string) =>
    setRoles((r) => {
      const next = new Map(r);
      if (next.has(id)) next.delete(id);
      else next.set(id, 'member');
      return next;
    });
  const setRole = (id: string, role: ProjectRole) => setRoles((r) => new Map(r).set(id, role));

  const submit = async () => {
    if (!name.trim()) return toast.error('Nhập tên dự án');
    if (![...roles.values()].includes('manager')) return toast.error('Dự án cần ít nhất một người quản lý');
    const data = { name, description, members: [...roles].map(([memberId, role]) => ({ memberId, role })) };
    try {
      const saved = await save.mutateAsync({ id: project?.id ?? null, data });
      toast.success(project ? 'Đã lưu dự án' : 'Đã tạo dự án');
      onSaved?.(saved);
      onClose();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  const remove = async () => {
    if (!project) return;
    if (!(await confirm(`Xoá dự án "${project.name}"?`, { title: 'Xoá dự án', danger: true, confirmText: 'Xoá' }))) return;
    try {
      await del.mutateAsync(project.id);
      toast.success('Đã xoá dự án');
      onClose();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center sm:p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={project ? project.name : 'Tạo dự án'}
        data-testid="project-editor"
        className="modal-in relative flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:bg-navy-800"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-5 pb-4 dark:border-navy-700">
          <p className="min-w-0 truncate font-bold text-slate-800 dark:text-slate-100">
            {!project ? 'Tạo dự án' : canEdit ? 'Sửa dự án' : project.name}
          </p>
          <div className="flex shrink-0 items-center">
            {project && canEdit && (
              <button onClick={() => void remove()} aria-label="Xoá dự án" className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10">
                <Trash2 size={17} />
              </button>
            )}
            <button onClick={onClose} aria-label="Đóng" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-700">
              <X size={18} />
            </button>
          </div>
        </div>

        {!canEdit && project ? (
          <div className="space-y-4 overflow-y-auto p-5">
            {project.description && <p className="whitespace-pre-wrap break-words text-sm text-slate-600 dark:text-slate-300">{project.description}</p>}
            <ul className="divide-y divide-slate-100 dark:divide-navy-700/60" data-testid="project-members">
              {project.members.map((m) => (
                <li key={m.memberId} className="flex items-center gap-3 py-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700 dark:bg-brand-500/20 dark:text-brand-200">
                    {initial(m.fullName)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-700 dark:text-slate-200">{m.fullName}</span>
                  <span className="text-xs text-slate-400">{PROJECT_ROLE_LABEL[m.role]}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <>
            <div className="space-y-4 overflow-y-auto p-5">
              <div>
                <label htmlFor="project-name" className={LABEL}>Tên dự án</label>
                <input id="project-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Truyền thông HBAAC" className={FIELD} />
              </div>
              <div>
                <label htmlFor="project-desc" className={LABEL}>Mô tả</label>
                <textarea id="project-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} rows={2} className={`${FIELD} resize-none`} />
              </div>
              <div className="space-y-2">
                <p className={LABEL}>
                  Thành viên dự án <span className="text-brand-600 dark:text-brand-400">({roles.size})</span>
                </p>
                <label className="relative block">
                  <span className="sr-only">Tìm thành viên</span>
                  <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm thành viên" className={`${FIELD} pl-9`} />
                </label>
                <ul className="max-h-72 space-y-1.5 overflow-y-auto">
                  {shown.map((p) => {
                    const role = roles.get(p.memberId);
                    return (
                      <li
                        key={p.memberId}
                        data-testid="project-member-row"
                        className={`flex items-center gap-2 rounded-lg border px-3 py-2 ${
                          role ? 'border-brand-300 bg-brand-50 dark:border-brand-500/40 dark:bg-brand-500/10' : 'border-slate-200 dark:border-navy-700'
                        }`}
                      >
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                          <input type="checkbox" checked={Boolean(role)} onChange={() => toggle(p.memberId)} className="h-4 w-4 rounded text-brand-600" />
                          <span className="truncate">{p.fullName}</span>
                        </label>
                        {role && (
                          <div role="radiogroup" aria-label={`Vai trò của ${p.fullName}`} className="flex shrink-0 gap-0.5 rounded-lg bg-white p-0.5 dark:bg-navy-900">
                            {ROLES.map((r) => (
                              <button
                                key={r}
                                type="button"
                                role="radio"
                                aria-checked={role === r}
                                onClick={() => setRole(p.memberId, r)}
                                className={`rounded-md px-2 py-1 text-xs font-bold transition-colors ${
                                  role === r ? 'bg-brand-600 text-white' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
                                }`}
                              >
                                {PROJECT_ROLE_LABEL[r]}
                              </button>
                            ))}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 border-t border-slate-100 p-5 pt-4 dark:border-navy-700">
              <button onClick={onClose} className="rounded-xl bg-slate-100 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-200">
                Huỷ
              </button>
              <button
                onClick={() => void submit()}
                disabled={save.isPending}
                className="flex items-center justify-center gap-2 rounded-xl bg-brand-600 py-2.5 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                {save.isPending && <Loader2 size={16} className="animate-spin" />} {project ? 'Lưu' : 'Tạo dự án'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
