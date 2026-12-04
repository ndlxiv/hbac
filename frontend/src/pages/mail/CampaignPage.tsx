import { friendlyError, templateVariables, type CampaignDetail, type CampaignSummary, type MailFormat, type MailStyle, type MailSender } from '@hbac/contract';
import { useTempGrants } from '../../services/queries';
import { Preview, Progress, ScheduleDialog, VarChip } from './CampaignParts';
import { ArrowLeft, CalendarClock, CalendarX, Check, ChevronLeft, ChevronRight, CircleAlert, Copy, Eye, EyeOff, Loader2, Pause, Play, Pencil, RotateCcw, Send, Trash2, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAccountDialog } from '../../hooks/use-account-dialog';
import { SETTINGS_LINKS } from '../settings/account-dialog';
import { useAuth } from '../../contexts/auth';
import { CampaignRecipients } from './CampaignRecipients';
import { HtmlBodyEditor, useHtmlOnly, type BodyEditorHandle } from './MailBodyHtml';
import { TemplateEditor } from './TemplatesPanel';
import { TemplateCards, useTemplateChoices, type TemplateChoice } from './TemplateCards';
import { campaignChecks, canSend } from './campaign-checks';
import { CAMPAIGN_STEPS, LAST_STEP, currentStep, reachable, stepFromParam, stepProblem } from './campaign-steps';
import { MoreMenu } from '../../components/ui/MoreMenu';
import { Tabs } from '../../components/ui/Tabs';
import { useMediaQuery } from '../../hooks/use-media-query';
import * as ui from '../../components/ui/styles';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useFieldErrors } from '../../hooks/use-field-errors';
import { FieldError, FormError } from '../../components/ui/FieldError';
import { useCampaign, useCampaignAction, useCampaignPreview, useCampaignPump, useSaveCampaign, useSaveMailTemplate } from '../../services/mail-queries';
import { SenderCard } from './SenderCard';
import { TONE_CLASS } from './MailPage';
import { campaignBadge, isScheduled, leftToSend, retriedMessage, scheduleLabel, sendEstimate } from './campaign-list';
import { Spinner } from '../../components/ui/Spinner';

/**
 * A campaign's page. A draft is written one step at a time (Plan CE C): Mẫu, Người nhận, Nội dung, Xem lại, Gửi,
 * each its own screen, the step in the address (`?step=3`) so Back goes back a step, Quay lại and Tiếp in the bar
 * at the bottom, a step whose earlier ones are not done never shown. Once it has gone (or waits for its hour) the
 * page is its progress: the bar, the recipients and what they were sent.
 */
function Editor({ c, onActed }: { c: CampaignDetail; onActed: () => void }) {
  const settingsDialog = useAccountDialog();
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const save = useSaveCampaign();
  const action = useCampaignAction();
  // What can be edited: a draft not waiting for its hour. One waiting is locked, so what was checked is what goes.
  const scheduled = isScheduled(c);
  // Plan CL 5: a draft waiting for an approver is locked like one set for later: what is approved is what goes.
  const waiting = c.status === 'draft' && c.approval?.state === 'requested';
  const draft = c.status === 'draft' && !scheduled && !waiting;
  // Sends on, round after round, while this screen shows it (Plan CI).
  useCampaignPump(c.id, c.status === 'sending');
  const { can, member } = useAuth();
  const left = leftToSend(c);
  const badge = campaignBadge(c);
  // Plan DG B: mail.campaigns does everything and approves; mail.draft writes its own and always asks (it cannot send);
  // someone else's sent campaign is read only, without its recipients.
  const full = can('mail.campaigns');
  const writer = full || can('mail.draft');
  const mine = c.createdById === member?.memberId;
  const approver = full;
  // One campaign lent for a while (Plan DG C): its writer sends their own without approval.
  const lent = useTempGrants().data?.mine.some((g) => g.kind === 'campaign' && g.state === 'open' && (g.objectId === null || g.objectId === c.id)) ?? false;
  const mustAsk = !full && !(lent && mine);
  const hide = async (hidden: boolean) => {
    setBusy('hide');
    try {
      await action.mutateAsync({ id: c.id, action: hidden ? 'hide' : 'show' });
      toast.success(hidden ? 'Đã ẩn khỏi thành viên' : 'Thành viên lại thấy đợt gửi này');
    } catch (e) {
      onError(e);
    } finally {
      setBusy(null);
    }
  };
  const decide = async (kind: 'request' | 'withdraw' | 'approve' | 'reject') => {
    let note = '';
    if (kind === 'reject') {
      const why = await confirm('Ghi lý do để người soạn biết cần sửa gì.', { title: 'Từ chối đợt gửi', withInput: true, inputLabel: 'Lý do từ chối', inputRequired: true, confirmText: 'Từ chối', danger: true });
      if (why === null || why === undefined || why === false) return;
      note = String(why).trim();
      if (!note) return toast.error('Ghi lý do từ chối để người soạn biết sửa gì.');
    }
    if (kind === 'approve' && !(await confirm(`Duyệt và gửi tới ${c.total} người${c.scheduledAt ? ` vào giờ đã hẹn` : ' ngay bây giờ'}?`, { title: 'Duyệt đợt gửi', confirmText: 'Duyệt và gửi' }))) return;
    setBusy(kind);
    try {
      if (kind === 'request' && changed && draft) await save.mutateAsync({ id: c.id, data: { name, subject, body, style, format } });
      await action.mutateAsync({ id: c.id, action: kind, note });
      if (kind === 'approve') onActed();
      toast.success(kind === 'request' ? 'Đã gửi duyệt. Người duyệt được báo ngay.' : kind === 'withdraw' ? 'Đã rút yêu cầu duyệt. Đợt gửi sửa được như cũ.' : kind === 'approve' ? 'Đã duyệt. Mail đang được gửi đi.' : 'Đã từ chối và báo người soạn.');
    } catch (e) {
      onError(e);
    } finally {
      setBusy(null);
    }
  };

  const [name, setName] = useState(c.name);
  const [subject, setSubject] = useState(c.subject);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [body, setBody] = useState(c.body);
  const [style, setStyle] = useState<MailStyle>(c.style);
  // Who it is from and how it ends (Plan CG 5).
  const [sender, setSender] = useState<MailSender>(c.sender);
  // How the body is written (Plan AY): HTML for anything new, Markdown for what was written before.
  const [format, setFormat] = useState<MailFormat>(c.format);
  // A draft still in Markdown (written before Plan AZ) opens written out in HTML; a sent one is only looked at.
  useHtmlOnly(draft ? c.format : 'html', c.body, c.style, (html) => { setBody(html); setFormat('html'); });
  const templates = useTemplateChoices();
  const [templateKey, setTemplateKey] = useState<number | 'blank'>(c.templateId ?? 'blank');
  const [previewId, setPreviewId] = useState<number | null>(null);
  // The same read as the preview pane, for what the question before Gửi quotes.
  const previewed = useCampaignPreview(c.id, previewId);
  // The content a test was last sent for: editing after it asks for a new test.
  const [testedFor, setTestedFor] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const bodyEditor = useRef<BodyEditorHandle>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const lastField = useRef<'subject' | 'body'>('body');

  // Saved a moment after each change while it is a draft.
  const changed = name !== c.name || subject !== c.subject || body !== c.body || format !== c.format || JSON.stringify(style) !== JSON.stringify(c.style) || JSON.stringify(sender) !== JSON.stringify(c.sender);
  // The save that follows each edit names the input it refused (Plan CN 3); it stays until the next edit.
  const fe = useFieldErrors({ ids: { name: 'campaign-name-edit', subject: 'campaign-subject' } });
  const onError = (e: unknown) => { if (!handleAuthError(e)) fe.fail(e); };
  useEffect(() => {
    if (!draft || !changed) return;
    fe.clear();
    const t = window.setTimeout(() => save.mutate({ id: c.id, data: { name, subject, body, style, format, sender } }, { onError }), 1000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, subject, body, style, format, sender]);
  // Leaving within that second still saves.
  const pending = useRef({ changed, data: { name, subject, body, style, format, sender } });
  pending.current = { changed, data: { name, subject, body, style, format, sender } };
  useEffect(() => () => {
    if (draft && pending.current.changed) save.mutate({ id: c.id, data: pending.current.data });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const used = templateVariables(`${subject}\n${body}`);
  const missing = c.total > 0 ? used.filter((v) => !c.columns.some((col) => col.normalize('NFC') === v)) : [];
  const checks = campaignChecks({ subject, body, total: c.total, used, missing, tested: testedFor === `${subject}\n${body}`, budgetLeft: sender.account ? (c.budget.accounts?.find((a) => a.account === sender.account)?.left ?? c.budget.left) : c.budget.left, format, mailProblem: c.mailProblem, blankCounts: c.blankCounts,
    freeAt: (c.budget.accounts ?? []).filter((a) => a.freeAt && (!sender.account || a.account === sender.account)).map((a) => a.freeAt!).sort()[0] ?? null, reasonOff: !sender.reasonEnabled });
  const ready = canSend(checks);
  const todo = checks.filter((k) => !k.ok && k.blocking);
  const advice = checks.filter((k) => !k.ok && !k.blocking);

  // ---- The step, from the address -------------------------------------------------------------------------
  const [params, setParams] = useSearchParams();
  const stepInput = { name, total: c.total, subject, body, missing };
  const step = draft ? currentStep(stepFromParam(params.get('step')), stepInput) : 0;
  // An address naming a step that cannot be shown yet is put right, without a step in the history.
  useEffect(() => {
    if (!draft || params.get('step') === String(step)) return;
    setParams((prev) => { const q = new URLSearchParams(prev); q.set('step', String(step)); return q; }, { replace: true });
  }, [draft, step]); // eslint-disable-line react-hooks/exhaustive-deps
  // Each step is a step in the history, so Back goes back one.
  const goStep = (n: number) => setParams((prev) => { const q = new URLSearchParams(prev); q.set('step', String(n)); return q; });
  // A step that opens takes the focus (its title) and starts at the top.
  const stepTitle = useRef<HTMLHeadingElement>(null);
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    document.getElementById('main')?.scrollTo({ top: 0 });
    stepTitle.current?.focus({ preventScroll: true });
  }, [step]);
  const problem = draft ? stepProblem(step, stepInput) : null;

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
    if (!bodyEditor.current?.insert(token)) toast.info('Bấm vào chỗ cần chèn trong mail trước.');
  };

  // Started again from another template, on the Mẫu step: what was written is replaced, after asking.
  const switchTemplate = async (t: TemplateChoice) => {
    if (t.key === templateKey) return;
    const current = templates.choices.find((x) => x.key === templateKey);
    const edited = !current || subject !== current.subject || body !== current.body;
    if (edited && !(await confirm(`Thay tiêu đề và nội dung bằng mẫu "${t.name}"? Những gì đã viết trong đợt này sẽ mất.`, { title: 'Đổi mẫu', confirmText: 'Đổi mẫu' }))) return;
    setBusy('template');
    try {
      const data = { name, subject: t.subject, body: t.body, style: t.style ?? style, format: t.format, templateId: t.templateId, sender: t.sender ?? sender };
      await save.mutateAsync({ id: c.id, data });
      if (t.sender) setSender(t.sender);
      setSubject(t.subject);
      setBody(t.body);
      setFormat(t.format);
      if (t.style) setStyle(t.style);
      setTemplateKey(t.key);
      toast.success(`Đã chuyển sang mẫu "${t.name}"`);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(null);
    }
  };

  const saveTemplate = useSaveMailTemplate();
  const [savingBack, setSavingBack] = useState(false);
  const saveToTemplate = async () => {
    if (c.templateId === null || !c.templateName) return;
    if (!(await confirm(`Ghi tiêu đề và nội dung của đợt này vào mẫu "${c.templateName}"? Nội dung cũ của mẫu sẽ được thay; các đợt đã tạo từ mẫu không đổi.`, { title: 'Lưu vào mẫu', confirmText: 'Lưu vào mẫu' }))) return;
    setSavingBack(true);
    try {
      await saveTemplate.mutateAsync({ id: c.templateId, data: { name: c.templateName, subject, body, format: 'html', sender } });
      toast.success(`Đã lưu vào mẫu "${c.templateName}"`);
    } catch (e) {
      onError(e);
    } finally {
      setSavingBack(false);
    }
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
        return navigate(`/mail/${(r as { publicId: string }).publicId}`);
      }
      if (kind === 'rest') {
        toast.success(`Đã chuyển ${(r as unknown as { moved: number }).moved} người sang đợt nháp mới`);
        return navigate(`/mail/${(r as { publicId: string }).publicId}`);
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

  // A phone, once it has gone: progress or the mail, one at a time.
  const wide = useMediaQuery('(min-width: 1024px)');
  const [pane, setPane] = useState<'edit' | 'preview'>('edit');
  const saveState = draft ? (save.isPending ? 'Đang lưu…' : changed ? 'Chưa lưu' : 'Đã lưu') : null;

  const quick = (kind: 'send' | 'retry' | 'pause' | 'test' | 'duplicate', label: string, Icon: LucideIcon | null, primary = false, disabled = false) => (
    <button type="button" onClick={() => void run(kind, kind === 'test' ? previewId : undefined)} disabled={busy !== null || disabled}
      className={`${primary ? ui.button.primary : ui.button.secondary} flex-1 sm:flex-none`} data-testid={kind === 'send' ? 'campaign-send' : kind === 'test' ? 'campaign-test' : undefined}>
      {busy === kind ? <Loader2 size={16} className="animate-spin" /> : Icon && <Icon size={16} aria-hidden />} {label}
    </button>
  );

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

  const stepMeta = CAMPAIGN_STEPS.find((s) => s.n === step);
  const title = (text: string, line?: string) => (
    <div className="mb-4">
      <p className="hidden text-xs font-semibold text-brand-700 xl:block dark:text-brand-300">Bước {step}/{LAST_STEP}</p>
      <h2 ref={stepTitle} tabIndex={-1} className="text-lg font-bold text-slate-800 outline-none dark:text-slate-100" data-testid="campaign-step-title">{text}</h2>
      {line && <p className="text-sm text-slate-500 dark:text-slate-400">{line}</p>}
    </div>
  );

  return (
    // A column at least the screen tall, so the bar sits at its foot even when a step is short.
    <div className={`${ui.page.work} ${ui.stack} flex min-h-[calc(100dvh-6rem)] flex-col md:min-h-[calc(100dvh-7rem)]`} data-testid="campaign-page">
      {c.approval && c.status === 'draft' && <ApprovalNote approval={c.approval} approver={approver} />}
      {/* A bar across the top: back, the name and where it stands, the steps, ⋯. */}
      <div className="-mx-4 -mt-4 flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 md:-mx-8 md:-mt-6 md:px-6 dark:border-navy-700 dark:bg-navy-800">
        <button type="button" onClick={() => navigate('/mail')} aria-label="Về danh sách" className={ui.iconButton}><ArrowLeft size={18} /></button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-bold text-slate-800 dark:text-slate-100">{name || 'Đợt gửi chưa đặt tên'}</p>
          <p className="flex flex-wrap items-center gap-x-3 text-xs text-slate-500 dark:text-slate-400">
            {!draft && <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${TONE_CLASS[badge.tone]}`} data-testid="campaign-badge">{badge.label}</span>}
            <span className="tabular-nums">{c.total ? `${c.total} người nhận` : 'Chưa có người nhận'}</span>
            {saveState && <span data-testid="save-state">{saveState}</span>}
          </p>
        </div>
        {draft && (
          <ol className="hidden items-center gap-1 xl:flex" aria-label="Các bước" data-testid="campaign-steps-bar">
            {CAMPAIGN_STEPS.map((st) => {
              const on = st.n === step;
              const done = st.n < step || (st.n !== step && reachable(st.n + 1, stepInput));
              const open = reachable(st.n, stepInput);
              return (
                <li key={st.key} className="flex items-center gap-1">
                  {st.n > 1 && <span aria-hidden className="h-px w-4 bg-slate-200 dark:bg-navy-600" />}
                  <button type="button" onClick={() => goStep(st.n)} disabled={!open || on} aria-current={on ? 'step' : undefined}
                    className={`flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 disabled:cursor-default ${on ? 'font-bold text-brand-700 dark:text-brand-300' : open ? 'font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-navy-700' : 'font-medium text-slate-500 dark:text-slate-400'}`}>
                    <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${on ? 'bg-brand-700 text-white' : done ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-300'}`}>
                      {done && !on ? <Check size={14} aria-hidden /> : st.n}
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
            ...(writer ? [{ label: 'Nhân bản', icon: Copy, onClick: () => void run('duplicate'), disabled: busy !== null }] : []),
            ...(full && c.status === 'paused' && left > 0 ? [{ label: 'Sửa nội dung cho người chưa nhận', icon: Pencil, onClick: () => void run('rest'), disabled: busy !== null }] : []),
            // Plan DG B: a sent campaign is read by every member unless mail.campaigns hides it.
            ...(full && c.status !== 'draft'
              ? [c.hiddenFromMembers
                  ? { label: 'Hiện cho thành viên', icon: Eye, onClick: () => void hide(false), disabled: busy !== null }
                  : { label: 'Ẩn khỏi thành viên', icon: EyeOff, onClick: () => void hide(true), disabled: busy !== null }]
              : []),
            ...(!(full || (mine && c.status === 'draft'))
              ? []
              : c.status !== 'sending' && c.sent === 0
              ? [{ label: 'Xoá đợt gửi', icon: Trash2, onClick: () => void run('delete'), danger: true, disabled: busy !== null }]
              : [{ label: 'Xoá đợt gửi', icon: Trash2, onClick: () => undefined, danger: true, disabled: true, hint: c.status === 'sending' ? 'Đang gửi, tạm dừng rồi xoá' : 'Đã gửi đi, không xoá được' }]),
          ]}
        />
      </div>

      {/* Below xl: where one is, as a line and five short bars. */}
      {draft && (
        <div className="xl:hidden" data-testid="campaign-steps">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Bước {step}/{LAST_STEP}: {stepMeta?.label}</p>
          <div className="mt-1.5 grid grid-cols-5 gap-1" aria-hidden>
            {CAMPAIGN_STEPS.map((st) => <span key={st.key} className={`h-1.5 rounded-full ${st.n <= step ? 'bg-brand-600' : 'bg-slate-200 dark:bg-navy-700'}`} />)}
          </div>
        </div>
      )}

      <FormError id={fe.formErrorId} message={fe.formError} />
      {/* ---- A draft: the step on screen ---- */}
      {draft && step === 1 && (
        <section className="mx-auto w-full max-w-3xl">
          {title('Mẫu và tên đợt gửi', 'Tên nội bộ, người nhận không thấy.')}
          <div className={`${ui.card} space-y-4`}>
            <div>
              <label htmlFor="campaign-name-edit" className={ui.label}>Tên đợt gửi</label>
              <input {...fe.props('name')} value={name} onChange={(e) => setName(e.target.value)} aria-label="Tên đợt gửi" className={ui.field} />
              <FieldError {...fe.slot('name')} />
            </div>
            <div>
              <p className={ui.label}>Mẫu</p>
              <TemplateCards choices={templates.choices} loading={templates.loading} value={templateKey} onChange={(t) => void switchTemplate(t)} />
            </div>
          </div>
        </section>
      )}

      {draft && step === 2 && (
        <section className="mx-auto w-full max-w-5xl">
          {title('Người nhận', 'Dán danh sách, mở CSV hoặc lấy từ Google Sheet.')}
          <CampaignRecipients id="step-recipients" c={c} poll={false} previewId={previewId} onPreview={(id) => { setPreviewId(id); goStep(4); }} onLoaded={() => setPreviewId(null)} />
        </section>
      )}

      {draft && step === 3 && (
        <section className="mx-auto w-full max-w-4xl space-y-4">
          {title('Nội dung', 'Bấm vào chữ để sửa.')}
          <div id="step-content" className={`${ui.card} space-y-3`}>
            <div>
              <label htmlFor="campaign-subject" className={ui.label}>Tiêu đề mail</label>
              <input {...fe.props('subject')} ref={subjectRef} value={subject} onChange={(e) => setSubject(e.target.value)} onFocus={() => (lastField.current = 'subject')} className={ui.field} />
              <FieldError {...fe.slot('subject')} />
            </div>
            {(c.columns.length > 0 || missing.length > 0) && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-slate-500 dark:text-slate-400">Bấm để chèn:</span>
                {c.columns.map((col) => <VarChip key={col} name={col} onClick={() => insertVariable(col)} />)}
                {missing.map((v) => <VarChip key={v} name={v} missing onClick={() => undefined} />)}
              </div>
            )}
          </div>
          <section aria-label="Nội dung mail" className={`${ui.card} space-y-3`}>
            {savingTemplate && <TemplateEditor template={null} initial={{ subject, body, style, format }} onClose={() => setSavingTemplate(false)} />}
            <HtmlBodyEditor ref={bodyEditor} value={body} onChange={setBody} club={templates.club} preview={false} onFocus={() => (lastField.current = 'body')} actions={templateActions || undefined} />
          </section>
          <SenderCard value={sender} onChange={setSender} accounts={c.budget.accounts ?? []} club={templates.club} />
        </section>
      )}

      {draft && step === 4 && (
        <section className="mx-auto w-full max-w-6xl">
          {title('Xem lại')}
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
            <Preview id={c.id} recipientId={previewId} onPick={setPreviewId} />
            <div className="space-y-4 lg:sticky lg:top-4">
              <section className={`${ui.card} space-y-3`} data-testid="campaign-checks">
                <p className={ui.sectionTitle}>Kiểm tra trước khi gửi</p>
                <ul className="space-y-1.5">
                  {checks.map((k) => (
                    <li key={k.key} className={`flex items-start gap-1.5 text-sm ${k.ok ? 'text-slate-600 dark:text-slate-300' : k.blocking ? 'text-rose-700 dark:text-rose-300' : 'text-amber-700 dark:text-amber-300'}`}>
                      {k.ok ? <Check size={15} className="mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-400" /> : <CircleAlert size={15} className="mt-0.5 shrink-0" />} {k.label}
                    </li>
                  ))}
                </ul>
              </section>
              <section className={`${ui.card} space-y-2`}>
                <p className="text-sm text-slate-600 dark:text-slate-300">Gửi thử mail của người đang xem tới hộp thư của bạn.</p>
                {quick('test', 'Gửi thử cho tôi', Send, false, Boolean(c.mailProblem))}
              </section>
            </div>
          </div>
        </section>
      )}

      {draft && step === 5 && (
        <section className="mx-auto w-full max-w-2xl">
          {title('Gửi', 'Gửi ngay hoặc hẹn giờ.')}
          <div className={`${ui.card} space-y-3`} data-testid="campaign-send-summary">
            <dl className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
              <dt className="text-slate-500 dark:text-slate-400">Tiêu đề</dt>
              <dd className="font-semibold text-slate-800 dark:text-slate-100">{previewed.data?.subject ?? subject}</dd>
              {previewed.data?.from && <><dt className="text-slate-500 dark:text-slate-400">Từ</dt><dd className="break-all text-slate-700 dark:text-slate-200">{previewed.data.from}</dd></>}
              <dt className="text-slate-500 dark:text-slate-400">Tới</dt>
              <dd className="text-slate-700 dark:text-slate-200">{c.total} người</dd>
              <dt className="text-slate-500 dark:text-slate-400">Thời gian</dt>
              <dd className="text-slate-700 dark:text-slate-200">{sendEstimate(c.total)}</dd>
            </dl>
            {advice.length > 0 && (
              <ul className="space-y-1 border-t border-slate-100 pt-3 dark:border-navy-700">
                {advice.map((k) => <li key={k.key} className="flex items-start gap-1.5 text-sm text-amber-700 dark:text-amber-300"><CircleAlert size={15} className="mt-0.5 shrink-0" /> {k.label}</li>)}
              </ul>
            )}
          </div>
        </section>
      )}

      {/* ---- Gone, or waiting for its hour: the progress ---- */}
      {!draft && !wide && (
        <Tabs stretch label="Tiến độ hoặc xem trước" value={pane} onChange={setPane}
          items={[{ key: 'edit', label: c.status === 'draft' ? 'Người nhận' : 'Tiến độ' }, { key: 'preview', label: 'Xem trước' }]} />
      )}
      {!draft && (
        <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
          {(wide || pane === 'edit') && (
            <div className="min-w-0 space-y-4">
              {c.status !== 'draft' && <Progress c={c} />}
              {/* Its recipients are people outside the club: read by mail.campaigns and by whoever wrote it (Plan DG B). */}
              {(full || mine) && <CampaignRecipients id="step-recipients" c={c} poll={c.status === 'sending' ? 15_000 : false} previewId={previewId} onPreview={(id) => { setPreviewId(id); if (!wide) setPane('preview'); }} onLoaded={() => setPreviewId(null)} />}
            </div>
          )}
          {(wide || pane === 'preview') && (
            <div className="min-w-0 lg:sticky lg:top-4">
              <Preview id={c.id} recipientId={previewId} onPick={setPreviewId} />
            </div>
          )}
        </div>
      )}

      {/* What comes next, always in reach: pinned to the bottom of the screen. */}
      <div className="sticky bottom-0 z-20 -mx-4 mt-auto border-t border-slate-200 bg-white/95 px-4 pb-safe backdrop-blur dark:border-navy-700 dark:bg-navy-900/95 md:-mx-8 md:px-8" data-testid="campaign-bar">
        <div className="flex flex-wrap items-center gap-2 py-3">
          <p className="min-w-0 flex-1 basis-48 text-xs" data-testid="campaign-bar-status">
            {scheduled ? (
              <span className="text-sm font-semibold text-brand-700 dark:text-brand-300">Hẹn gửi lúc {scheduleLabel(c.scheduledAt)} cho {c.total} người</span>
            ) : draft ? (
              step >= 4 && todo[0]?.key === 'mail' ? (
                // Nothing on this page fixes it: where to go, or whom to ask.
                <span className="text-sm font-medium text-rose-700 dark:text-rose-300" data-testid="campaign-mail-problem">
                  {todo[0].label}{' '}
                  {can('settings.manage') ? <Link {...settingsDialog.link(SETTINGS_LINKS.email)} className="-my-2 py-2 font-semibold underline">Mở Cài đặt, Email</Link> : 'Nhờ quản trị viên cấu hình.'}
                </span>
              ) : problem ? (
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200" data-testid="campaign-step-problem">{problem}</span>
              ) : step >= 4 ? (
                <span className={advice.length ? 'font-semibold text-amber-700 dark:text-amber-400' : 'font-semibold text-emerald-700 dark:text-emerald-400'}>
                  Sẵn sàng gửi{advice.length ? `. ${advice[0]!.label}` : ''}
                </span>
              ) : null
            ) : (
              <span className="text-slate-600 dark:text-slate-300">
                {badge.tone === 'failed'
                  ? `Chưa gửi được mail nào, ${c.failed} lỗi`
                  : <>{c.status === 'sending' ? 'Đang gửi' : c.status === 'paused' ? 'Tạm dừng' : 'Đã gửi'} {c.sent}/{c.total}{c.failed ? `, ${c.failed} lỗi` : ''}</>}
              </span>
            )}
          </p>
          {/* A phone: two buttons a row, the last of an odd count the whole row, so no label wraps. */}
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto [&>*]:whitespace-nowrap [&>*:last-child:nth-child(odd)]:col-span-2">
            {draft && step > 1 && (
              <button type="button" onClick={() => goStep(step - 1)} className={`${ui.button.secondary} flex-1 sm:flex-none`} data-testid="campaign-back">
                <ChevronLeft size={16} aria-hidden /> Quay lại
              </button>
            )}
            {draft && step < LAST_STEP && (
              <button type="button" onClick={() => goStep(step + 1)} disabled={problem !== null} className={`${ui.button.primary} flex-1 sm:flex-none`} data-testid="campaign-next">
                Tiếp: {CAMPAIGN_STEPS[step]!.label} <ChevronRight size={16} aria-hidden />
              </button>
            )}
            {draft && step === LAST_STEP && !mustAsk && (
              <button type="button" onClick={() => { setScheduleError(''); setScheduling(true); }} disabled={busy !== null || !ready} className={`${ui.button.secondary} flex-1 sm:flex-none`} data-testid="campaign-schedule">
                <CalendarClock size={16} aria-hidden /> Hẹn giờ
              </button>
            )}
            {draft && step === LAST_STEP && !mustAsk && quick('send', `Gửi ${c.total ? `${c.total} người` : ''}`, Send, true, !ready)}
            {draft && step === LAST_STEP && mustAsk && (
              <button type="button" onClick={() => void decide('request')} disabled={busy !== null || !ready} className={`${ui.button.primary} flex-1 sm:flex-none`} data-testid="campaign-request-approval">
                {busy === 'request' ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} aria-hidden />} Gửi duyệt
              </button>
            )}
            {waiting && !approver && (
              <button type="button" onClick={() => void decide('withdraw')} disabled={busy !== null} className={`${ui.button.secondary} flex-1 sm:flex-none`} data-testid="campaign-withdraw-approval">
                {busy === 'withdraw' && <Loader2 size={16} className="animate-spin" />} Rút yêu cầu duyệt
              </button>
            )}
            {waiting && approver && (
              <button type="button" onClick={() => void decide('reject')} disabled={busy !== null} className={`${ui.button.secondary} flex-1 sm:flex-none`} data-testid="campaign-reject">
                {busy === 'reject' && <Loader2 size={16} className="animate-spin" />} Từ chối
              </button>
            )}
            {waiting && approver && (
              <button type="button" onClick={() => void decide('approve')} disabled={busy !== null} className={`${ui.button.primary} flex-1 sm:flex-none`} data-testid="campaign-approve">
                {busy === 'approve' ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} aria-hidden />} Duyệt và gửi
              </button>
            )}
            {full && scheduled && quick('test', 'Gửi thử cho tôi', Send, false, Boolean(c.mailProblem))}
            {full && scheduled && (
              <button type="button" onClick={() => void unschedule()} disabled={busy !== null} className={`${ui.button.secondary} flex-1 sm:flex-none`} data-testid="campaign-unschedule">
                {busy === 'unschedule' ? <Loader2 size={16} className="animate-spin" /> : <CalendarX size={16} aria-hidden />} Huỷ hẹn
              </button>
            )}
            {full && scheduled && quick('send', 'Gửi ngay', null, true, Boolean(c.mailProblem))}
            {full && c.status === 'sending' && quick('pause', 'Tạm dừng', Pause)}
            {full && c.status === 'paused' && left > 0 && quick('send', 'Gửi tiếp', Play, true, Boolean(c.mailProblem))}
            {full && c.failed > 0 && c.status !== 'sending' && quick('retry', `Gửi lại ${c.failed} lỗi`, RotateCcw, c.status === 'done' || left === 0, Boolean(c.mailProblem))}
            {writer && c.status === 'done' && !c.failed && quick('duplicate', 'Nhân bản để gửi đợt mới', Copy)}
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
  const navigate = useNavigate();
  const id = campaignId ?? '';
  // Right after a send the progress is followed closely for a minute, then every 15 s.
  const [fast, setFast] = useState(false);
  useEffect(() => {
    if (!fast) return;
    const t = window.setTimeout(() => setFast(false), 60_000);
    return () => window.clearTimeout(t);
  }, [fast]);
  const { data, isPending, isError } = useCampaign(id, fast);
  useEffect(() => {
    if (data?.publicId && campaignId !== data.publicId) navigate(`/mail/${data.publicId}${window.location.search}`, { replace: true });
  }, [campaignId, data?.publicId, navigate]);
  if (isPending) return <Spinner area="page" />;
  if (isError || !data) return <p className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">Không tìm thấy đợt gửi.</p>;
  return <Editor key={data.id} c={data} onActed={() => setFast(true)} />;
}

/**
 * Where a campaign stands with its approval (Plan CL 5), said in a line above it: waiting and for whom, refused and
 * why (what to fix), or approved and by whom.
 */
function ApprovalNote({ approval, approver }: { approval: NonNullable<CampaignSummary['approval']>; approver: boolean }) {
  const tone = approval.state === 'rejected' ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200'
    : approval.state === 'approved' ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200'
    : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200';
  const text = approval.state === 'requested'
    ? approver
      ? `${approval.requestedByName ?? 'Người soạn'} gửi duyệt. Xem nội dung và người nhận rồi bấm Duyệt và gửi, hoặc Từ chối kèm lý do.`
      : 'Đang chờ người duyệt. Mail chỉ đi khi được duyệt; muốn sửa thì rút yêu cầu duyệt trước.'
    : approval.state === 'rejected'
      ? `${approval.decidedByName ?? 'Người duyệt'} từ chối: ${approval.note} Sửa lại rồi gửi duyệt lần nữa.`
      : `${approval.decidedByName ?? 'Người duyệt'} đã duyệt. Sửa nội dung hay danh sách thì phải duyệt lại.`;
  return (
    <p role={approval.state === 'rejected' ? 'alert' : 'status'} className={`rounded-xl border px-3.5 py-2.5 text-sm ${tone}`} data-testid="campaign-approval">
      {text}
    </p>
  );
}

