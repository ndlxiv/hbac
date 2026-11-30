import { ApiError, EVENT_KIND_LABEL, vnNowString, type Audience, type ClubEvent, type EventInput, type EventKind, type EventProjectChoice, type TeamLead } from '@hbac/contract';
import { Loader2, X } from 'lucide-react';
import { useState } from 'react';
import { AudiencePicker, audienceProblem } from '../../components/AudiencePicker';
import { TeamLeadPicker } from '../../components/TeamLeadPicker';
import { useToast } from '../../contexts/toast';
import { useFieldErrors } from '../../hooks/use-field-errors';
import { FieldError, FormError } from '../../components/ui/FieldError';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useSaveEvent } from '../../services/queries';
import * as ui from '../../components/ui/styles';
import { Modal } from '../../components/ui/Modal';
import { EventProjectField } from './EventProjectField';

const FIELD = ui.field;
const LABEL = ui.label;

/** Create an event (event = null) or edit one. */
export function EventEditor({ event, onClose, onSaved }: { event: ClubEvent | null; onClose: () => void; onSaved?: (e: ClubEvent) => void }) {
  const save = useSaveEvent();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  // The server names the input a refusal is about (Plan CN 3); these are the ids the inputs already have.
  const fe = useFieldErrors({ prefix: 'ev', ids: { title: 'ev-title', location: 'ev-location', startsAt: 'ev-start', endsAt: 'ev-end', lateMinutes: 'ev-late', project: 'ev-project' } });
  const [title, setTitle] = useState(event?.title ?? '');
  const [kind, setKind] = useState<EventKind>(event?.kind ?? 'event');
  const [location, setLocation] = useState(event?.location ?? '');
  const [startsAt, setStartsAt] = useState(event?.startsAt ?? vnNowString().slice(0, 14) + '00');
  const [lateMinutes, setLateMinutes] = useState(String(event?.lateMinutes ?? 15));
  const [audience, setAudience] = useState<Audience>(event?.audience ?? { kind: 'all' });
  const [endsAt, setEndsAt] = useState(event?.endsAt ?? '');
  // Plan DI F: a Họp reminds by mail unless told otherwise, the others do not; a choice made by hand stays.
  const [remindByMail, setRemindByMail] = useState(event?.remindByMail ?? (event?.kind ?? 'event') === 'meeting');
  const [remindTouched, setRemindTouched] = useState(event !== null);
  const [lead, setLead] = useState<TeamLead>({ teamId: event?.teamId ?? null, partnerTeamIds: event?.partnerTeamIds ?? [] });

  // undefined leaves the event's project as it is; a choice is sent (Plan DI D).
  const [project, setProject] = useState<EventProjectChoice | undefined>(undefined);

  const submit = async () => {
    fe.clear();
    if (!title.trim()) return fe.fail(new ApiError('Nhập tên sự kiện.', 'title'));
    const problem = audienceProblem(audience);
    if (problem) return fe.fail(new ApiError(problem));
    if (endsAt && endsAt <= startsAt) return fe.fail(new ApiError('Giờ kết thúc phải sau giờ bắt đầu.', 'endsAt'));
    if (project?.mode === 'link' && !project.projectId) return fe.fail(new ApiError('Chọn dự án để gắn, hoặc chọn "Không gắn".', 'project'));
    const data: EventInput = { title, kind, location, startsAt, lateMinutes: Number(lateMinutes), audience, endsAt: endsAt || null, remindByMail, ...lead, ...(project ? { project } : {}) };
    try {
      const saved = await save.mutateAsync({ id: event?.id ?? null, data });
      toast.success(event ? 'Đã lưu sự kiện' : 'Đã tạo sự kiện');
      onSaved?.(saved);
      onClose();
    } catch (e) {
      if (!handleAuthError(e)) fe.fail(e);
    }
  };

  return (
    <Modal open onClose={onClose} size="form" closedBy="closerequest" label={event ? `Sửa ${event.title}` : 'Tạo sự kiện'}>
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 p-5 pb-4 dark:border-navy-700">
          <p className="font-bold text-slate-800 dark:text-slate-100">{event ? 'Sửa sự kiện' : 'Tạo sự kiện'}</p>
          <button onClick={onClose} aria-label="Đóng" className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-700">
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          <FormError id={fe.formErrorId} message={fe.formError} />
          <div>
            <label htmlFor="ev-title" className={LABEL}>Tên sự kiện</label>
            <input {...fe.props('title')} value={title} onChange={(e) => { setTitle(e.target.value); fe.touch('title'); }} maxLength={120} placeholder="Họp toàn CLB" className={FIELD} />
            <FieldError {...fe.slot('title')} />
          </div>
          <div>
            <p className={LABEL}>Loại</p>
            {/* Meetings get their own attendance rate in the members' statistics. */}
            <div role="radiogroup" aria-label="Loại sự kiện" className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-navy-900">
              {(Object.keys(EVENT_KIND_LABEL) as EventKind[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={kind === k}
                  onClick={() => { setKind(k); if (!remindTouched) setRemindByMail(k === 'meeting'); }}
                  className={`min-h-9 rounded-lg px-2 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
                    kind === k ? 'bg-white text-brand-700 shadow-sm dark:bg-navy-700 dark:text-brand-300' : 'text-slate-600 hover:text-slate-800 dark:text-slate-300 dark:hover:text-slate-100'
                  }`}
                >
                  {EVENT_KIND_LABEL[k]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label htmlFor="ev-location" className={LABEL}>Địa điểm</label>
            <input {...fe.props('location')} value={location} onChange={(e) => { setLocation(e.target.value); fe.touch('location'); }} maxLength={120} placeholder="D9-201" className={FIELD} />
            <FieldError {...fe.slot('location')} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="ev-start" className={LABEL}>Bắt đầu (giờ VN)</label>
              <input {...fe.props('startsAt')} type="datetime-local" value={startsAt} onChange={(e) => { setStartsAt(e.target.value); fe.touch('startsAt'); }} className={FIELD} />
              <FieldError {...fe.slot('startsAt')} />
            </div>
            <div>
              <label htmlFor="ev-end" className={LABEL}>Kết thúc (không bắt buộc)</label>
              <input {...fe.props('endsAt')} type="datetime-local" value={endsAt} min={startsAt} onChange={(e) => { setEndsAt(e.target.value); fe.touch('endsAt'); }} className={FIELD} />
              <FieldError {...fe.slot('endsAt')} />
            </div>
            <div>
              <label htmlFor="ev-late" className={LABEL}>Muộn sau (phút)</label>
              <input {...fe.props('lateMinutes')} type="number" inputMode="numeric" min={0} max={240} value={lateMinutes} onChange={(e) => { setLateMinutes(e.target.value); fe.touch('lateMinutes'); }} className={FIELD} />
              <FieldError {...fe.slot('lateMinutes')} />
            </div>
          </div>
          <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm text-slate-700 dark:text-slate-200">
            <input type="checkbox" checked={remindByMail} onChange={(e) => { setRemindByMail(e.target.checked); setRemindTouched(true); }} className="mt-0.5 h-5 w-5 shrink-0 accent-brand-700" />
            <span>
              <span className="font-bold">Gửi mail nhắc trước</span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">Người được mời nhận mail nhắc trước sự kiện, trừ người đã điểm danh. Chạy khi tác vụ nhắc sự kiện đang bật.</span>
            </span>
          </label>
          <AudiencePicker label="Ai phải có mặt" value={audience} onChange={setAudience} />
          <TeamLeadPicker idPrefix="ev" value={lead} onChange={setLead} />
          <div>
            <EventProjectField event={event} value={project} onChange={(v) => { setProject(v); fe.touch('project'); }} />
            <FieldError {...fe.slot('project')} />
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
            {save.isPending && <Loader2 size={16} className="animate-spin" />} {event ? 'Lưu' : 'Tạo'}
          </button>
        </div>
    </Modal>
  );
}
