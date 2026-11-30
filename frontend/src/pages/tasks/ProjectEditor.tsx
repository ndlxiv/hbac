import { ApiError, friendlyError, PROJECT_KIND_LABEL, PROJECT_ROLE_LABEL, type Project, type ProjectKind, type ProjectRole, type TeamLead } from '@hbac/contract';
import { Archive, Loader2, Search, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useFieldErrors } from '../../hooks/use-field-errors';
import { FieldError, FormError } from '../../components/ui/FieldError';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useAppData, useArchiveProject, useAvatarOf, useDeleteProject, useEvents, useSaveProject } from '../../services/queries';
import { fold } from '../members/directory-filter';
import { MemberLink } from '../../components/MemberLink';
import { Avatar } from '../../components/ui/Avatar';
import { TeamLeadPicker } from '../../components/TeamLeadPicker';
import { projectMeta } from './task-board';
import { linkableEvents } from '../events/event-project';
import { eventWhen } from '../events/events-list';
import * as ui from '../../components/ui/styles';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';

const FIELD = ui.field;
const LABEL = ui.label;
const ROLES: ProjectRole[] = ['manager', 'member'];
const KINDS: ProjectKind[] = ['team', 'event'];

/**
 * Archiving (read-only for everyone, out of "Việc của tôi" and reminders) and
 * reopening. Archiving asks first; reopening just does it.
 */
export function useProjectArchiver() {
  const archive = useArchiveProject();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const run = async (project: Project, archived: boolean): Promise<boolean> => {
    if (
      archived &&
      !(await confirm(`Lưu trữ "${project.name}"? Dự án chỉ còn xem được, việc và bình luận vẫn giữ nguyên. Mở lại được khi cần.`, {
        title: 'Lưu trữ dự án',
        confirmText: 'Lưu trữ',
      }))
    ) {
      return false;
    }
    try {
      await archive.mutateAsync({ id: project.id, archived });
      toast.success(archived ? 'Đã lưu trữ dự án' : 'Đã mở lại dự án');
      return true;
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
      return false;
    }
  };
  return { run, busy: archive.isPending };
}

/**
 * A project's details and members. Its managers (and tasks.manage holders)
 * edit; everyone else sees who is in it. project = null creates one, with the
 * creator already a manager.
 */
export function ProjectEditor({ project, canEdit, canArchive = false, onClose, onSaved }: {
  project: Project | null;
  canEdit: boolean;
  /** Its managers: archive it from here (reopening is on the board). */
  canArchive?: boolean;
  onClose: () => void;
  onSaved?: (p: Project) => void;
}) {
  const { member, can } = useAuth();
  const { data: appData, dataUpdatedAt } = useAppData();
  // A reload shows the tab's copy of the app data while it is read again (Plan AU 1):
  // whole Ban are added only from a confirmed list, never from that copy.
  const teamsConfirmed = dataUpdatedAt > 0;
  const avatarOf = useAvatarOf();
  const save = useSaveProject();
  const del = useDeleteProject();
  const archiver = useProjectArchiver();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const [name, setName] = useState(project?.name ?? '');
  const [description, setDescription] = useState(project?.description ?? '');
  const [kind, setKind] = useState<ProjectKind>(project?.kind ?? 'team');
  const [startsOn, setStartsOn] = useState(project?.startsOn ?? '');
  const [endsOn, setEndsOn] = useState(project?.endsOn ?? '');
  const [lead, setLead] = useState<TeamLead>({ teamId: project?.teamId ?? null, partnerTeamIds: project?.partnerTeamIds ?? [] });
  const [roles, setRoles] = useState<Map<string, ProjectRole>>(
    () => new Map(project ? project.members.map((m) => [m.memberId, m.role]) : member ? [[member.memberId, 'manager' as const]] : []),
  );
  // The event it belongs to (Plan DI D). Only those who may list events pick one; the others keep what is there.
  const canPickEvent = can('events.manage');
  const { data: events } = useEvents();
  const [eventId, setEventId] = useState<number | null>(project?.eventId ?? null);
  const eventChoices = useMemo(() => linkableEvents(events ?? [], project?.eventId ?? null), [events, project]);
  const [q, setQ] = useState('');
  // The server names the input a refusal is about (Plan CN 3).
  const fe = useFieldErrors({ prefix: 'project', ids: { name: 'project-name', description: 'project-desc', startsOn: 'project-start', endsOn: 'project-end', eventId: 'project-event' } });


  // Current club members, plus anyone already in the project.
  const people = useMemo(() => {
    const current = (appData?.members ?? []).filter((m) => m.active && m.status === 'active').map((m) => ({ memberId: m.memberId, fullName: m.fullName }));
    const extra = (project?.members ?? []).filter((m) => !current.some((c) => c.memberId === m.memberId));
    return [...current, ...extra].sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
  }, [appData, project]);
  // "Thêm cả ban" (Plan AL): each current Ban with its current members, grouped by Ban, not by role.
  const teams = useMemo(() => {
    const current = (appData?.members ?? []).filter((m) => m.active && m.status === 'active');
    return (appData?.teams ?? [])
      .filter((t) => !t.archivedAt)
      .map((t) => ({ id: t.id, name: t.name, ids: current.filter((m) => m.teamId === t.id).map((m) => m.memberId) }))
      .filter((t) => t.ids.length > 0);
  }, [appData]);
  const addTeam = (teamId: number) => {
    const team = teams.find((t) => t.id === teamId);
    if (!team) return;
    const fresh = team.ids.filter((id) => !roles.has(id));
    if (fresh.length === 0) return toast.info(`Mọi người của ban ${team.name} đã có trong dự án`);
    // Added once, as members; after that each person is adjusted by hand (decided 27/09/2026).
    setRoles((r) => {
      const next = new Map(r);
      for (const id of fresh) next.set(id, 'member');
      return next;
    });
    toast.success(`Đã thêm ${fresh.length} người của ban ${team.name}`);
  };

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
    fe.clear();
    if (!name.trim()) return fe.fail(new ApiError('Nhập tên dự án.', 'name'));
    if (![...roles.values()].includes('manager')) return fe.fail(new ApiError('Dự án cần ít nhất một người quản lý.'));
    if (kind === 'event' && startsOn && endsOn && endsOn < startsOn) return fe.fail(new ApiError('Ngày kết thúc phải sau ngày bắt đầu.', 'endsOn'));
    const data = {
      name,
      description,
      kind,
      startsOn: kind === 'event' ? startsOn || null : null,
      endsOn: kind === 'event' ? endsOn || null : null,
      members: [...roles].map(([memberId, role]) => ({ memberId, role })),
      ...lead,
      ...(kind === 'event' && canPickEvent ? { eventId } : {}),
    };
    try {
      const saved = await save.mutateAsync({ id: project?.id ?? null, data });
      toast.success(project ? 'Đã lưu dự án' : 'Đã tạo dự án');
      onSaved?.(saved);
      onClose();
    } catch (e) {
      if (!handleAuthError(e)) fe.fail(e);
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
    <Modal
      open
      onClose={onClose}
      size="form"
      closedBy="closerequest"
      testId="project-editor"
      label={project ? project.name : 'Tạo dự án'}
      // Editing is two columns from lg (Plan AQ 1b); reading the members stays narrow.
      className={canEdit || !project ? 'lg:max-w-4xl xl:max-w-5xl' : ''}
    >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 p-5 pb-4 dark:border-navy-700">
          <p className="min-w-0 truncate font-bold text-slate-800 dark:text-slate-100">
            {!project ? 'Tạo dự án' : canEdit ? 'Sửa dự án' : project.name}
          </p>
          <div className="flex shrink-0 items-center">
            {project && canArchive && !project.archivedAt && (
              <button
                onClick={() => void archiver.run(project, true).then((done) => done && onClose())}
                disabled={archiver.busy}
                aria-label="Lưu trữ dự án"
                title="Lưu trữ dự án"
                className="rounded-lg p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-60 dark:hover:bg-navy-700 dark:hover:text-slate-200"
              >
                <Archive size={17} />
              </button>
            )}
            {project && canEdit && (
              <button onClick={() => void remove()} aria-label="Xoá dự án" className="rounded-lg p-2 text-slate-500 dark:text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10">
                <Trash2 size={17} />
              </button>
            )}
            <button onClick={onClose} aria-label="Đóng" className="rounded-lg p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-700">
              <X size={18} />
            </button>
          </div>
        </div>

        {!canEdit && project ? (
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
            {projectMeta(project) && <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{projectMeta(project)}</p>}
            {project.eventTitle && <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Sự kiện: {project.eventTitle}</p>}
            {project.description && <p className="whitespace-pre-wrap break-words text-sm text-slate-600 dark:text-slate-300">{project.description}</p>}
            <ul className="divide-y divide-slate-100 dark:divide-navy-700/60" data-testid="project-members">
              {project.members.map((m) => (
                <li key={m.memberId} className="flex items-center gap-3 py-2.5">
                  <Avatar name={m.fullName} url={avatarOf(m.memberId)} />
                  <MemberLink memberId={m.memberId} className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-700 dark:text-slate-200">{m.fullName}</MemberLink>
                  <span className="text-xs text-slate-500 dark:text-slate-400">{PROJECT_ROLE_LABEL[m.role]}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start lg:gap-6 lg:space-y-0">
              <div className="space-y-4">
                <FormError id={fe.formErrorId} message={fe.formError} />
                <div>
                  <label htmlFor="project-name" className={LABEL}>Tên dự án</label>
                  <input {...fe.props('name')} value={name} onChange={(e) => { setName(e.target.value); fe.touch('name'); }} maxLength={80} placeholder="Truyền thông HBAAC" className={FIELD} />
                  <FieldError {...fe.slot('name')} />
                </div>
                <div>
                  <p className={LABEL}>Loại dự án</p>
                  <div role="radiogroup" aria-label="Loại dự án" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-navy-900">
                    {KINDS.map((k) => (
                      <button
                        key={k}
                        type="button"
                        role="radio"
                        aria-checked={kind === k}
                        onClick={() => setKind(k)}
                        className={`rounded-lg px-2 py-2 text-xs font-bold transition-colors ${
                          kind === k ? 'bg-white text-brand-700 shadow-sm dark:bg-navy-700 dark:text-brand-300' : 'text-slate-600 hover:text-slate-800 dark:text-slate-300 dark:hover:text-slate-100'
                        }`}
                      >
                        {PROJECT_KIND_LABEL[k]}
                      </button>
                    ))}
                  </div>
                </div>
                {kind === 'event' && canPickEvent && (
                  <div>
                    <label htmlFor="project-event" className={LABEL}>Sự kiện (không bắt buộc)</label>
                    <Select
                      {...fe.props('eventId')}
                      value={eventId ?? ''}
                      onChange={(e) => { setEventId(e.target.value ? Number(e.target.value) : null); fe.touch('eventId'); }}
                      className={`${ui.fieldBox} w-full pl-3 pr-9`}
                    >
                      <option value="">Không gắn sự kiện</option>
                      {eventChoices.map((ev) => <option key={ev.id} value={ev.id}>{ev.title} ({eventWhen(ev.startsAt)})</option>)}
                    </Select>
                    <FieldError {...fe.slot('eventId')} />
                  </div>
                )}
                {kind === 'event' && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="project-start" className={LABEL}>Bắt đầu</label>
                      <input {...fe.props('startsOn')} type="date" value={startsOn} onChange={(e) => { setStartsOn(e.target.value); fe.touch('startsOn'); }} className={FIELD} />
                      <FieldError {...fe.slot('startsOn')} />
                    </div>
                    <div>
                      <label htmlFor="project-end" className={LABEL}>Kết thúc</label>
                      <input {...fe.props('endsOn')} type="date" value={endsOn} min={startsOn || undefined} onChange={(e) => { setEndsOn(e.target.value); fe.touch('endsOn'); }} className={FIELD} />
                      <FieldError {...fe.slot('endsOn')} />
                    </div>
                  </div>
                )}
                <div>
                  <label htmlFor="project-desc" className={LABEL}>Mô tả</label>
                  <textarea {...fe.props('description')} value={description} onChange={(e) => { setDescription(e.target.value); fe.touch('description'); }} maxLength={500} rows={2} className={`${FIELD} resize-none lg:min-h-[9rem]`} />
                  <FieldError {...fe.slot('description')} />
                </div>
                <TeamLeadPicker idPrefix="project" value={lead} onChange={setLead} />
              </div>
              <div className="space-y-2">
                <p className={LABEL}>
                  Thành viên dự án <span className="text-brand-700 dark:text-brand-400">({roles.size})</span>
                </p>
                <div className="flex gap-2">
                  <label className="relative block min-w-0 flex-1">
                    <span className="sr-only">Tìm thành viên</span>
                    <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
                    <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm thành viên" className={`${FIELD} pl-9`} />
                  </label>
                  {teams.length > 0 && (
                    <Select
                      aria-label="Thêm cả ban"
                      value=""
                      disabled={!teamsConfirmed}
                      title={teamsConfirmed ? undefined : 'Đang cập nhật danh sách ban…'}
                      onChange={(e) => e.target.value && addTeam(Number(e.target.value))}
                      className={`${ui.fieldBox} w-40 shrink-0 pl-3 pr-9 font-semibold`}
                    >
                      <option value="">Thêm cả ban</option>
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.ids.length})
                        </option>
                      ))}
                    </Select>
                  )}
                </div>
                <ul className="max-h-72 space-y-1.5 overflow-y-auto lg:max-h-[min(52dvh,30rem)]">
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
                          <input type="checkbox" checked={Boolean(role)} onChange={() => toggle(p.memberId)} />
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
                                  role === r ? 'bg-brand-700 text-white' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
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
            <div className="grid shrink-0 grid-cols-2 gap-2 border-t border-slate-100 p-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] dark:border-navy-700">
              <button onClick={onClose} className="rounded-xl bg-slate-100 min-h-11 py-2 text-sm font-bold text-slate-600 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-200">
                Huỷ
              </button>
              <button
                onClick={() => void submit()}
                disabled={save.isPending}
                className="flex items-center justify-center gap-2 rounded-xl bg-brand-700 min-h-11 py-2 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-60"
              >
                {save.isPending && <Loader2 size={16} className="animate-spin" />} {project ? 'Lưu' : 'Tạo dự án'}
              </button>
            </div>
          </>
        )}
    </Modal>
  );
}
