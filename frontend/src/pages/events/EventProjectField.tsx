import type { ClubEvent, EventProjectChoice } from '@hbac/contract';
import { useMemo, useState } from 'react';
import { Select } from '../../components/ui/Select';
import * as ui from '../../components/ui/styles';
import { useAuth } from '../../contexts/auth';
import { useTasks } from '../../services/queries';
import { fold } from '../members/directory-filter';
import { linkableProjects } from './event-project';

type Mode = 'none' | 'link' | 'new';
const MODE_LABEL: Record<Mode, string> = { none: 'Không gắn', link: 'Gắn dự án có sẵn', new: 'Tạo dự án mới' };

/**
 * The event's project (Plan DI D): none, one that exists, or a new one made with the event. A linked one shows its name
 * with Đổi and Bỏ gắn (letting go never deletes the project). `value` is what to send; undefined leaves the link as it is.
 * "Tạo dự án mới" is for those holding projects.create only: this form widens nobody's permissions.
 */
export function EventProjectField({ event, value, onChange }: {
  event: ClubEvent | null;
  value: EventProjectChoice | undefined;
  onChange: (v: EventProjectChoice | undefined) => void;
}) {
  const { member, can } = useAuth();
  const { data: board } = useTasks();
  const [changing, setChanging] = useState(false);
  const [q, setQ] = useState('');
  const modes: Mode[] = can('projects.create') ? ['none', 'link', 'new'] : ['none', 'link'];
  const manageAll = can('tasks.manage');
  const choices = useMemo(
    () => linkableProjects(board?.projects ?? [], member?.memberId ?? '', manageAll, event?.id ?? null),
    [board, member, manageAll, event],
  );
  const shown = useMemo(() => {
    const needle = fold(q.trim());
    return needle ? choices.filter((p) => fold(p.name).includes(needle)) : choices;
  }, [choices, q]);

  const linked = event !== null && event.projectId !== null && !changing;
  const mode: Mode = value?.mode ?? 'none';

  if (linked) {
    return (
      <div id="ev-project" data-testid="event-project">
        <p className={ui.label}>Dự án</p>
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3 text-sm dark:bg-navy-900">
          <span className="min-w-0 flex-1 truncate font-semibold text-slate-700 dark:text-slate-200">{event.projectName}</span>
          <button type="button" onClick={() => { setChanging(true); onChange({ mode: 'link' }); }} className="rounded-lg px-2 py-1 text-xs font-bold text-brand-700 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-navy-700">Đổi</button>
          <button type="button" onClick={() => { setChanging(true); onChange({ mode: 'none' }); }} className="rounded-lg px-2 py-1 text-xs font-bold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-navy-700">Bỏ gắn</button>
        </div>
      </div>
    );
  }

  return (
    <div id="ev-project" data-testid="event-project">
      <p className={ui.label}>Dự án</p>
      {event?.projectName && (
        <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
          {mode === 'none' ? `Dự án "${event.projectName}" sẽ được bỏ gắn, không bị xoá.` : `Dự án "${event.projectName}" sẽ được thay.`}
        </p>
      )}
      <div role="radiogroup" aria-label="Dự án của sự kiện" className={`grid gap-1 rounded-xl bg-slate-100 p-1 dark:bg-navy-900 ${modes.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
        {modes.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            onClick={() => onChange({ mode: m })}
            className={`min-h-9 rounded-lg px-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
              mode === m ? 'bg-white text-brand-700 shadow-sm dark:bg-navy-700 dark:text-brand-300' : 'text-slate-600 hover:text-slate-800 dark:text-slate-300 dark:hover:text-slate-100'
            }`}
          >
            {MODE_LABEL[m]}
          </button>
        ))}
      </div>
      {mode === 'link' && (
        <div className="mt-2 space-y-2">
          {choices.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">Chưa có dự án nào để gắn. Cần dự án loại sự kiện, chưa lưu trữ, chưa gắn sự kiện khác và do bạn quản lý.</p>
          ) : (
            <>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm dự án" aria-label="Tìm dự án" className={ui.field} />
              <Select
                aria-label="Dự án để gắn"
                value={value?.projectId ?? ''}
                onChange={(e) => onChange({ mode: 'link', projectId: e.target.value ? Number(e.target.value) : undefined })}
                className={`${ui.fieldBox} w-full pl-3 pr-9`}
              >
                <option value="">Chọn dự án</option>
                {shown.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
            </>
          )}
        </div>
      )}
      {mode === 'new' && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Dự án mới lấy tên, ngày và ban phụ trách của sự kiện, bạn là người quản lý.</p>}
    </div>
  );
}
