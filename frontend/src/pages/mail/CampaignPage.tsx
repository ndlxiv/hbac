import { friendlyError, templateVariables, type CampaignDetail, type MailStyle } from '@hbac/contract';
import {
  AlignCenter, ArrowLeft, Bold, BookmarkPlus, Check, ChevronLeft, ChevronRight, CircleAlert, Copy, Heading2, Italic, Link2, List, ListOrdered, Loader2, Minus, Monitor, MousePointerClick, Pause, Play, Quote,
  RotateCcw, Send, Smartphone, Table, Trash2, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CampaignRecipients } from './CampaignRecipients';
import { useAppData } from '../../services/queries';
import { MailStyleFields } from './MailStyleFields';
import { TemplateEditor } from './TemplatesPanel';
import { campaignChecks, canSend } from './campaign-checks';
import * as ui from '../../components/ui/styles';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { alignLines, diffRange, insertBlock, isLinkTarget, prefixLines, wrap, type Edit } from '../../lib/markdown-edit';
import { hasFormatting, htmlToMarkdown } from '../../lib/paste-markdown';
import { useCampaign, useCampaignAction, useCampaignPreview, useSaveCampaign } from '../../services/mail-queries';
import { STATUS_CLASS, STATUS_LABEL } from './MailPage';
import { Spinner } from '../../components/ui/Spinner';

function Tool({ icon: Icon, label, onClick }: { icon: LucideIcon; label: string; onClick: () => void }) {
  return (
    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onClick} aria-label={label} title={label}
      className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-300 dark:hover:bg-navy-700 dark:hover:text-white">
      <Icon size={17} />
    </button>
  );
}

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
function Progress({ c, busy, onRetry }: { c: CampaignDetail; busy: boolean; onRetry: () => void }) {
  const pct = (n: number) => (c.total ? `${(n / c.total) * 100}%` : '0%');
  return (
    <section className={`${ui.card} space-y-3`} data-testid="campaign-progress">
      <div className="flex items-center justify-between gap-2">
        <p className={ui.sectionTitle}>Tiến độ</p>
        {c.status === 'sending' && <Loader2 size={14} className="animate-spin text-brand-500" aria-label="Đang gửi" />}
      </div>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-navy-700" role="progressbar" aria-valuemin={0} aria-valuemax={c.total} aria-valuenow={c.sent}>
        <div className="h-full bg-brand-500 transition-[width] duration-500" style={{ width: pct(c.sent) }} />
        <div className="h-full bg-rose-400 transition-[width] duration-500" style={{ width: pct(c.failed) }} />
      </div>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Đã gửi <strong>{c.sent}</strong>/{c.total}
        {c.failed ? <> · <span className="text-rose-600 dark:text-rose-400">{c.failed} lỗi</span></> : null}
        {c.status === 'sending' && c.pending ? ` · ${c.pending} người còn lại tự gửi mỗi 5 phút` : ''}
      </p>
      {c.pausedReason && <p className="text-xs text-amber-600 dark:text-amber-400">{c.pausedReason}</p>}
      {c.failed > 0 && c.status !== 'sending' && (
        <button type="button" onClick={onRetry} disabled={busy} className={ui.button.secondarySm}><RotateCcw size={14} /> Gửi lại {c.failed} người lỗi</button>
      )}
    </section>
  );
}

/** The mail one recipient gets, stepping through the list, at desktop or phone width. */
function Preview({ id, recipientId, onPick, onTest, testing }: {
  id: number; recipientId: number | null; onPick: (id: number) => void; onTest: (recipientId: number | null) => void; testing: boolean;
}) {
  const { data, isFetching } = useCampaignPreview(id, recipientId);
  const [phone, setPhone] = useState(false);
  return (
    <section className={`${ui.card} space-y-3`} data-testid="campaign-preview">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={ui.sectionTitle}>Xem trước</p>
        <div className="flex items-center gap-1">
          {data && data.total > 1 && (
            <>
              <button type="button" onClick={() => data.prevId && onPick(data.prevId)} disabled={!data.prevId} aria-label="Người trước" className={ui.iconButton}><ChevronLeft size={16} /></button>
              <span className="min-w-14 text-center text-xs tabular-nums text-slate-500" data-testid="preview-position">{data.position}/{data.total}</span>
              <button type="button" onClick={() => data.nextId && onPick(data.nextId)} disabled={!data.nextId} aria-label="Người sau" className={ui.iconButton}><ChevronRight size={16} /></button>
            </>
          )}
          <div className="ml-1 flex rounded-lg bg-slate-100 p-0.5 dark:bg-navy-900" role="group" aria-label="Khổ xem trước">
            {([[false, Monitor, 'Máy tính'], [true, Smartphone, 'Điện thoại']] as const).map(([v, Icon, label]) => (
              <button key={label} type="button" onClick={() => setPhone(v)} aria-pressed={phone === v} aria-label={label} title={label}
                className={`grid h-8 w-8 place-items-center rounded-md ${phone === v ? 'bg-white text-brand-600 shadow-sm dark:bg-navy-700 dark:text-brand-300' : 'text-slate-400 hover:text-slate-600'}`}>
                <Icon size={15} />
              </button>
            ))}
          </div>
        </div>
      </div>
      {data ? (
        <>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <p className="min-w-0 text-xs text-slate-500 dark:text-slate-400">
              Tới: <strong className="break-all">{data.to || '(chưa có người nhận)'}</strong><br />Tiêu đề: <strong>{data.subject}</strong>
            </p>
            <button type="button" onClick={() => onTest(data.recipientId)} disabled={testing} className={ui.button.secondarySm}>
              {testing ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Gửi thử cho tôi
            </button>
          </div>
          {/* The mail's own HTML, shown sandboxed: no script runs, links do not navigate this page. */}
          <div className={`rounded-xl bg-slate-100 p-2 transition-opacity dark:bg-navy-900 ${isFetching ? 'opacity-70' : ''}`}>
            <iframe title="Xem trước mail" sandbox="" srcDoc={`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="margin:0;padding:12px;background:#f1f5f9">${data.html}</body>`}
              className={`mx-auto block h-[70vh] max-h-[640px] rounded-lg border border-slate-200 bg-white transition-[width] dark:border-navy-700 ${phone ? 'w-[375px] max-w-full' : 'w-full'}`} />
          </div>
        </>
      ) : (
        <Loader2 size={20} className="mx-auto my-8 animate-spin text-brand-500" />
      )}
    </section>
  );
}

function Editor({ c, onActed }: { c: CampaignDetail; onActed: () => void }) {
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const save = useSaveCampaign();
  const action = useCampaignAction();
  const draft = c.status === 'draft';

  const [name, setName] = useState(c.name);
  const [subject, setSubject] = useState(c.subject);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [body, setBody] = useState(c.body);
  const [style, setStyle] = useState<MailStyle>(c.style);
  // The club's name, the top bar's text when the campaign names none.
  const clubName = useAppData().data?.settings.configs.find((x) => x.key === 'CLUB_NAME')?.value?.toString() || 'HBAC';
  const [previewId, setPreviewId] = useState<number | null>(null);
  // The content a test was last sent for: editing after it asks for a new test.
  const [testedFor, setTestedFor] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const lastField = useRef<'subject' | 'body'>('body');

  // Saved a moment after each change while it is a draft; the preview follows.
  const changed = name !== c.name || subject !== c.subject || body !== c.body || JSON.stringify(style) !== JSON.stringify(c.style);
  const onError = (e: unknown) => { if (!handleAuthError(e)) toast.error(friendlyError(e)); };
  useEffect(() => {
    if (!draft || !changed) return;
    const t = window.setTimeout(() => save.mutate({ id: c.id, data: { name, subject, body, style } }, { onError }), 1000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, subject, body, style]);
  // Leaving within that second still saves.
  const pending = useRef({ changed, data: { name, subject, body, style } });
  pending.current = { changed, data: { name, subject, body, style } };
  useEffect(() => () => {
    if (draft && pending.current.changed) save.mutate({ id: c.id, data: pending.current.data });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const used = templateVariables(`${subject}\n${body}`);
  const missing = c.total > 0 ? used.filter((v) => !c.columns.includes(v)) : [];
  const checks = campaignChecks({ subject, body, total: c.total, used, missing, tested: testedFor === `${subject}\n${body}`, budgetLeft: c.budget.left });

  /** Edits through the browser's insert command, so Ctrl+Z works (as in the article editor). */
  const apply = (fn: (text: string, start: number, end: number) => Edit) => {
    const el = bodyRef.current;
    if (!el) return;
    const r = fn(el.value, el.selectionStart, el.selectionEnd);
    const d = diffRange(el.value, r.text);
    el.focus();
    el.setSelectionRange(d.start, d.end);
    if (!(d.start === d.end && d.text === '') && (!document.execCommand('insertText', false, d.text) || el.value !== r.text)) setBody(r.text);
    requestAnimationFrame(() => el.setSelectionRange(r.start, r.end));
  };
  const insertVariable = (v: string) => {
    const token = `{{${v}}}`;
    if (lastField.current === 'subject' && subjectRef.current) {
      const el = subjectRef.current;
      const s = el.selectionStart ?? subject.length;
      const e = el.selectionEnd ?? s;
      setSubject(subject.slice(0, s) + token + subject.slice(e));
      return;
    }
    apply((t, s, e) => ({ text: t.slice(0, s) + token + t.slice(e), start: s + token.length, end: s + token.length }));
  };
  const addLink = async () => {
    const url = await confirm('Địa chỉ web (https://…), email (mailto:) hoặc số điện thoại (tel:).', { title: 'Chèn liên kết', withInput: true, inputLabel: 'Địa chỉ', inputRequired: true, confirmText: 'Chèn' });
    if (typeof url !== 'string') return;
    if (!isLinkTarget(url)) return toast.error('Địa chỉ không hợp lệ.');
    apply((t, s, e) => {
      const label = t.slice(s, e) || 'liên kết';
      const inserted = `[${label}](${url.trim()})`;
      return { text: t.slice(0, s) + inserted + t.slice(e), start: s + inserted.length, end: s + inserted.length };
    });
  };

  /** A call to action (Plan AM): a link titled "nút", which the mail draws as a button in its accent colour. */
  const addButton = async () => {
    const url = await confirm('Nút dẫn tới địa chỉ web (https://…). Chữ trên nút là phần đang chọn, hoặc "Đăng ký ngay".', { title: 'Chèn nút bấm', withInput: true, inputLabel: 'Địa chỉ', inputRequired: true, confirmText: 'Chèn' });
    if (typeof url !== 'string') return;
    if (!/^https?:\/\//i.test(url.trim()) || !isLinkTarget(url)) return toast.error('Nút cần một địa chỉ web bắt đầu bằng https://');
    apply((t, s, e) => {
      const label = (t.slice(s, e) || 'Đăng ký ngay').replace(/[[\]]/g, '');
      const inserted = `\n\n[${label}](${url.trim()} "nút")\n\n`;
      return { text: t.slice(0, s) + inserted + t.slice(e), start: s + inserted.length, end: s + inserted.length };
    });
  };

  const pick = (id: number) => {
    setPreviewId(id);
    // On a phone the preview is below: bring it into view.
    if (window.matchMedia('(max-width: 1023px)').matches) previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const run = async (kind: 'test' | 'send' | 'retry' | 'pause' | 'duplicate' | 'delete', recipientId?: number | null) => {
    if (kind === 'send' && !(await confirm(
      c.status === 'paused'
        ? `Gửi tiếp cho ${c.total - c.sent - c.failed} người chưa nhận?`
        : `Gửi "${subject}" tới ${c.total} người? ${Math.min(20, c.total)} mail đi ngay, phần còn lại tự gửi mỗi 5 phút.`,
      { title: c.status === 'paused' ? 'Gửi tiếp' : 'Gửi mail', confirmText: c.status === 'paused' ? 'Gửi tiếp' : 'Gửi' },
    ))) return;
    if (kind === 'delete' && !(await confirm(`Xoá đợt gửi "${c.name}"?`, { title: 'Xoá đợt gửi', danger: true, confirmText: 'Xoá' }))) return;
    setBusy(kind);
    try {
      if (changed && draft) await save.mutateAsync({ id: c.id, data: { name, subject, body, style } });
      const r = await action.mutateAsync({ id: c.id, action: kind, recipientId });
      if (kind === 'delete') return navigate('/mail');
      if (kind === 'duplicate') {
        toast.success('Đã tạo bản sao');
        return navigate(`/mail/${(r as { id: number }).id}`);
      }
      if (kind === 'test') {
        setTestedFor(`${subject}\n${body}`);
        return toast.success(`Đã gửi thử tới ${(r as { to: string }).to}`);
      }
      if (kind !== 'pause') onActed();
      toast.success({ send: 'Đang gửi', retry: 'Đã đưa người lỗi vào hàng gửi lại', pause: 'Đã tạm dừng' }[kind]);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(null);
    }
  };

  const ready = canSend(checks);

  return (
    <div className="mx-auto max-w-screen-2xl space-y-4" data-testid="campaign-page">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => navigate('/mail')} aria-label="Về danh sách" className={ui.iconButton}><ArrowLeft size={18} /></button>
        <input value={name} onChange={(e) => setName(e.target.value)} disabled={!draft} aria-label="Tên đợt gửi"
          className="min-w-0 flex-1 rounded-lg bg-transparent px-2 py-1 text-lg font-bold text-slate-800 outline-none focus:bg-white focus:ring-2 focus:ring-brand-500/40 disabled:opacity-100 dark:text-slate-100 dark:focus:bg-navy-800" />
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_CLASS[c.status]}`}>{STATUS_LABEL[c.status]}</span>
        {draft && <span className="text-xs text-slate-400">{save.isPending ? 'Đang lưu…' : changed ? 'Chưa lưu' : 'Đã lưu'}</span>}
        <div className="flex w-full gap-2 sm:ml-auto sm:w-auto">
          {c.status === 'sending' && (
            <button type="button" onClick={() => void run('pause')} disabled={busy !== null} className={`${ui.button.secondary} flex-1 sm:flex-none`}>
              {busy === 'pause' ? <Loader2 size={16} className="animate-spin" /> : <Pause size={16} />} Tạm dừng
            </button>
          )}
          {c.status === 'paused' && (
            <button type="button" onClick={() => void run('send')} disabled={busy !== null} className={`${ui.button.primary} flex-1 sm:flex-none`}>
              {busy === 'send' ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />} Gửi tiếp
            </button>
          )}
          <button type="button" onClick={() => void run('duplicate')} disabled={busy !== null} className={`${ui.button.secondary} flex-1 sm:flex-none`} title="Tạo đợt mới cùng nội dung và danh sách">
            {busy === 'duplicate' ? <Loader2 size={16} className="animate-spin" /> : <Copy size={16} />} Nhân bản
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <div className="min-w-0 space-y-4">
          {!draft && <Progress c={c} busy={busy !== null} onRetry={() => void run('retry')} />}

          <CampaignRecipients c={c} poll={c.status === 'sending' ? 15_000 : false} previewId={previewId} onPreview={pick} onLoaded={() => setPreviewId(null)} />

          <section className={`${ui.card} space-y-3`}>
            <div className="flex items-center justify-between gap-2">
              <p className={ui.sectionTitle}>2. Nội dung</p>
              {/* Plan AM: this content becomes a template the club starts from next time. */}
              <button type="button" onClick={() => setSavingTemplate(true)} disabled={!subject.trim() && !body.trim()} className={ui.button.secondarySm}>
                <BookmarkPlus size={15} /> Lưu thành mẫu
              </button>
            </div>
            {savingTemplate && <TemplateEditor template={null} initial={{ subject, body, style }} onClose={() => setSavingTemplate(false)} />}
            <div>
              <label htmlFor="campaign-subject" className={ui.label}>Tiêu đề mail</label>
              <input id="campaign-subject" ref={subjectRef} value={subject} onChange={(e) => setSubject(e.target.value)} onFocus={() => (lastField.current = 'subject')} disabled={!draft} className={ui.field} />
            </div>
            {draft && (c.columns.length > 0 || used.length > 0) && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-slate-400">Chèn biến:</span>
                {c.columns.map((col) => <VarChip key={col} name={col} onClick={() => insertVariable(col)} />)}
                {missing.map((v) => <VarChip key={v} name={v} missing onClick={() => undefined} />)}
              </div>
            )}
            {draft && (
              <div className="flex flex-wrap gap-0.5 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-navy-600 dark:bg-navy-900" role="toolbar" aria-label="Định dạng">
                <Tool icon={Bold} label="In đậm" onClick={() => apply((t, s, e) => wrap(t, s, e, '**', 'chữ đậm'))} />
                <Tool icon={Italic} label="In nghiêng" onClick={() => apply((t, s, e) => wrap(t, s, e, '_', 'chữ nghiêng'))} />
                <Tool icon={Heading2} label="Tiêu đề mục" onClick={() => apply((t, s, e) => prefixLines(t, s, e, '## '))} />
                <Tool icon={List} label="Danh sách" onClick={() => apply((t, s, e) => prefixLines(t, s, e, '- '))} />
                <Tool icon={ListOrdered} label="Danh sách đánh số" onClick={() => apply((t, s, e) => prefixLines(t, s, e, '', true))} />
                <Tool icon={Quote} label="Trích dẫn" onClick={() => apply((t, s, e) => prefixLines(t, s, e, '> '))} />
                <Tool icon={Table} label="Bảng" onClick={() => apply((t, s, e) => insertBlock(t, s, e, '| Mục | Thông tin |\n| --- | --- |\n|  |  |', 'Mục'))} />
                <Tool icon={Link2} label="Liên kết" onClick={() => void addLink()} />
                <Tool icon={MousePointerClick} label="Nút bấm" onClick={() => void addButton()} />
                <Tool icon={Minus} label="Đường kẻ" onClick={() => apply((t, s, e) => insertBlock(t, s, e, '---', ''))} />
                <Tool icon={AlignCenter} label="Căn giữa" onClick={() => apply((t, s, e) => alignLines(t, s, e, 'center'))} />
              </div>
            )}
            <textarea
              ref={bodyRef}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              onFocus={() => (lastField.current = 'body')}
              onPaste={(e) => {
                const html = e.clipboardData?.getData('text/html') ?? '';
                if (!html || !hasFormatting(html)) return;
                e.preventDefault();
                const el = e.currentTarget;
                const s = el.selectionStart;
                const en = el.selectionEnd;
                void htmlToMarkdown(html).then((md) => apply((t) => ({ text: t.slice(0, s) + md + t.slice(en), start: s + md.length, end: s + md.length })));
              }}
              disabled={!draft}
              rows={16}
              aria-label="Nội dung mail"
              placeholder="Nội dung mail. Dùng {{Tên cột}} để chèn thông tin của từng người."
              className={`${ui.field} font-mono text-sm leading-relaxed`}
            />
            {/* Plan AM: the frame around the content, saved with it; the preview shows it. */}
            <details className="rounded-xl border border-slate-200 p-3 dark:border-navy-600" open={Boolean(style.accent || style.header || style.footer)}>
              <summary className="cursor-pointer text-sm font-semibold text-slate-700 dark:text-slate-200">Khung mail: màu, dòng trên cùng, dòng cuối thư</summary>
              <div className="mt-3">
                <MailStyleFields value={style} onChange={setStyle} club={clubName} disabled={!draft} />
              </div>
            </details>
          </section>

          {c.status !== 'sending' && (
            <button type="button" onClick={() => void run('delete')} disabled={busy !== null} className={`${ui.button.dangerSoft} hidden w-full lg:flex`}><Trash2 size={16} /> Xoá đợt gửi</button>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-4">
          <div ref={previewRef} className="scroll-mt-4">
            <Preview id={c.id} recipientId={previewId} onPick={setPreviewId} onTest={(rid) => void run('test', rid)} testing={busy === 'test'} />
          </div>
          {draft && (
            <section className={`${ui.card} space-y-3 lg:order-first`} data-testid="campaign-checks">
              <p className={ui.sectionTitle}>3. Kiểm tra và gửi</p>
              <ul className="grid gap-1.5 sm:grid-cols-2">
                {checks.map((k) => (
                  <li key={k.key} className={`flex items-start gap-1.5 text-xs ${k.ok ? 'text-slate-600 dark:text-slate-300' : k.blocking ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'}`}>
                    {k.ok ? <Check size={14} className="mt-px shrink-0 text-emerald-500" /> : <CircleAlert size={14} className="mt-px shrink-0" />} {k.label}
                  </li>
                ))}
              </ul>
              <button type="button" onClick={() => void run('send')} disabled={!ready || busy !== null} className={`${ui.button.primary} w-full`} data-testid="campaign-send">
                {busy === 'send' ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Gửi {c.total ? `${c.total} người` : ''}
              </button>
            </section>
          )}
          {c.status !== 'sending' && (
            <button type="button" onClick={() => void run('delete')} disabled={busy !== null} className={`${ui.button.dangerSoft} w-full lg:hidden`}><Trash2 size={16} /> Xoá đợt gửi</button>
          )}
        </div>
      </div>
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
  if (isError || !data) return <p className="py-16 text-center text-sm text-slate-400">Không tìm thấy đợt gửi.</p>;
  return <Editor key={data.id} c={data} onActed={() => setFast(true)} />;
}
