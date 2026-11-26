import type { CampaignDetail } from '@hbac/contract';
import { CalendarClock, ChevronLeft, ChevronRight, Loader2, Maximize2, X } from 'lucide-react';
import { useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { Tabs } from '../../components/ui/Tabs';
import * as ui from '../../components/ui/styles';
import { useCampaignPreview } from '../../services/mail-queries';
import { defaultSchedule } from './campaign-list';
import { MailFrame } from './MailFrame';

/**
 * The pieces of a campaign's page (Plan CC: CampaignPage.tsx held them all in 549 lines): a variable chip, the
 * progress, the preview of one recipient's mail, and the dialog that sets when it goes.
 */

/** A variable chip: a column of the list, inserted as {{Cột}} where the caret is. */
export function VarChip({ name, missing, onClick }: { name: string; missing?: boolean; onClick: () => void }) {
  return (
    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onClick} title={missing ? 'Danh sách không có cột này' : 'Chèn vào nội dung'}
      className={`rounded-full px-2 py-0.5 font-mono text-xs ${missing ? 'bg-rose-50 text-rose-700 line-through dark:bg-rose-500/15 dark:text-rose-300' : 'bg-brand-50 text-brand-700 hover:bg-brand-100 dark:bg-brand-500/15 dark:text-brand-300'}`}>
      {`{{${name}}}`}
    </button>
  );
}

/** Sent, failed and waiting as one bar, with what happens next. */
export function Progress({ c }: { c: CampaignDetail }) {
  const pct = (n: number) => (c.total ? `${(n / c.total) * 100}%` : '0%');
  return (
    <section className={`${ui.card} space-y-3`} data-testid="campaign-progress">
      <div className="flex items-center justify-between gap-2">
        <p className={ui.sectionTitle}>Tiến độ</p>
        {c.status === 'sending' && <Loader2 size={14} className="animate-spin text-brand-700 dark:text-brand-300" aria-label="Đang gửi" />}
      </div>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-navy-700" role="progressbar" aria-label="Tiến độ gửi" aria-valuemin={0} aria-valuemax={c.total} aria-valuenow={c.sent}>
        <div className="h-full bg-brand-500 transition-[width] duration-500" style={{ width: pct(c.sent) }} />
        <div className="h-full bg-rose-400 transition-[width] duration-500" style={{ width: pct(c.failed) }} />
      </div>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Đã gửi <strong>{c.sent}</strong>/{c.total}
        {c.failed ? <>, <span className="text-rose-600 dark:text-rose-400">{c.failed} lỗi</span></> : null}
        {c.status === 'sending' && c.pending ? `. ${c.pending} người còn lại tự gửi mỗi 5 phút` : ''}
      </p>
      {c.pausedReason && <p className="text-xs text-amber-700 dark:text-amber-400">{c.pausedReason}</p>}
      {/* Nothing here hears back from the reader's mail server. */}
      {c.sent > 0 && <p className="text-xs text-slate-500 dark:text-slate-400">Đã gửi là máy chủ mail đã nhận thư.</p>}
    </section>
  );
}

/**
 * The mail one recipient gets, as drawn (Plan BF): on a grey pane, "Người 3/200" with arrows and the
 * width as two tabs, then the mail in a card with who it goes to and its subject. "Gửi thử cho tôi"
 * is in the bar at the bottom and sends the one on screen.
 */
export function Preview({ id, recipientId, onPick }: { id: number; recipientId: number | null; onPick: (id: number) => void }) {
  const { data, isFetching } = useCampaignPreview(id, recipientId);
  const [phone, setPhone] = useState(false);
  const [full, setFull] = useState(false);
  return (
    <section aria-label="Xem trước" className="space-y-3 rounded-2xl bg-slate-100 p-4 dark:bg-navy-900" data-testid="campaign-preview">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {data && data.total > 1 ? (
            <>
              <button type="button" onClick={() => data.prevId && onPick(data.prevId)} disabled={!data.prevId} aria-label="Người trước" className={ui.iconButton}><ChevronLeft size={16} /></button>
              <span className="text-sm font-semibold tabular-nums text-slate-700 dark:text-slate-200" data-testid="preview-position">Người {data.position}/{data.total}</span>
              <button type="button" onClick={() => data.nextId && onPick(data.nextId)} disabled={!data.nextId} aria-label="Người sau" className={ui.iconButton}><ChevronRight size={16} /></button>
            </>
          ) : (
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">Xem trước</span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
        {data && !phone && (
          <button type="button" onClick={() => setFull(true)} className={ui.button.secondarySm}>
            <Maximize2 size={14} aria-hidden /> Xem cỡ thật
          </button>
        )}
        <Tabs label="Khổ xem trước" value={phone ? 'phone' : 'desktop'} onChange={(k) => setPhone(k === 'phone')} className="!inline-flex !w-auto bg-white dark:bg-navy-800"
          items={[{ key: 'desktop', label: 'Máy tính' }, { key: 'phone', label: 'Điện thoại' }]} />
        </div>
      </div>
      {full && data && (
        <Modal open onClose={() => setFull(false)} labelledBy="preview-full-title" className="max-w-[min(1080px,calc(100vw-2rem))]" testId="preview-full">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3 dark:border-navy-700">
            <h2 id="preview-full-title" className="min-w-0 truncate text-sm font-bold text-slate-800 dark:text-slate-100">{data.subject}</h2>
            <button type="button" onClick={() => setFull(false)} aria-label="Đóng" className={ui.iconButton}><X size={18} aria-hidden /></button>
          </div>
          <div className="max-h-[80vh] overflow-auto bg-slate-100 dark:bg-navy-900">
            <MailFrame title="Mail cỡ thật" html={data.html} />
          </div>
        </Modal>
      )}
      {data ? (
        <div className={`overflow-hidden rounded-2xl border border-slate-100 bg-white transition-opacity dark:border-navy-700 dark:bg-navy-800 ${isFetching ? 'opacity-70' : ''}`}>
          <div className="border-b border-slate-100 px-4 py-3 text-sm dark:border-navy-700">
            {data.from && <p className="min-w-0 break-all"><span className="text-slate-500 dark:text-slate-400">Từ:</span> {data.from}</p>}
            {data.replyTo && <p className="min-w-0 break-all"><span className="text-slate-500 dark:text-slate-400">Trả lời tới:</span> {data.replyTo}</p>}
            <p className="min-w-0 break-all"><span className="text-slate-500 dark:text-slate-400">Tới:</span> {data.to || '(chưa có người nhận)'}</p>
            <p className="min-w-0"><span className="text-slate-500 dark:text-slate-400">Tiêu đề:</span> <strong>{data.subject}</strong></p>
          </div>
          {/* The mail as a computer's client draws it (1024 px), shrunk to the column, or at a phone's width (Plan CG 6). */}
          <MailFrame title="Xem trước mail" html={data.html} phone={phone} testId="campaign-preview-frame" />
        </div>
      ) : (
        <Loader2 size={20} className="mx-auto my-8 animate-spin text-brand-700 dark:text-brand-300" />
      )}
    </section>
  );
}

/** Choosing when a campaign goes out (Plan CA): a day and a time, in Vietnam time whatever the browser's zone. */
export function ScheduleDialog({ total, busy, error, onClose, onSubmit }: { total: number; busy: boolean; error: string; onClose: () => void; onSubmit: (at: string) => void }) {
  const [{ day: startDay, time: startTime }] = useState(() => defaultSchedule(Date.now()));
  const [day, setDay] = useState(startDay);
  const [time, setTime] = useState(startTime);
  return (
    <Modal open onClose={onClose} labelledBy="schedule-title" className="max-w-md max-sm:mb-0 max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none">
      <form data-testid="schedule-dialog"
        onSubmit={(e) => { e.preventDefault(); onSubmit(`${day}T${time}`); }}
        className="space-y-4 p-5">
        <h2 id="schedule-title" className="text-base font-bold text-slate-800 dark:text-slate-100">Hẹn giờ gửi</h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {total} người sẽ nhận mail vào giờ đã chọn (giờ Việt Nam), trễ nhiều nhất khoảng 5 phút. Trong lúc chờ, muốn sửa nội dung hay danh sách thì huỷ hẹn trước.
        </p>
        <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-3">
          <div>
            <label htmlFor="schedule-day" className={ui.label}>Ngày</label>
            <input id="schedule-day" type="date" required value={day} onChange={(e) => setDay(e.target.value)} data-autofocus className={ui.field} />
          </div>
          <div>
            <label htmlFor="schedule-time" className={ui.label}>Giờ</label>
            <input id="schedule-time" type="time" required step={300} value={time} onChange={(e) => setTime(e.target.value)} className={ui.field} />
          </div>
        </div>
        {error && <p role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-300">{error}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className={`${ui.button.secondary} flex-1`}>Huỷ</button>
          <button type="submit" disabled={busy} className={`${ui.button.primary} flex-1`}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <CalendarClock size={16} aria-hidden />} Hẹn giờ gửi
          </button>
        </div>
      </form>
    </Modal>
  );
}
