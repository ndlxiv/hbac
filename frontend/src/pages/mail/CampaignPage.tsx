import { friendlyError, templateVariables, type CampaignDetail, type CampaignSummary, type MailFormat, type MailStyle } from '@hbac/contract';
import {
  ArrowLeft, CalendarClock, CalendarX, Check, ChevronLeft, ChevronRight, CircleAlert, Copy, Loader2, Pause, Play,
  Pencil, RotateCcw, Send, Trash2, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../contexts/auth';
import { CampaignRecipients } from './CampaignRecipients';
import { useAppData } from '../../services/queries';
import { HtmlBodyEditor, useHtmlOnly, type BodyEditorHandle } from './MailBodyHtml';
import { TemplateEditor } from './TemplatesPanel';
import { campaignChecks, canSend } from './campaign-checks';
import { MoreMenu } from '../../components/ui/MoreMenu';
import { Tabs } from '../../components/ui/Tabs';
import { useMediaQuery } from '../../hooks/use-media-query';
import * as ui from '../../components/ui/styles';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useCampaign, useCampaignAction, useCampaignPreview, useSaveCampaign, useSaveMailTemplate } from '../../services/mail-queries';
import { TONE_CLASS } from './MailPage';
import { campaignBadge, defaultSchedule, isScheduled, leftToSend, retriedMessage, scheduleLabel, sendEstimate } from './campaign-list';
import { useModal } from '../../hooks/use-modal';
import { Spinner } from '../../components/ui/Spinner';


/** A variable chip: a column of the list, inserted as {{Cột}} where the caret is. */
function VarChip({ name, missing, onClick }: { name: string; missing?: boolean; onClick: () => void }) {
  return (
    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onClick} title={missing ? 'Danh sách không có cột này' : 'Chèn vào nội dung'}
      className={`rounded-full px-2 py-0.5 font-mono text-xs ${missing ? 'bg-rose-50 text-rose-700 line-through dark:bg-rose-500/15 dark:text-rose-300' : 'bg-brand-50 text-brand-700 hover:bg-brand-100 dark:bg-brand-500/15 dark:text-brand-300'}`}>
      {`{{${name}}}`}
    </button>
  );
}

/** Sent, failed and waiting as one bar, with what happens next. */
function Progress({ c }: { c: CampaignDetail }) {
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
      {c.sent > 0 && <p className="text-xs text-slate-500 dark:text-slate-400">"Đã gửi" nghĩa là máy chủ mail đã nhận thư. Hệ thống không biết thư có bị trả lại sau đó không.</p>}
    </section>
  );
}

/**
 * The mail one recipient gets, as drawn (Plan BF): on a grey pane, "Người 3/200" with arrows and the
 * width as two tabs, then the mail in a card with who it goes to and its subject. "Gửi thử cho tôi"
 * is in the bar at the bottom and sends the one on screen.
 */
function Preview({ id, recipientId, onPick }: { id: number; recipientId: number | null; onPick: (id: number) => void }) {
  const { data, isFetching } = useCampaignPreview(id, recipientId);
  const [phone, setPhone] = useState(false);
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
        <Tabs label="Khổ xem trước" value={phone ? 'phone' : 'desktop'} onChange={(k) => setPhone(k === 'phone')} className="!inline-flex !w-auto bg-white dark:bg-navy-800"
          items={[{ key: 'desktop', label: 'Máy tính' }, { key: 'phone', label: 'Điện thoại' }]} />
      </div>
      {data ? (
        <div className={`overflow-hidden rounded-2xl border border-slate-100 bg-white transition-opacity dark:border-navy-700 dark:bg-navy-800 ${isFetching ? 'opacity-70' : ''}`}>
          <div className="border-b border-slate-100 px-4 py-3 text-sm dark:border-navy-700">
            {data.from && <p className="min-w-0 break-all"><span className="text-slate-500 dark:text-slate-400">Từ:</span> {data.from}</p>}
            <p className="min-w-0 break-all"><span className="text-slate-500 dark:text-slate-400">Tới:</span> {data.to || '(chưa có người nhận)'}</p>
            <p className="min-w-0"><span className="text-slate-500 dark:text-slate-400">Tiêu đề:</span> <strong>{data.subject}</strong></p>
          </div>
          {/* The mail's own HTML, shown sandboxed: no script runs, links do not navigate this page. */}
          <iframe title="Xem trước mail" sandbox="" srcDoc={/^\s*<(!doctype|html)/i.test(data.html) ? data.html : `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="margin:0;padding:12px;background:#ffffff">${data.html}</body>`}
            className={`mx-auto block h-[70vh] max-h-[640px] bg-white transition-[width] ${phone ? 'w-[375px] max-w-full border-x border-slate-100' : 'w-full'}`} />
        </div>
      ) : (
        <Loader2 size={20} className="mx-auto my-8 animate-spin text-brand-700 dark:text-brand-300" />
      )}
    </section>
  );
}

/** Choosing when a campaign goes out (Plan CA): a day and a time, in Vietnam time whatever the browser's zone. */
function ScheduleDialog({ total, busy, error, onClose, onSubmit }: { total: number; busy: boolean; error: string; onClose: () => void; onSubmit: (at: string) => void }) {
  const dialogRef = useModal<HTMLFormElement>(onClose);
  const [{ day: startDay, time: startTime }] = useState(() => defaultSchedule(Date.now()));
  const [day, setDay] = useState(startDay);
  const [time, setTime] = useState(startTime);
  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center sm:p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/50" onClick={onClose} />
      <form ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="schedule-title" data-testid="schedule-dialog"
        onSubmit={(e) => { e.preventDefault(); onSubmit(`${day}T${time}`); }}
        className="modal-in relative w-full max-w-md space-y-4 rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl dark:bg-navy-800">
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
    </div>
  );
}

function Editor({ c, onActed }: { c: CampaignDetail; onActed: () => void }) {
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const save = useSaveCampaign();
  const action = useCampaignAction();
  // What can be edited: a draft not waiting for its hour. One waiting is locked, so what was checked is what goes.
  const scheduled = isScheduled(c);
  const draft = c.status === 'draft' && !scheduled;
  const { can } = useAuth();
  const left = leftToSend(c);
  const badge = campaignBadge(c);

  const [name, setName] = useState(c.name);
  const [subject, setSubject] = useState(c.subject);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [body, setBody] = useState(c.body);
  const [style] = useState<MailStyle>(c.style);
  // How the body is written (Plan AY): HTML for anything new, Markdown for what was written before.
  const [format, setFormat] = useState<MailFormat>(c.format);
  // A draft still in Markdown (written before Plan AZ) opens written out in HTML; a sent one is only looked at.
  useHtmlOnly(draft ? c.format : 'html', c.body, c.style, (html) => { setBody(html); setFormat('html'); });
  // The club's name, the top bar's text when the campaign names none.
  const clubName = useAppData().data?.settings.configs.find((x) => x.key === 'CLUB_NAME')?.value?.toString() || 'HBAC';
  const [previewId, setPreviewId] = useState<number | null>(null);
  // The same read as the preview pane, for what the question before Gửi quotes.
  const previewed = useCampaignPreview(c.id, previewId);
  // The content a test was last sent for: editing after it asks for a new test.
  const [testedFor, setTestedFor] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const bodyEditor = useRef<BodyEditorHandle>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const lastField = useRef<'subject' | 'body'>('body');

  // Saved a moment after each change while it is a draft; the preview follows.
  const changed = name !== c.name || subject !== c.subject || body !== c.body || format !== c.format || JSON.stringify(style) !== JSON.stringify(c.style);
  const onError = (e: unknown) => { if (!handleAuthError(e)) toast.error(friendlyError(e)); };
  useEffect(() => {
    if (!draft || !changed) return;
    const t = window.setTimeout(() => save.mutate({ id: c.id, data: { name, subject, body, style, format } }, { onError }), 1000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, subject, body, style, format]);
  // Leaving within that second still saves.
  const pending = useRef({ changed, data: { name, subject, body, style, format } });
  pending.current = { changed, data: { name, subject, body, style, format } };
  useEffect(() => () => {
    if (draft && pending.current.changed) save.mutate({ id: c.id, data: pending.current.data });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const used = templateVariables(`${subject}\n${body}`);
  const missing = c.total > 0 ? used.filter((v) => !c.columns.some((col) => col.normalize('NFC') === v)) : [];
  const checks = campaignChecks({ subject, body, total: c.total, used, missing, tested: testedFor === `${subject}\n${body}`, budgetLeft: c.budget.left, format, mailProblem: c.mailProblem, blankCounts: c.blankCounts });

  const insertVariable = (v: string) => {
    const token = `{{${v}}}`;
    if (lastField.current === 'subject' && subjectRef.current) {
      const el = subjectRef.current;
      const s = el.selectionStart ?? subject.length;
      const e = el.selectionEnd ?? s;
      setSubject(subject.slice(0, s) + token + subject.slice(e));
      return;
    }
    // In the mail, where the caret is (Sửa nhanh or the code); without one chosen, say where to press.
    if (!bodyEditor.current?.insert(token)) toast.info('Bấm vào chỗ cần chèn trong mail trước, rồi bấm biến.');
  };
  const saveTemplate = useSaveMailTemplate();
  const [savingBack, setSavingBack] = useState(false);
  const saveToTemplate = async () => {
    if (c.templateId === null || !c.templateName) return;
    if (!(await confirm(`Ghi tiêu đề và nội dung của đợt này vào mẫu "${c.templateName}"? Nội dung cũ của mẫu sẽ được thay; các đợt đã tạo từ mẫu không đổi.`, { title: 'Lưu vào mẫu', confirmText: 'Lưu vào mẫu' }))) return;
    setSavingBack(true);
    try {
      await saveTemplate.mutateAsync({ id: c.templateId, data: { name: c.templateName, subject, body, format: 'html' } });
      toast.success(`Đã lưu vào mẫu "${c.templateName}"`);
    } catch (e) {
      onError(e);
    } finally {
      setSavingBack(false);
    }
  };

  const pick = (id: number) => {
    setPreviewId(id);
    // On a phone the preview is below: bring it into view.
    if (window.matchMedia('(max-width: 1023px)').matches) previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const run = async (kind: 'test' | 'send' | 'retry' | 'pause' | 'duplicate' | 'rest' | 'delete', recipientId?: number | null) => {
    // A copy of a campaign that has gone out mails everyone again: said before it is made (Plan CA).
    if (kind === 'duplicate' && c.sent > 0 && !(await confirm(
      `Bản sao có cả ${c.total} người trong danh sách, gồm ${c.sent} người đã nhận mail này. Gửi bản sao thì họ nhận lần nữa.${left > 0 ? ' Muốn sửa nội dung cho người chưa nhận thì tạm dừng đợt và chọn "Sửa nội dung cho người chưa nhận".' : ''}`,
      { title: 'Nhân bản đợt gửi', confirmText: 'Nhân bản' },
    ))) return;
    if (kind === 'rest' && !(await confirm(
      `Chuyển ${left} người chưa nhận sang một đợt nháp mới để sửa nội dung rồi gửi. Đợt này kết thúc ở đây; ${c.sent} người đã nhận không nhận lại.`,
      { title: 'Sửa nội dung cho người chưa nhận', confirmText: 'Chuyển sang đợt mới' },
    ))) return;
    if (kind === 'send' && !(await confirm(
      scheduled
        ? `Bỏ giờ hẹn và gửi "${subject}" tới ${c.total} người ngay bây giờ?`
        : c.status === 'paused'
        ? `Gửi tiếp cho ${left} người chưa nhận?\n${sendEstimate(left)}`
        : [
          // As the first person will read it, not with {{Họ tên}} still in it.
          `Tiêu đề: ${previewed.data?.subject ?? subject}`,
          previewed.data?.from ? `Từ: ${previewed.data.from}` : '',
          `Tới: ${c.total} người`,
          sendEstimate(c.total),
        ].filter(Boolean).join('\n'),
      { title: scheduled ? 'Gửi ngay' : c.status === 'paused' ? 'Gửi tiếp' : 'Gửi mail', confirmText: scheduled ? 'Gửi ngay' : c.status === 'paused' ? 'Gửi tiếp' : 'Gửi' },
    ))) return;
    if (kind === 'delete' && !(await confirm(`Xoá đợt gửi "${c.name}"?`, { title: 'Xoá đợt gửi', danger: true, confirmText: 'Xoá' }))) return;
    setBusy(kind);
    try {
      if (changed && draft) await save.mutateAsync({ id: c.id, data: { name, subject, body, style, format } });
      const r = await action.mutateAsync({ id: c.id, action: kind, recipientId });
      if (kind === 'delete') return navigate('/mail');
      if (kind === 'duplicate') {
        toast.success('Đã tạo bản sao');
        return navigate(`/mail/${(r as { id: number }).id}`);
      }
      if (kind === 'rest') {
        toast.success(`Đã chuyển ${(r as unknown as { moved: number }).moved} người sang đợt nháp mới`);
        return navigate(`/mail/${(r as { id: number }).id}`);
      }
      if (kind === 'test') {
        setTestedFor(`${subject}\n${body}`);
        return toast.success(`Đã gửi thử tới ${(r as { to: string }).to}`);
      }
      if (kind !== 'pause') onActed();
      if (kind === 'retry') return toast.success(retriedMessage(r as CampaignSummary, c.failed));
      if (kind === 'pause') return toast.success('Đã tạm dừng');
      toast.success(c.status === 'paused' ? 'Đang gửi tiếp' : 'Đang gửi');
    } catch (e) {
      onError(e);
    } finally {
      setBusy(null);
    }
  };

  // When it goes out by itself. What was unsaved is saved first, so what was checked is what goes.
  const [scheduling, setScheduling] = useState(false);
  const [scheduleError, setScheduleError] = useState('');
  const schedule = async (at: string) => {
    setBusy('schedule');
    setScheduleError('');
    try {
      if (changed && draft) await save.mutateAsync({ id: c.id, data: { name, subject, body, style, format } });
      const r = await action.mutateAsync({ id: c.id, action: 'schedule', at });
      setScheduling(false);
      toast.success(`Đã hẹn gửi lúc ${scheduleLabel((r as CampaignSummary).scheduledAt)}`);
    } catch (e) {
      // Said in the dialog, beside the fields it concerns.
      if (!handleAuthError(e)) setScheduleError(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };
  const unschedule = async () => {
    setBusy('unschedule');
    try {
      await action.mutateAsync({ id: c.id, action: 'unschedule' });
      toast.success('Đã huỷ hẹn. Đợt gửi trở lại thành nháp');
    } catch (e) {
      onError(e);
    } finally {
      setBusy(null);
    }
  };

  const ready = canSend(checks);
  const todo = checks.filter((k) => !k.ok && k.blocking);
  const advice = checks.filter((k) => !k.ok && !k.blocking);
  // Desktop: write and preview side by side. A phone: one at a time (Plan AW), as in the article editor.
  const wide = useMediaQuery('(min-width: 1024px)');
  const [pane, setPane] = useState<'edit' | 'preview'>('edit');
  // A step is ticked only once every step before it is too: a numbered row read as an order,
  // and a tick on 2 beside an open 1 looked wrong (UX audit, 17/10/2026).
  const steps = [
    { id: 'step-recipients', label: 'Người nhận', short: 'Người nhận', done: c.total > 0 },
    { id: 'step-content', label: 'Nội dung', short: 'Nội dung', done: Boolean(subject.trim() && body.trim()) },
    { id: 'step-checks', label: 'Kiểm tra và gửi', short: 'Kiểm tra', done: ready },
  ].map((st, i, all) => ({ ...st, done: all.slice(0, i + 1).every((x) => x.done) }));
  const go = (target: string) => {
    if (!wide) setPane('edit');
    requestAnimationFrame(() => document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  const saveState = draft ? (save.isPending ? 'Đang lưu…' : changed ? 'Chưa lưu' : 'Đã lưu') : null;

  const checksCard = draft && (
    <section id="step-checks" className={`${ui.card} scroll-mt-4 space-y-3`} data-testid="campaign-checks">
      <p className={ui.sectionTitle}>Kiểm tra trước khi gửi</p>
      <ul className="grid gap-1.5 sm:grid-cols-2">
        {checks.map((k) => (
          <li key={k.key} className={`flex items-start gap-1.5 text-xs ${k.ok ? 'text-slate-600 dark:text-slate-300' : k.blocking ? 'text-rose-600 dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'}`}>
            {k.ok ? <Check size={14} className="mt-px shrink-0 text-emerald-700 dark:text-emerald-400" /> : <CircleAlert size={14} className="mt-px shrink-0" />} {k.label}
          </li>
        ))}
      </ul>
    </section>
  );

  const quick = (kind: 'send' | 'retry' | 'pause' | 'test' | 'duplicate', label: string, Icon: LucideIcon | null, primary = false, disabled = false) => (
    <button type="button" onClick={() => void run(kind, kind === 'test' ? previewId : undefined)} disabled={busy !== null || disabled}
      className={`${primary ? ui.button.primary : ui.button.secondary} flex-1 sm:flex-none`} data-testid={kind === 'send' ? 'campaign-send' : undefined}>
      {busy === kind ? <Loader2 size={16} className="animate-spin" /> : Icon && <Icon size={16} aria-hidden />} {label}
    </button>
  );

  // The step one is on: the first not done (the last once everything is).
  const firstOpen = steps.findIndex((x) => !x.done);
  const at = firstOpen === -1 ? 3 : firstOpen + 1;
  const templateActions = draft && (
    <>
      {/* Plan AZ: the template this campaign started from takes its changes, after asking. */}
      {c.templateId !== null && c.templateName && (
        <button type="button" onClick={() => void saveToTemplate()} disabled={savingBack || (!subject.trim() && !body.trim())} className={ui.button.secondarySm} data-testid="save-to-template">
          {savingBack && <Loader2 size={15} className="animate-spin" aria-hidden />} Lưu vào mẫu
        </button>
      )}
      {/* Plan AM: this content becomes a template the club starts from next time. */}
      <button type="button" onClick={() => setSavingTemplate(true)} disabled={!subject.trim() && !body.trim()} className="inline-flex min-h-11 items-center rounded-lg px-2.5 text-sm font-bold text-brand-700 hover:bg-brand-50 disabled:opacity-50 sm:min-h-9 dark:text-brand-300 dark:hover:bg-brand-500/10">
        Lưu thành mẫu mới
      </button>
    </>
  );

  return (
    <div className={`${ui.page.work} ${ui.stack}`} data-testid="campaign-page">
      {/* A bar across the top, as drawn (Plan BF): back, the name and where it stands, the steps, ⋯. */}
      <div className="-mx-4 -mt-4 flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 md:-mx-8 md:-mt-6 md:px-6 dark:border-navy-700 dark:bg-navy-800">
        <button type="button" onClick={() => navigate('/mail')} aria-label="Về danh sách" className={ui.iconButton}><ArrowLeft size={18} /></button>
        <div className="min-w-0 flex-1">
          <input value={name} onChange={(e) => setName(e.target.value)} disabled={!draft} aria-label="Tên đợt gửi"
            className="-mx-1 w-full min-w-0 rounded-md bg-transparent px-1 text-base font-bold text-slate-800 outline-none focus:ring-2 focus:ring-brand-600 disabled:opacity-100 dark:text-slate-100 dark:focus:ring-brand-400" />
          <p className="flex flex-wrap items-center gap-x-3 text-xs text-slate-500 dark:text-slate-400">
            {!draft && <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${TONE_CLASS[badge.tone]}`} data-testid="campaign-badge">{badge.label}</span>}
            <span className="tabular-nums">{c.total ? `${c.total} người nhận` : 'Chưa có người nhận'}</span>
            {saveState && <span data-testid="save-state">{saveState}</span>}
          </p>
        </div>
        {draft && (
          <ol className="hidden items-center gap-6 lg:flex" aria-label="Các bước" data-testid="campaign-steps-bar">
            {steps.map((st, i) => {
              const on = i + 1 === at && !st.done;
              return (
                <li key={st.id}>
                  <button type="button" onClick={() => go(st.id)} aria-current={on ? 'step' : undefined}
                    className={`flex items-center gap-2 rounded-lg text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 ${on ? 'font-bold text-brand-700 dark:text-brand-300' : 'font-medium text-slate-600 dark:text-slate-300'}`}>
                    <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${st.done ? 'bg-emerald-700 text-white' : on ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-300'}`}>
                      {st.done ? <Check size={14} aria-hidden /> : i + 1}
                    </span>
                    {st.label}
                  </button>
                </li>
              );
            })}
          </ol>
        )}
        <MoreMenu
          items={[
            { label: 'Nhân bản', icon: Copy, onClick: () => void run('duplicate'), disabled: busy !== null },
            ...(c.status === 'paused' && left > 0 ? [{ label: 'Sửa nội dung cho người chưa nhận', icon: Pencil, onClick: () => void run('rest'), disabled: busy !== null }] : []),
            ...(c.status !== 'sending' ? [{ label: 'Xoá đợt gửi', icon: Trash2, onClick: () => void run('delete'), danger: true, disabled: busy !== null }] : []),
          ]}
        />
      </div>

      {draft && (
        <ol className="grid grid-cols-3 gap-1.5 sm:gap-2 lg:hidden" aria-label="Các bước" data-testid="campaign-steps">
          {steps.map((st, i) => (
            <li key={st.id} className="min-w-0">
              <button type="button" onClick={() => go(st.id)}
                className={`flex w-full min-w-0 items-center gap-1.5 rounded-xl border px-2 py-2 text-left text-xs font-semibold transition-colors sm:gap-2 sm:px-3 sm:text-sm ${st.done ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200' : 'border-slate-200 bg-white text-slate-700 hover:border-brand-300 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-200'}`}>
                <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-xs font-bold sm:h-6 sm:w-6 sm:text-xs ${st.done ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-300'}`}>
                  {st.done ? <Check size={13} /> : i + 1}
                </span>
                <span className="min-w-0 truncate sm:hidden">{st.short}</span>
                <span className="hidden min-w-0 truncate sm:inline">{st.label}</span>
              </button>
            </li>
          ))}
        </ol>
      )}

      {!wide && (
        <Tabs stretch label="Soạn hoặc xem trước" value={pane} onChange={setPane}
          items={[{ key: 'edit', label: draft ? 'Soạn' : c.status === 'draft' ? 'Người nhận' : 'Tiến độ' }, { key: 'preview', label: 'Xem trước' }]} />
      )}

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        {(wide || pane === 'edit') && (
          <div className="min-w-0 space-y-4">
            {c.status !== 'draft' && <Progress c={c} />}

            <CampaignRecipients id="step-recipients" c={c} poll={c.status === 'sending' ? 15_000 : false} previewId={previewId} onPreview={pick} onLoaded={() => setPreviewId(null)} />

            {/* Once it has gone, or waits for its hour, there is nothing to write: the preview shows what it says. */}
            {draft && <section id="step-content" aria-label="Nội dung" className={`${ui.card} scroll-mt-4 space-y-3`}>
              <div>
                <label htmlFor="campaign-subject" className={ui.label}>Tiêu đề mail</label>
                <input id="campaign-subject" ref={subjectRef} value={subject} onChange={(e) => setSubject(e.target.value)} onFocus={() => (lastField.current = 'subject')} className={ui.field} />
              </div>
              {(c.columns.length > 0 || missing.length > 0) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-slate-500 dark:text-slate-400">Bấm để chèn:</span>
                  {c.columns.map((col) => <VarChip key={col} name={col} onClick={() => insertVariable(col)} />)}
                  {missing.map((v) => <VarChip key={v} name={v} missing onClick={() => undefined} />)}
                </div>
              )}
            </section>}

            {draft && <section aria-label="Nội dung mail" className={`${ui.card} space-y-3`}>
              {savingTemplate && <TemplateEditor template={null} initial={{ subject, body, style, format }} onClose={() => setSavingTemplate(false)} />}
              <HtmlBodyEditor ref={bodyEditor} value={body} onChange={setBody} club={clubName} preview={false} onFocus={() => (lastField.current = 'body')} actions={templateActions || undefined} />
            </section>}
            {checksCard}
          </div>
        )}

        {(wide || pane === 'preview') && (
          <div ref={previewRef} className="min-w-0 scroll-mt-4 lg:sticky lg:top-4">
            <Preview id={c.id} recipientId={previewId} onPick={setPreviewId} />
          </div>
        )}
      </div>

      {/* The next step, always in reach (Plan AW): pinned to the bottom of the screen. */}
      <div className="sticky bottom-0 z-20 -mx-4 border-t border-slate-200 bg-white/95 px-4 pb-safe backdrop-blur dark:border-navy-700 dark:bg-navy-900/95 md:-mx-8 md:px-8" data-testid="campaign-bar">
        <div className="flex flex-wrap items-center gap-2 py-3">
          <p className="min-w-0 flex-1 basis-48 text-xs" data-testid="campaign-bar-status">
            {scheduled ? (
              <span className="text-sm font-semibold text-brand-700 dark:text-brand-300">Hẹn gửi lúc {scheduleLabel(c.scheduledAt)} cho {c.total} người</span>
            ) : draft ? (
              todo[0]?.key === 'mail' ? (
                // Nothing on this page fixes it: where to go, or whom to ask.
                <span className="text-sm font-medium text-rose-700 dark:text-rose-300" data-testid="campaign-mail-problem">
                  {todo[0].label}{' '}
                  {can('settings.manage') ? <Link to="/settings?tab=email" className="-my-2 py-2 font-semibold underline">Mở Cài đặt, Email</Link> : 'Nhờ quản trị viên cấu hình.'}
                </span>
              ) : todo.length ? (
                <span className="text-sm text-slate-600 dark:text-slate-300">
                  Còn {todo.length} việc:{' '}
                  <button type="button" onClick={() => go(todo[0]!.key === 'recipients' ? 'step-recipients' : ['subject', 'body', 'variables'].includes(todo[0]!.key) ? 'step-content' : 'step-checks')} className="-my-2 py-2 text-left font-semibold text-brand-700 hover:underline dark:text-brand-300">
                    {todo[0]!.label}
                  </button>
                </span>
              ) : (
                <span className={advice.length ? 'font-semibold text-amber-700 dark:text-amber-400' : 'font-semibold text-emerald-700 dark:text-emerald-400'}>
                  Sẵn sàng gửi{advice.length ? `. ${advice[0]!.label}` : ''}
                </span>
              )
            ) : (
              <span className="text-slate-600 dark:text-slate-300">
                {badge.tone === 'failed'
                  ? `Chưa gửi được mail nào, ${c.failed} lỗi`
                  : <>{c.status === 'sending' ? 'Đang gửi' : c.status === 'paused' ? 'Tạm dừng' : 'Đã gửi'} {c.sent}/{c.total}{c.failed ? `, ${c.failed} lỗi` : ''}</>}
              </span>
            )}
          </p>
          {/* A phone: two buttons a row, the last of an odd count (the send) the whole row, so no label wraps. */}
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto [&>*]:whitespace-nowrap [&>*:last-child:nth-child(odd)]:col-span-2">
            {(draft || scheduled) && quick('test', 'Gửi thử cho tôi', Send, false, Boolean(c.mailProblem))}
            {draft && (
              <button type="button" onClick={() => { setScheduleError(''); setScheduling(true); }} disabled={busy !== null || !ready} className={`${ui.button.secondary} flex-1 sm:flex-none`} data-testid="campaign-schedule">
                <CalendarClock size={16} aria-hidden /> Hẹn giờ
              </button>
            )}
            {draft && quick('send', `Gửi ${c.total ? `${c.total} người` : ''}`, null, true, !ready)}
            {scheduled && (
              <button type="button" onClick={() => void unschedule()} disabled={busy !== null} className={`${ui.button.secondary} flex-1 sm:flex-none`} data-testid="campaign-unschedule">
                {busy === 'unschedule' ? <Loader2 size={16} className="animate-spin" /> : <CalendarX size={16} aria-hidden />} Huỷ hẹn
              </button>
            )}
            {scheduled && quick('send', 'Gửi ngay', null, true, Boolean(c.mailProblem))}
            {c.status === 'sending' && quick('pause', 'Tạm dừng', Pause)}
            {c.status === 'paused' && left > 0 && quick('send', 'Gửi tiếp', Play, true, Boolean(c.mailProblem))}
            {c.failed > 0 && c.status !== 'sending' && quick('retry', `Gửi lại ${c.failed} lỗi`, RotateCcw, c.status === 'done' || left === 0, Boolean(c.mailProblem))}
            {c.status === 'done' && !c.failed && quick('duplicate', 'Nhân bản để gửi đợt mới', Copy)}
          </div>
        </div>
      </div>
      {scheduling && <ScheduleDialog total={c.total} busy={busy === 'schedule'} error={scheduleError} onClose={() => setScheduling(false)} onSubmit={(at) => void schedule(at)} />}
    </div>
  );
}

/** /mail/:campaignId (Plan AB, Plan AD). */
export function CampaignPage() {
  const { campaignId } = useParams<{ campaignId: string }>();
  const id = Number(campaignId);
  // Right after a send the progress is followed closely for a minute, then every 15 s.
  const [fast, setFast] = useState(false);
  useEffect(() => {
    if (!fast) return;
    const t = window.setTimeout(() => setFast(false), 60_000);
    return () => window.clearTimeout(t);
  }, [fast]);
  const { data, isPending, isError } = useCampaign(id, fast);
  if (isPending) return <Spinner area="page" />;
  if (isError || !data) return <p className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">Không tìm thấy đợt gửi.</p>;
  return <Editor key={data.id} c={data} onActed={() => setFast(true)} />;
}
