import { EVENT_KIND_LABEL, friendlyError, vnNowString, type Audience, type ClubEvent, type EventInput, type EventKind, type TeamLead } from '@hbac/contract';
import { Loader2, X } from 'lucide-react';
import { useState } from 'react';
import { AudiencePicker, audienceProblem } from '../../components/AudiencePicker';
import { TeamLeadPicker } from '../../components/TeamLeadPicker';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useSaveEvent } from '../../services/queries';
import * as ui from '../../components/ui/styles';
import { useModal } from '../../hooks/use-modal';

const FIELD = ui.field;
const LABEL = ui.label;

/** Create an event (event = null) or edit one. */
export function EventEditor({ event, onClose, onSaved }: { event: ClubEvent | null; onClose: () => void; onSaved?: (e: ClubEvent) => void }) {
  const dialogRef = useModal<HTMLDivElement>(onClose);
  const save = useSaveEvent();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const [title, setTitle] = useState(event?.title ?? '');
  const [kind, setKind] = useState<EventKind>(event?.kind ?? 'event');
  const [location, setLocation] = useState(event?.location ?? '');
  const [startsAt, setStartsAt] = useState(event?.startsAt ?? vnNowString().slice(0, 14) + '00');
  const [lateMinutes, setLateMinutes] = useState(String(event?.lateMinutes ?? 15));
  const [audience, setAudience] = useState<Audience>(event?.audience ?? { kind: 'all' });
  const [endsAt, setEndsAt] = useState(event?.endsAt ?? '');
  const [lead, setLead] = useState<TeamLead>({ teamId: event?.teamId ?? null, partnerTeamIds: event?.partnerTeamIds ?? [] });

  const submit = async () => {
    if (!title.trim()) return toast.error('Nhập tên sự kiện');
    const problem = audienceProblem(audience);
    if (problem) return toast.error(problem);
    if (endsAt && endsAt <= startsAt) return toast.error('Giờ kết thúc phải sau giờ bắt đầu');
    const data: EventInput = { title, kind, location, startsAt, lateMinutes: Number(lateMinutes), audience, endsAt: endsAt || null, ...lead };
    try {
      const saved = await save.mutateAsync({ id: event?.id ?? null, data });
      toast.success(event ? 'Đã lưu sự kiện' : 'Đã tạo sự kiện');
      onSaved?.(saved);
      onClose();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center sm:items-center sm:p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm" onClick={onClose} />
      <div
        ref={dialogRef} role="dialog" aria-modal="true"
        aria-label={event ? `Sửa ${event.title}` : 'Tạo sự kiện'}
        className="modal-in relative flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:bg-navy-800"
      >
        <div className="flex items-center justify-between border-b border-slate-100 p-5 pb-4 dark:border-navy-700">
          <p className="font-bold text-slate-800 dark:text-slate-100">{event ? 'Sửa sự kiện' : 'Tạo sự kiện'}</p>
          <button onClick={onClose} aria-label="Đóng" className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-700">
            <X size={18} />
          </button>
        </div>
        <div className="space-y-4 overflow-y-auto p-5">
          <div>
            <label htmlFor="ev-title" className={LABEL}>Tên sự kiện</label>
            <input id="ev-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Họp toàn CLB" className={FIELD} />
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
                  onClick={() => setKind(k)}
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
            <input id="ev-location" value={location} onChange={(e) => setLocation(e.target.value)} maxLength={120} placeholder="D9-201" className={FIELD} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="ev-start" className={LABEL}>Bắt đầu (giờ VN)</label>
              <input id="ev-start" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className={FIELD} />
            </div>
            <div>
              <label htmlFor="ev-end" className={LABEL}>Kết thúc (không bắt buộc)</label>
              <input id="ev-end" type="datetime-local" value={endsAt} min={startsAt} onChange={(e) => setEndsAt(e.target.value)} className={FIELD} />
            </div>
            <div>
              <label htmlFor="ev-late" className={LABEL}>Muộn sau (phút)</label>
              <input id="ev-late" type="number" inputMode="numeric" min={0} max={240} value={lateMinutes} onChange={(e) => setLateMinutes(e.target.value)} className={FIELD} />
            </div>
          </div>
          <AudiencePicker label="Ai phải có mặt" value={audience} onChange={setAudience} />
          <TeamLeadPicker idPrefix="ev" value={lead} onChange={setLead} />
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
            {save.isPending && <Loader2 size={16} className="animate-spin" />} {event ? 'Lưu' : 'Tạo'}
          </button>
        </div>
      </div>
    </div>
  );
}
