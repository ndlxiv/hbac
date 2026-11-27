import { ApiError, TASK_PRIORITY_LABEL, type Project, type Task, type TaskInput, type TaskLink, type TaskPriority } from '@hbac/contract';
import { Loader2, Plus, Search, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useToast } from '../../contexts/toast';
import { useFieldErrors } from '../../hooks/use-field-errors';
import { FieldError, FormError } from '../../components/ui/FieldError';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useAppData, useSaveTask } from '../../services/queries';
import { fold } from '../members/directory-filter';
import * as ui from '../../components/ui/styles';
import { useModal } from '../../hooks/use-modal';

const FIELD = ui.field;
const LABEL = ui.label;
const PRIORITIES: TaskPriority[] = ['low', 'normal', 'high'];

/**
 * Create a task in a project (task = null) or edit one. Only the project's members can be assigned.
 * From "Việc của tôi" (Plan BF) there is no project yet: `choices` are those one may add to, and the
 * editor asks which first.
 */
export function TaskEditor({ project: given, choices, task, onClose, onSaved }: {
  project: Project | null;
  choices?: Project[];
  task: Task | null;
  onClose: () => void;
  onSaved?: (t: Task) => void;
}) {
  const [pid, setPid] = useState<number | null>(given?.id ?? choices?.[0]?.id ?? null);
  const project = given ?? choices?.find((p) => p.id === pid) ?? choices?.[0] ?? null;
  const dialogRef = useModal<HTMLDivElement>(onClose);
  const save = useSaveTask();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const { data: appData } = useAppData();
  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [assigneeIds, setAssigneeIds] = useState<string[]>(task?.assignees.map((a) => a.memberId) ?? []);
  const [dueDate, setDueDate] = useState(task?.dueDate ?? '');
  const [priority, setPriority] = useState<TaskPriority>(task?.priority ?? 'normal');
  const [links, setLinks] = useState<TaskLink[]>(task?.links ?? []);
  const [q, setQ] = useState('');
  // The server names the input a refusal is about (Plan CN 3).
  const fe = useFieldErrors({ prefix: 'task', ids: { project: 'task-project', title: 'task-title', description: 'task-desc', dueDate: 'task-due' } });

  // The project's members who are current club members, plus anyone already on
  // the task (so an edit never silently drops them).
  const people = useMemo(() => {
    const current = new Set((appData?.members ?? []).filter((m) => m.active && m.status === 'active').map((m) => m.memberId));
    const inProject = (project?.members ?? []).filter((m) => current.has(m.memberId)).map((m) => ({ memberId: m.memberId, fullName: m.fullName }));
    const extra = (task?.assignees ?? []).filter((a) => !inProject.some((m) => m.memberId === a.memberId));
    return [...inProject, ...extra].sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
  }, [appData, project, task]);
  const shown = useMemo(() => {
    const needle = fold(q.trim());
    return needle ? people.filter((p) => fold(p.fullName).includes(needle)) : people;
  }, [people, q]);
  const nameOf = (id: string) => people.find((p) => p.memberId === id)?.fullName ?? `#${id}`;
  const flip = (id: string) => setAssigneeIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const setLink = (i: number, patch: Partial<TaskLink>) => setLinks((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const submit = async () => {
    fe.clear();
    if (!project) return fe.fail(new ApiError('Chọn dự án.', 'project'));
    if (!title.trim()) return fe.fail(new ApiError('Nhập tiêu đề việc.', 'title'));
    if (assigneeIds.length === 0) return fe.fail(new ApiError('Chọn ít nhất một người được giao.'));
    const cleanLinks = links.map((l) => ({ url: l.url.trim(), title: l.title.trim() })).filter((l) => l.url);
    if (cleanLinks.some((l) => !l.url.startsWith('https://'))) return fe.fail(new ApiError('Liên kết phải bắt đầu bằng https://'));
    const data: TaskInput = { title, description, assigneeIds, dueDate: dueDate || null, priority, links: cleanLinks };
    try {
      const saved = await save.mutateAsync({ id: task?.id ?? null, projectId: project.id, data });
      toast.success(task ? 'Đã lưu việc' : 'Đã tạo việc');
      onSaved?.(saved.task);
      onClose();
    } catch (e) {
      if (!handleAuthError(e)) fe.fail(e);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center sm:p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm" onClick={onClose} />
      <div
        ref={dialogRef} role="dialog"
        aria-modal="true"
        aria-label={task ? `Sửa ${task.title}` : 'Tạo việc'}
        data-testid="task-editor"
        className="modal-in relative flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:bg-navy-800 lg:max-w-4xl xl:max-w-5xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 p-5 pb-4 dark:border-navy-700">
          <div className="min-w-0">
            <p className="font-bold text-slate-800 dark:text-slate-100">{task ? 'Sửa việc' : 'Tạo việc'}</p>
            {!choices && <p className="truncate text-xs text-slate-500 dark:text-slate-400">{project?.name}</p>}
          </div>
          <button onClick={onClose} aria-label="Đóng" className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-700">
            <X size={18} />
          </button>
        </div>

        {/* One column on a phone; from lg two (Plan AQ 1b): what the task is on the
            left, when and who on the right, in the phone's order for the keyboard. */}
        <div className="space-y-4 overflow-y-auto p-5 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:content-start lg:gap-x-6 lg:gap-y-4 lg:space-y-0 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="lg:col-start-1 lg:row-start-1">
            <FormError id={fe.formErrorId} message={fe.formError} />
            {choices && (
              <div className="mb-4">
                <label htmlFor="task-project" className={LABEL}>Dự án</label>
                <select
                  id="task-project"
                  value={project?.id ?? ''}
                  onChange={(e) => {
                    setPid(Number(e.target.value));
                    setAssigneeIds([]);
                  }}
                  className={`${FIELD} pr-9`}
                >
                  {choices.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
            )}
            <label htmlFor="task-title" className={LABEL}>Tiêu đề</label>
            <input {...fe.props('title')} value={title} onChange={(e) => { setTitle(e.target.value); fe.touch('title'); }} maxLength={120} placeholder="Thiết kế poster HBAAC" className={FIELD} />
            <FieldError {...fe.slot('title')} />
          </div>
          <div className="lg:col-start-1 lg:row-start-2">
            <label htmlFor="task-desc" className={LABEL}>Mô tả</label>
            <textarea {...fe.props('description')} value={description} onChange={(e) => { setDescription(e.target.value); fe.touch('description'); }} maxLength={4000} rows={3} className={`${FIELD} resize-y lg:min-h-[12rem]`} />
            <FieldError {...fe.slot('description')} />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:col-start-2 lg:row-start-1">
            <div>
              <label htmlFor="task-due" className={LABEL}>Hạn chót</label>
              <input {...fe.props('dueDate')} type="date" value={dueDate} onChange={(e) => { setDueDate(e.target.value); fe.touch('dueDate'); }} className={FIELD} />
              <FieldError {...fe.slot('dueDate')} />
            </div>
            <div>
              <p className={LABEL}>Ưu tiên</p>
              <div role="radiogroup" aria-label="Ưu tiên" className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-navy-900">
                {PRIORITIES.map((p) => (
                  <button
                    key={p}
                    type="button"
                    role="radio"
                    aria-checked={priority === p}
                    onClick={() => setPriority(p)}
                    className={`rounded-lg py-1.5 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
                      priority === p ? 'bg-white text-slate-800 shadow-sm dark:bg-navy-700 dark:text-white' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
                    }`}
                  >
                    {TASK_PRIORITY_LABEL[p]}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-2 lg:col-start-2 lg:row-span-2 lg:row-start-2">
            <p className={LABEL}>Người được giao {assigneeIds.length > 0 && <span className="text-brand-700 dark:text-brand-400">({assigneeIds.length})</span>}</p>
            {assigneeIds.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {assigneeIds.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => flip(id)}
                    aria-label={`Bỏ ${nameOf(id)}`}
                    className="inline-flex items-center gap-1 rounded-full bg-brand-50 py-1 pl-2.5 pr-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100 dark:bg-brand-500/15 dark:text-brand-200"
                  >
                    {nameOf(id)} <X size={12} />
                  </button>
                ))}
              </div>
            )}
            <label className="relative block">
              <span className="sr-only">Tìm thành viên</span>
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm thành viên" className={`${FIELD} pl-9`} />
            </label>
            <div className="grid max-h-48 gap-1.5 overflow-y-auto sm:grid-cols-2 lg:max-h-[min(40dvh,22rem)] lg:grid-cols-1">
              {shown.map((p) => (
                <label
                  key={p.memberId}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm text-slate-700 transition-colors dark:text-slate-200 ${
                    assigneeIds.includes(p.memberId)
                      ? 'border-brand-300 bg-brand-50 dark:border-brand-500/40 dark:bg-brand-500/10'
                      : 'border-slate-200 dark:border-navy-700'
                  }`}
                >
                  <input type="checkbox" checked={assigneeIds.includes(p.memberId)} onChange={() => flip(p.memberId)} />
                  <span className="truncate">{p.fullName}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-2 lg:col-start-1 lg:row-start-3">
            <p className={LABEL}>Liên kết Sheet, Drive, Doc, Slides, Form</p>
            {links.map((l, i) => (
              <div key={i} className="grid grid-cols-[1fr_auto] gap-2 rounded-xl border border-slate-100 p-2 dark:border-navy-700 sm:grid-cols-[1fr_10rem_auto]">
                <input
                  value={l.url}
                  onChange={(e) => setLink(i, { url: e.target.value })}
                  placeholder="https://docs.google.com/…"
                  aria-label={`Link ${i + 1}`}
                  inputMode="url"
                  className={`${FIELD} col-span-2 sm:col-span-1`}
                />
                <input value={l.title} onChange={(e) => setLink(i, { title: e.target.value })} placeholder="Tên (tuỳ chọn)" aria-label={`Tên liên kết ${i + 1}`} maxLength={120} className={FIELD} />
                <button
                  type="button"
                  onClick={() => setLinks((ls) => ls.filter((_, j) => j !== i))}
                  aria-label={`Xoá liên kết ${i + 1}`}
                  className="rounded-lg px-2.5 text-slate-500 dark:text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
            {links.length < 10 && (
              <button
                type="button"
                onClick={() => setLinks((ls) => [...ls, { url: '', title: '' }])}
                className="-my-1 inline-flex items-center gap-1 py-1 text-sm font-bold text-brand-700 hover:text-brand-700 dark:text-brand-400"
              >
                <Plus size={15} /> Thêm liên kết
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-slate-100 p-5 pt-4 dark:border-navy-700">
          <button onClick={onClose} className="rounded-xl bg-slate-100 min-h-11 py-2 text-sm font-bold text-slate-600 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-200">
            Huỷ
          </button>
          <button
            onClick={() => void submit()}
            disabled={save.isPending}
            className="flex items-center justify-center gap-2 rounded-xl bg-brand-700 min-h-11 py-2 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-60"
          >
            {save.isPending && <Loader2 size={16} className="animate-spin" />} {task ? 'Lưu' : 'Tạo việc'}
          </button>
        </div>
      </div>
    </div>
  );
}
