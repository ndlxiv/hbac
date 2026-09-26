import { friendlyError, vnNowString, type Audience, type ClubEvent, type EventInput } from '@hbac/contract';
import { Loader2, X } from 'lucide-react';
import { useState } from 'react';
import { AudiencePicker, audienceProblem } from '../../components/AudiencePicker';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useSaveEvent } from '../../services/queries';

const FIELD =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-600 dark:bg-navy-900 dark:text-slate-100';
const LABEL = 'mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300';

/** Create an event (event = null) or edit one. */
export function EventEditor({ event, onClose, onSaved }: { event: ClubEvent | null; onClose: () => void; onSaved?: (e: ClubEvent) => void }) {
  const save = useSaveEvent();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const [title, setTitle] = useState(event?.title ?? '');
  const [location, setLocation] = useState(event?.location ?? '');
  const [startsAt, setStartsAt] = useState(event?.startsAt ?? vnNowString().slice(0, 14) + '00');
  const [lateMinutes, setLateMinutes] = useState(String(event?.lateMinutes ?? 15));
  const [audience, setAudience] = useState<Audience>(event?.audience ?? { kind: 'all' });

  const submit = async () => {
    if (!title.trim()) return toast.error('Nhập tên sự kiện');
    const problem = audienceProblem(audience);
    if (problem) return toast.error(problem);
    const data: EventInput = { title, location, startsAt, lateMinutes: Number(lateMinutes), audience };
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
        role="dialog"
        aria-label={event ? `Sửa ${event.title}` : 'Tạo sự kiện'}
        className="modal-in relative flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:bg-navy-800"
      >
        <div className="flex items-center justify-between border-b border-slate-100 p-5 pb-4 dark:border-navy-700">
          <p className="font-bold text-slate-800 dark:text-slate-100">{event ? 'Sửa sự kiện' : 'Tạo sự kiện'}</p>
          <button onClick={onClose} aria-label="Đóng" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-700">
            <X size={18} />
          </button>
        </div>
        <div className="space-y-4 overflow-y-auto p-5">
          <div>
            <label htmlFor="ev-title" className={LABEL}>Tên sự kiện</label>
            <input id="ev-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Họp toàn CLB" className={FIELD} />
          </div>
          <div>
            <label htmlFor="ev-location" className={LABEL}>Địa điểm</label>
            <input id="ev-location" value={location} onChange={(e) => setLocation(e.target.value)} maxLength={120} placeholder="D9-201" className={FIELD} />
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
            <div>
              <label htmlFor="ev-start" className={LABEL}>Bắt đầu (giờ VN)</label>
              <input id="ev-start" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className={FIELD} />
            </div>
            <div>
              <label htmlFor="ev-late" className={LABEL}>Muộn sau (phút)</label>
              <input id="ev-late" type="number" inputMode="numeric" min={0} max={240} value={lateMinutes} onChange={(e) => setLateMinutes(e.target.value)} className={FIELD} />
            </div>
          </div>
          <AudiencePicker label="Ai phải có mặt" value={audience} onChange={setAudience} />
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
            {save.isPending && <Loader2 size={16} className="animate-spin" />} {event ? 'Lưu' : 'Tạo'}
          </button>
        </div>
      </div>
    </div>
  );
}
