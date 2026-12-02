import { friendlyError, TASK_PRIORITY_LABEL, type Project, type Task, type TaskInput, type TaskLink, type TaskPriority } from '@hbac/contract';
import { Check, Loader2, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useAppData, useSaveTask } from '../../services/queries';
import { fold } from '../members/directory-filter';
import { PRIORITY_TONE, TaskLinkRow } from './TaskBits';
import * as ui from '../../components/ui/styles';
import { useModal } from '../../hooks/use-modal';

/**
 * Editing a task where it is shown (Plan AT 2), instead of a second dialog on
 * top of the first. Each field saves on its own through the same updateTask the
 * editor used; while one saves the others wait, so two quick edits never send
 * a stale copy of the task over each other.
 */

export type Field = keyof TaskInput;
export type Patch = (field: Field, change: Partial<TaskInput>) => Promise<boolean>;

const PRIORITIES: TaskPriority[] = ['low', 'normal', 'high'];

/** What updateTask takes, from the task as it is now. */
export function inputOf(t: Task): TaskInput {
  return {
    title: t.title,
    description: t.description,
    assigneeIds: t.assignees.map((a) => a.memberId),
    dueDate: t.dueDate,
    dueTime: t.dueTime,
    priority: t.priority,
    links: t.links,
  };
}

export function useTaskPatch(task: Task): { patch: Patch; saving: Field | null } {
  const save = useSaveTask();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const [saving, setSaving] = useState<Field | null>(null);
  const patch: Patch = async (field, change) => {
    if (saving) return false;
    setSaving(field);
    try {
      await save.mutateAsync({ id: task.id, projectId: task.projectId, data: { ...inputOf(task), ...change } });
      return true;
    } catch (e) {
      if (!handleAuthError(e)) toast.error(`Chưa lưu được: ${friendlyError(e)}`);
      return false;
    } finally {
      setSaving(null);
    }
  };
  return { patch, saving };
}

/** A value that turns into its editor when clicked; looks like text until pointed at. */
function Editable({ label, disabled, onOpen, children, className = '' }: {
  label: string;
  disabled?: boolean;
  onOpen: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={disabled}
      aria-label={label}
      className={`group/edit -mx-2 flex min-h-8 w-[calc(100%+1rem)] min-w-0 items-center gap-1.5 rounded-lg px-2 text-left transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 disabled:cursor-wait dark:hover:bg-navy-700/70 ${className}`}
    >
      <span className="flex min-w-0 flex-1 items-center gap-1.5">{children}</span>
      <Pencil size={13} className="shrink-0 text-slate-500 dark:text-slate-400 opacity-0 transition-opacity group-hover/edit:opacity-100 group-focus-visible/edit:opacity-100 [@media(hover:none)]:opacity-100 [@media(pointer:coarse)]:opacity-100" />
    </button>
  );
}

const Saving = () => <Loader2 size={14} className="shrink-0 animate-spin text-brand-700 dark:text-brand-300" aria-label="Đang lưu" />;

/** Save and cancel under a multi-line editor. */
function Buttons({ onSave, onCancel, busy }: { onSave: () => void; onCancel: () => void; busy: boolean }) {
  return (
    <div className="mt-2 flex gap-2">
      <button type="button" onClick={onSave} disabled={busy} className={ui.button.primarySm}>
        {busy ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Lưu
      </button>
      <button type="button" onClick={onCancel} disabled={busy} className={ui.button.secondarySm}>
        Huỷ
      </button>
    </div>
  );
}

/** The title: Enter or leaving the field saves, Esc puts it back. */
export function TitleField({ task, editable, patch, saving }: { task: Task; editable: boolean; patch: Patch; saving: Field | null }) {
  const [draft, setDraft] = useState<string | null>(null);
  const cls = 'break-words text-lg font-bold leading-snug text-slate-800 dark:text-slate-100 lg:text-xl';
  if (!editable) return <h2 className={`mt-1 ${cls}`}>{task.title}</h2>;
  const commit = async () => {
    const title = (draft ?? '').trim();
    if (!title || title === task.title) return setDraft(null);
    if (await patch('title', { title })) setDraft(null);
  };
  if (draft !== null) {
    return (
      <input
        autoFocus
        value={draft}
        maxLength={120}
        aria-label="Tiêu đề việc"
        disabled={saving === 'title'}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => void commit()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) void commit();
          if (e.key === 'Escape') {
            e.stopPropagation();
            // Also keeps the dialog around it open (a native dialog closes on an Esc nobody prevented).
            e.preventDefault();
            setDraft(null);
          }
        }}
        className={`${ui.field} mt-1 font-bold lg:text-lg`}
      />
    );
  }
  return (
    <h2 className="mt-1">
      <Editable label="Sửa tiêu đề" disabled={saving !== null} onOpen={() => setDraft(task.title)} className={cls}>
        {task.title}
        {saving === 'title' && <Saving />}
      </Editable>
    </h2>
  );
}

/** The description: a box with Lưu and Huỷ (Ctrl+Enter saves), since a long text should not save on a stray click. */
export function DescriptionField({ task, editable, patch, saving }: { task: Task; editable: boolean; patch: Patch; saving: Field | null }) {
  const [draft, setDraft] = useState<string | null>(null);
  const empty = <span className="text-slate-500 dark:text-slate-400">{editable ? 'Thêm mô tả…' : 'Chưa có mô tả.'}</span>;
  const text = <span className="whitespace-pre-wrap break-words leading-relaxed">{task.description}</span>;
  const commit = async () => {
    const description = (draft ?? '').trim();
    if (description === task.description) return setDraft(null);
    if (await patch('description', { description })) setDraft(null);
  };
  if (draft !== null) {
    return (
      <div>
        <textarea
          autoFocus
          value={draft}
          maxLength={4000}
          rows={6}
          aria-label="Mô tả"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void commit();
            if (e.key === 'Escape') {
              e.stopPropagation();
              // Also keeps the dialog around it open (a native dialog closes on an Esc nobody prevented).
              e.preventDefault();
              setDraft(null);
            }
          }}
          className={`${ui.field} resize-y text-sm`}
        />
        <Buttons onSave={() => void commit()} onCancel={() => setDraft(null)} busy={saving === 'description'} />
      </div>
    );
  }
  if (!editable) return <p className="text-sm text-slate-700 dark:text-slate-200">{task.description ? text : empty}</p>;
  return (
    <Editable label="Sửa mô tả" disabled={saving !== null} onOpen={() => setDraft(task.description)} className="items-start py-1.5 text-sm text-slate-700 dark:text-slate-200">
      {task.description ? text : empty}
    </Editable>
  );
}

/** Who does it: a list of the project's current members with search, applied with Xong; at least one. */
export function AssigneesField({ task, project, editable, patch, saving, children }: {
  task: Task;
  project: Project | null;
  editable: boolean;
  patch: Patch;
  saving: Field | null;
  children: React.ReactNode;
}) {
  const { data: appData } = useAppData();
  const [chosen, setChosen] = useState<string[] | null>(null);
  const chosenRef = useModal<HTMLDivElement>(() => setChosen(null), chosen !== null);
  const [q, setQ] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const people = useMemo(() => {
    const current = new Set((appData?.members ?? []).filter((m) => m.active && m.status === 'active').map((m) => m.memberId));
    const inProject = (project?.members ?? []).filter((m) => current.has(m.memberId)).map((m) => ({ memberId: m.memberId, fullName: m.fullName }));
    const extra = task.assignees.filter((a) => !inProject.some((m) => m.memberId === a.memberId));
    return [...inProject, ...extra].sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
  }, [appData, project, task.assignees]);
  const shown = useMemo(() => {
    const needle = fold(q.trim());
    const list = needle ? people.filter((p) => fold(p.fullName).includes(needle)) : people;
    // The people on it first, as in the project editor. The order is set when the
    // list opens, not on every tick, so a box never jumps away from the pointer.
    return [...list.filter((p) => chosen?.includes(p.memberId)), ...list.filter((p) => !chosen?.includes(p.memberId))];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the order is set when the list opens, not at each tick (said above)
  }, [people, q, chosen === null]);

  const close = () => {
    setChosen(null);
    setQ('');
  };
  const apply = async () => {
    if (!chosen) return;
    const same = chosen.length === task.assignees.length && chosen.every((id) => task.assignees.some((a) => a.memberId === id));
    if (same || (await patch('assigneeIds', { assigneeIds: chosen }))) close();
  };
  useEffect(() => {
    if (chosen === null) return;
    const away = (e: PointerEvent) => !root.current?.contains(e.target as Node) && void apply();
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  });

  if (!editable) return <>{children}</>;
  return (
    <div ref={root} className="relative min-w-0 flex-1">
      <Editable label="Sửa người được giao" disabled={saving !== null} onOpen={() => setChosen(task.assignees.map((a) => a.memberId))}>
        {children}
        {saving === 'assigneeIds' && <Saving />}
      </Editable>
      {chosen !== null && (
        <div
          ref={chosenRef} role="dialog" aria-modal="true"
          aria-label="Chọn người được giao"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              // Also keeps the dialog around it open (a native dialog closes on an Esc nobody prevented).
              e.preventDefault();
              close();
            }
          }}
          className={`${ui.popover} absolute right-0 top-full z-30 mt-1 w-72 max-w-[calc(100vw-3rem)]`}
        >
          <label className="relative block">
            <span className="sr-only">Tìm thành viên</span>
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm thành viên" className={`${ui.field} pl-9`} />
          </label>
          <ul className="mt-1.5 max-h-64 space-y-0.5 overflow-y-auto">
            {shown.map((p) => (
              <li key={p.memberId}>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-navy-700">
                  <input
                    type="checkbox"
                    checked={chosen.includes(p.memberId)}
                    onChange={() => setChosen((c) => (c ?? []).includes(p.memberId) ? (c ?? []).filter((x) => x !== p.memberId) : [...(c ?? []), p.memberId])}
                  />
                  <span className="truncate">{p.fullName}</span>
                </label>
              </li>
            ))}
            {shown.length === 0 && <li className="px-2.5 py-2 text-sm text-slate-500 dark:text-slate-400">Không tìm thấy</li>}
          </ul>
          <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-1.5 dark:border-navy-700">
            <span className="pl-1 text-xs font-semibold text-slate-500 dark:text-slate-400">Đã chọn {chosen.length}</span>
            <button type="button" onClick={() => void apply()} disabled={saving !== null} className={ui.button.primarySm}>
              {saving === 'assigneeIds' ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Xong
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** The deadline: a date and an optional time that save together when focus leaves them or on Enter; Bỏ hạn clears both. */
export function DueField({ task, editable, patch, saving, children }: { task: Task; editable: boolean; patch: Patch; saving: Field | null; children: React.ReactNode }) {
  const [draft, setDraft] = useState<{ date: string; time: string } | null>(null);
  if (!editable) return <>{children}</>;
  const commit = async (value: { date: string; time: string } | null) => {
    const dueDate = value?.date || null;
    const dueTime = dueDate && value?.time ? value.time : null;
    if (dueDate === task.dueDate && dueTime === task.dueTime) return setDraft(null);
    if (await patch('dueDate', { dueDate, dueTime })) setDraft(null);
  };
  if (draft !== null) {
    const key = (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) void commit(draft);
      if (e.key === 'Escape') {
        e.stopPropagation();
        // Also keeps the dialog around it open (a native dialog closes on an Esc nobody prevented).
        e.preventDefault();
        setDraft(null);
      }
    };
    return (
      <div
        className="flex min-w-0 flex-1 items-center gap-1.5"
        onBlur={(e) => {
          // Moving between the date, the time and Bỏ hạn stays inside; leaving them saves, but never for Bỏ hạn.
          const next = e.relatedTarget as HTMLElement | null;
          if (next && e.currentTarget.contains(next)) return;
          void commit(draft);
        }}
      >
        <input
          autoFocus
          type="date"
          value={draft.date}
          aria-label="Hạn chót"
          disabled={saving !== null}
          onChange={(e) => setDraft({ date: e.target.value, time: e.target.value ? draft.time : '' })}
          onKeyDown={key}
          className={`${ui.fieldBox} min-h-9 w-full min-w-0 px-2 text-sm`}
        />
        <input
          type="time"
          value={draft.time}
          aria-label="Giờ hạn"
          disabled={saving !== null || !draft.date}
          onChange={(e) => setDraft({ ...draft, time: e.target.value })}
          onKeyDown={key}
          className={`${ui.fieldBox} min-h-9 w-28 shrink-0 px-2 text-sm`}
        />
        {task.dueDate && (
          <button
            type="button"
            data-clear-due="1"
            onClick={() => void commit(null)}
            aria-label="Bỏ hạn"
            title="Bỏ hạn"
            className="rounded-lg p-2 text-slate-500 dark:text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
          >
            <X size={15} />
          </button>
        )}
      </div>
    );
  }
  return (
    <Editable label="Sửa hạn chót" disabled={saving !== null} onOpen={() => setDraft({ date: task.dueDate ?? '', time: task.dueTime ?? '' })}>
      {children}
      {saving === 'dueDate' && <Saving />}
    </Editable>
  );
}

/** Priority: three buttons, a press saves. */
export function PriorityField({ task, editable, patch, saving, children }: { task: Task; editable: boolean; patch: Patch; saving: Field | null; children: React.ReactNode }) {
  if (!editable) return <>{children}</>;
  return (
    <div className="flex w-full items-center gap-2">
      <div role="radiogroup" aria-label="Ưu tiên" className="grid flex-1 grid-cols-3 gap-0.5 rounded-lg bg-slate-100 p-0.5 dark:bg-navy-900">
        {PRIORITIES.map((p) => (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={task.priority === p}
            disabled={saving !== null}
            onClick={() => p !== task.priority && void patch('priority', { priority: p })}
            className={`flex items-center justify-center gap-1 rounded-md py-1 text-xs font-bold transition-colors disabled:cursor-wait ${
              task.priority === p
                ? PRIORITY_TONE[p].picked
                : 'text-slate-600 hover:text-slate-800 dark:text-slate-300 dark:hover:text-slate-100'
            }`}
          >
            {TASK_PRIORITY_LABEL[p]}
          </button>
        ))}
      </div>
      {saving === 'priority' && <Saving />}
    </div>
  );
}

/** Links: each removable, and a small form to add one (https only, like the editor). */
export function LinksField({ task, editable, patch, saving }: { task: Task; editable: boolean; patch: Patch; saving: Field | null }) {
  const toast = useToast();
  const [adding, setAdding] = useState<TaskLink | null>(null);
  const add = async () => {
    if (!adding) return;
    const link = { url: adding.url.trim(), title: adding.title.trim() };
    if (!link.url) return setAdding(null);
    if (!link.url.startsWith('https://')) return toast.error('Liên kết phải bắt đầu bằng https://');
    if (await patch('links', { links: [...task.links, link] })) setAdding(null);
  };
  const remove = (i: number) => void patch('links', { links: task.links.filter((_, j) => j !== i) });
  if (!editable && task.links.length === 0) return null;
  return (
    <section>
      <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
        Liên kết {saving === 'links' && <Saving />}
      </h3>
      {task.links.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          {task.links.map((l, i) => (
            <div key={i} className="group/link relative">
              <TaskLinkRow link={l} />
              {editable && (
                <button
                  type="button"
                  onClick={() => remove(i)}
                  disabled={saving !== null}
                  aria-label={`Xoá liên kết ${l.title || l.url}`}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg bg-white/90 p-1.5 text-slate-500 dark:text-slate-400 opacity-0 transition-opacity hover:text-rose-600 focus-visible:opacity-100 group-hover/link:opacity-100 dark:bg-navy-800/90 [@media(hover:none)]:opacity-100 [@media(pointer:coarse)]:opacity-100"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {editable && task.links.length < 10 && (adding ? (
        <div
          className="mt-2 grid gap-2 rounded-xl border border-slate-100 p-2 dark:border-navy-700 sm:grid-cols-[1fr_10rem_auto]"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) void add();
            if (e.key === 'Escape') {
              e.stopPropagation();
              // Also keeps the dialog around it open (a native dialog closes on an Esc nobody prevented).
              e.preventDefault();
              setAdding(null);
            }
          }}
        >
          <input autoFocus value={adding.url} onChange={(e) => setAdding({ ...adding, url: e.target.value })} placeholder="https://docs.google.com/…" aria-label="Link" inputMode="url" className={ui.field} />
          <input value={adding.title} onChange={(e) => setAdding({ ...adding, title: e.target.value })} placeholder="Tên (tuỳ chọn)" aria-label="Tên liên kết" maxLength={120} className={ui.field} />
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => void add()} disabled={saving !== null} className={ui.button.primarySm}>
              {saving === 'links' ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Thêm
            </button>
            <button type="button" onClick={() => setAdding(null)} aria-label="Huỷ thêm liên kết" className={ui.button.secondarySm}>
              <X size={15} />
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAdding({ url: '', title: '' })}
          disabled={saving !== null}
          className="-my-1 mt-1 inline-flex items-center gap-1 py-1 text-sm font-bold text-brand-700 hover:text-brand-700 disabled:opacity-50 dark:text-brand-400"
        >
          <Plus size={15} /> Thêm liên kết
        </button>
      ))}
    </section>
  );
}
