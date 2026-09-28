import { friendlyError, templateVariables, type CampaignDetail, type RecipientsResult } from '@hbac/contract';
import {
  AlignCenter, ArrowLeft, Bold, FileUp, Heading2, Italic, Link2, List, Loader2, RotateCcw, Send, Sheet, Table, Trash2, Users, type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import * as ui from '../../components/ui/styles';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { alignLines, diffRange, insertBlock, isLinkTarget, prefixLines, wrap, type Edit } from '../../lib/markdown-edit';
import { hasFormatting, htmlToMarkdown } from '../../lib/paste-markdown';
import {
  useCampaign, useCampaignAction, useCampaignPreview, useGoogleStatus, useSaveCampaign, useSetCampaignRecipients, useSetCampaignRecipientsFromSheet,
} from '../../services/mail-queries';
import { STATUS_CLASS, STATUS_LABEL } from './MailPage';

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

function Editor({ c }: { c: CampaignDetail }) {
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const save = useSaveCampaign();
  const setList = useSetCampaignRecipients();
  const action = useCampaignAction();
  const draft = c.status === 'draft';

  const [name, setName] = useState(c.name);
  const [subject, setSubject] = useState(c.subject);
  const [body, setBody] = useState(c.body);
  const [listText, setListText] = useState('');
  const [sheetUrl, setSheetUrl] = useState('');
  const { data: google } = useGoogleStatus();
  const fromSheet = useSetCampaignRecipientsFromSheet();
  const [result, setResult] = useState<RecipientsResult | null>(null);
  const [previewIndex, setPreviewIndex] = useState(0);
  const preview = useCampaignPreview(c.id, previewIndex);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const lastField = useRef<'subject' | 'body'>('body');
  const csv = useRef<HTMLInputElement>(null);

  // Saved a moment after each change while it is a draft; the preview follows.
  const changed = name !== c.name || subject !== c.subject || body !== c.body;
  useEffect(() => {
    if (!draft || !changed) return;
    const t = window.setTimeout(() => {
      save.mutate({ id: c.id, data: { name, subject, body } }, { onError: (e) => { if (!handleAuthError(e)) toast.error(friendlyError(e)); } });
    }, 1000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, subject, body]);

  const used = templateVariables(`${subject}\n${body}`);
  const missing = c.total > 0 ? used.filter((v) => !c.columns.includes(v)) : [];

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

  const loadSheet = async (emailColumn?: string) => {
    try {
      setResult(await fromSheet.mutateAsync({ id: c.id, url: sheetUrl.trim(), emailColumn }));
      setPreviewIndex(0);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };
  const loadList = async (text: string, emailColumn?: string) => {
    try {
      setResult(await setList.mutateAsync({ id: c.id, text, emailColumn }));
      setPreviewIndex(0);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };
  const readCsv = async (f: File | undefined) => {
    if (!f) return;
    const text = await f.text();
    setListText(text);
    await loadList(text);
    if (csv.current) csv.current.value = '';
  };

  const run = async (kind: 'test' | 'send' | 'retry' | 'delete') => {
    if (kind === 'send' && !(await confirm(`Gửi "${subject}" tới ${c.total} người? Mail đi ngay 15 người, phần còn lại tự gửi mỗi 5 phút.`, { title: 'Gửi mail', confirmText: 'Gửi' }))) return;
    if (kind === 'delete' && !(await confirm(`Xoá đợt gửi "${c.name}"?`, { title: 'Xoá đợt gửi', danger: true, confirmText: 'Xoá' }))) return;
    try {
      if (changed) await save.mutateAsync({ id: c.id, data: { name, subject, body } });
      const r = await action.mutateAsync({ id: c.id, action: kind });
      if (kind === 'delete') return navigate('/mail');
      toast.success(kind === 'test' ? `Đã gửi thử tới ${(r as { to: string }).to}` : kind === 'retry' ? 'Đã đưa người lỗi vào hàng gửi lại' : 'Đang gửi');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  const progress = c.total ? Math.round((c.sent / c.total) * 100) : 0;

  return (
    <div className="mx-auto max-w-screen-2xl space-y-4" data-testid="campaign-page">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => navigate('/mail')} aria-label="Về danh sách" className={ui.iconButton}><ArrowLeft size={18} /></button>
        <input value={name} onChange={(e) => setName(e.target.value)} disabled={!draft} aria-label="Tên đợt gửi"
          className="min-w-0 flex-1 rounded-lg bg-transparent px-2 py-1 text-lg font-bold text-slate-800 outline-none focus:bg-white focus:ring-2 focus:ring-brand-500/40 disabled:opacity-100 dark:text-slate-100 dark:focus:bg-navy-800" />
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_CLASS[c.status]}`}>{STATUS_LABEL[c.status]}</span>
        <span className="text-xs text-slate-400">{save.isPending ? 'Đang lưu…' : changed ? 'Chưa lưu' : 'Đã lưu'}</span>
        <div className="flex w-full gap-2 sm:ml-auto sm:w-auto">
          <button type="button" onClick={() => void run('test')} disabled={action.isPending} className={`${ui.button.secondary} flex-1 sm:flex-none`}>Gửi thử cho tôi</button>
          {(draft || c.status === 'paused') && (
            <button type="button" onClick={() => void run('send')} disabled={action.isPending || c.total === 0} className={`${ui.button.primary} flex-1 sm:flex-none`}>
              {action.isPending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Gửi {c.total ? `${c.total} người` : ''}
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <div className="min-w-0 space-y-4">
          {!draft && (
            <section className={`${ui.card} space-y-3`} data-testid="campaign-progress">
              <p className={ui.sectionTitle}>Tiến độ</p>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-navy-700">
                <div className="h-full rounded-full bg-brand-500 transition-[width]" style={{ width: `${progress}%` }} />
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Đã gửi <strong>{c.sent}</strong>/{c.total}{c.failed ? ` · ${c.failed} lỗi` : ''}{c.status === 'sending' ? ' · phần còn lại tự gửi mỗi 5 phút' : ''}
              </p>
              {c.pausedReason && <p className="text-xs text-amber-600 dark:text-amber-400">{c.pausedReason}</p>}
              {c.failures.length > 0 && (
                <>
                  <ul className="max-h-40 space-y-1 overflow-y-auto text-xs text-slate-500 dark:text-slate-400">
                    {c.failures.map((f) => <li key={f.email}><span className="font-medium text-slate-700 dark:text-slate-200">{f.email}</span>: {f.error}</li>)}
                  </ul>
                  <button type="button" onClick={() => void run('retry')} disabled={action.isPending} className={ui.button.secondarySm}><RotateCcw size={14} /> Gửi lại người lỗi</button>
                </>
              )}
            </section>
          )}

          <section className={`${ui.card} space-y-3`}>
            <p className={ui.sectionTitle}>1. Nội dung</p>
            <div>
              <label htmlFor="campaign-subject" className={ui.label}>Tiêu đề mail</label>
              <input id="campaign-subject" ref={subjectRef} value={subject} onChange={(e) => setSubject(e.target.value)} onFocus={() => (lastField.current = 'subject')} disabled={!draft} className={ui.field} />
            </div>
            {(c.columns.length > 0 || used.length > 0) && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-slate-400">Biến:</span>
                {c.columns.map((col) => <VarChip key={col} name={col} onClick={() => insertVariable(col)} />)}
                {missing.map((v) => <VarChip key={v} name={v} missing onClick={() => undefined} />)}
              </div>
            )}
            {missing.length > 0 && <p className="text-xs text-rose-600 dark:text-rose-400">Nội dung dùng {missing.map((m) => `{{${m}}}`).join(', ')} nhưng danh sách không có cột đó: người nhận sẽ thấy nguyên chữ.</p>}
            <div className="flex flex-wrap gap-0.5 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-navy-600 dark:bg-navy-900" role="toolbar" aria-label="Định dạng">
              <Tool icon={Bold} label="In đậm" onClick={() => apply((t, s, e) => wrap(t, s, e, '**', 'chữ đậm'))} />
              <Tool icon={Italic} label="In nghiêng" onClick={() => apply((t, s, e) => wrap(t, s, e, '_', 'chữ nghiêng'))} />
              <Tool icon={Heading2} label="Tiêu đề mục" onClick={() => apply((t, s, e) => prefixLines(t, s, e, '## '))} />
              <Tool icon={List} label="Danh sách" onClick={() => apply((t, s, e) => prefixLines(t, s, e, '- '))} />
              <Tool icon={Table} label="Bảng" onClick={() => apply((t, s, e) => insertBlock(t, s, e, '| Mục | Thông tin |\n| --- | --- |\n|  |  |', 'Mục'))} />
              <Tool icon={Link2} label="Liên kết" onClick={() => void addLink()} />
              <Tool icon={AlignCenter} label="Căn giữa" onClick={() => apply((t, s, e) => alignLines(t, s, e, 'center'))} />
            </div>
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
          </section>

          <section className={`${ui.card} space-y-3`}>
            <p className={`flex items-center gap-1.5 ${ui.sectionTitle}`}><Users size={13} /> 2. Người nhận</p>
            {draft ? (
              <>
                <textarea value={listText} onChange={(e) => setListText(e.target.value)} rows={5} aria-label="Danh sách người nhận"
                  placeholder={'Dán danh sách từ Excel hoặc Google Sheets, dòng đầu là tên cột, có một cột Email.\nHọ tên\tEmail\tĐội'}
                  className={`${ui.field} font-mono text-xs`} />
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => void loadList(listText)} disabled={setList.isPending || !listText.trim()} className={ui.button.primary}>
                    {setList.isPending ? <Loader2 size={16} className="animate-spin" /> : <Users size={16} />} Nạp danh sách
                  </button>
                  <button type="button" onClick={() => csv.current?.click()} className={ui.button.secondary}><FileUp size={16} /> Tải file CSV</button>
                  <input ref={csv} type="file" accept=".csv,text/csv,text/plain" hidden onChange={(e) => void readCsv(e.target.files?.[0])} />
                </div>
                {google?.configured && (
                  <div className="flex gap-2">
                    <input value={sheetUrl} onChange={(e) => setSheetUrl(e.target.value)} placeholder="Hoặc link Google Sheet (đã chia sẻ cho hệ thống)" aria-label="Link Google Sheet" className={`${ui.field} text-xs`} />
                    <button type="button" onClick={() => void loadSheet()} disabled={!sheetUrl.trim() || fromSheet.isPending} className={`${ui.button.secondary} shrink-0`}>
                      {fromSheet.isPending ? <Loader2 size={16} className="animate-spin" /> : <Sheet size={16} />} Lấy từ Sheet
                    </button>
                  </div>
                )}
              </>
            ) : null}
            <p className="text-sm text-slate-600 dark:text-slate-300" data-testid="recipient-count">
              {c.total ? <><strong>{c.total}</strong> người nhận · cột email: <strong>{c.emailColumn}</strong></> : 'Chưa có người nhận.'}
            </p>
            {draft && c.columns.length > 1 && (
              <label className="flex items-center gap-2 text-xs text-slate-500">
                Cột email
                <select value={c.emailColumn} onChange={(e) => void (sheetUrl.trim() && !listText.trim() ? loadSheet(e.target.value) : loadList(listText, e.target.value))} disabled={!listText.trim() && !sheetUrl.trim()} className={`${ui.fieldBox} w-48 pr-8 text-xs`}>
                  {c.columns.map((col) => <option key={col} value={col}>{col}</option>)}
                </select>
              </label>
            )}
            {result && result.skipped.length > 0 && (
              <details className="text-xs text-amber-700 dark:text-amber-300">
                <summary className="cursor-pointer">Bỏ qua {result.skipped.length} dòng</summary>
                <ul className="mt-1 max-h-32 space-y-0.5 overflow-y-auto">{result.skipped.map((s) => <li key={s.row}>Dòng {s.row}: {s.reason}</li>)}</ul>
              </details>
            )}
          </section>

          {c.status !== 'sending' && (
            <button type="button" onClick={() => void run('delete')} className={`${ui.button.dangerSoft} w-full`}><Trash2 size={16} /> Xoá đợt gửi</button>
          )}
        </div>

        <div className="min-w-0 lg:sticky lg:top-4">
          <section className={`${ui.card} space-y-3`} data-testid="campaign-preview">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className={ui.sectionTitle}>3. Xem trước</p>
              {c.sample.length > 1 && (
                <select value={previewIndex} onChange={(e) => setPreviewIndex(Number(e.target.value))} aria-label="Xem theo người nhận" className={`${ui.fieldBox} w-56 pr-8 text-xs`}>
                  {c.sample.map((row, i) => <option key={i} value={i}>{row[c.emailColumn] ?? `Người ${i + 1}`}</option>)}
                </select>
              )}
            </div>
            {preview.data ? (
              <>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tới: <strong>{preview.data.to || '(chưa có người nhận)'}</strong><br />Tiêu đề: <strong>{preview.data.subject}</strong>
                </p>
                {/* The mail's own HTML, shown sandboxed: no script runs, links do not navigate this page. */}
                <iframe title="Xem trước mail" sandbox="" srcDoc={`<!doctype html><meta charset="utf-8"><body style="margin:0;padding:12px;background:#f1f5f9">${preview.data.html}</body>`}
                  className="h-[640px] w-full rounded-xl border border-slate-200 bg-white dark:border-navy-700" />
              </>
            ) : (
              <Loader2 size={20} className="mx-auto my-8 animate-spin text-brand-500" />
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

/** /mail/:campaignId (Plan AB). */
export function CampaignPage() {
  const { campaignId } = useParams<{ campaignId: string }>();
  const id = Number(campaignId);
  const { data, isPending, isError } = useCampaign(id);
  if (isPending) return <Loader2 size={24} className="mx-auto my-16 animate-spin text-brand-500" />;
  if (isError || !data) return <p className="py-16 text-center text-sm text-slate-400">Không tìm thấy đợt gửi.</p>;
  return <Editor key={data.id} c={data} />;
}
