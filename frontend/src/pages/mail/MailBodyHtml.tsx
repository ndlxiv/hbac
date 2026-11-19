import { friendlyError, MAIL_CLIP_BYTES, starterMailHtml, type MailFormat, type MailStyle } from '@hbac/contract';
import { Code2, FileUp, Loader2, Monitor, MousePointerClick, RotateCcw, ShieldAlert, Smartphone } from 'lucide-react';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { MailVisualEditor, type VisualEditorHandle } from './MailVisualEditor';
import { markdownThumb } from './mail-visual';
import * as ui from '../../components/ui/styles';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useConvertMailToHtml, useMailHtmlCheck } from '../../services/mail-queries';

/**
 * Mail is written in HTML only (Plan AZ, 17/10/2026). A template, a draft or a form's
 * confirmation still in Markdown (written before) is written out in HTML when it is
 * opened, in the club's frame it was sent in, and `apply` puts that in the editor; it is
 * saved that way. The server does the same on any save, whoever sends Markdown.
 */
export function useHtmlOnly(format: MailFormat, body: string, style: MailStyle | undefined, apply: (html: string) => void) {
  const convert = useConvertMailToHtml();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const key = format === 'markdown' ? body : null;
  useEffect(() => {
    if (key === null) return;
    convert.mutate({ body: key, style }, {
      onSuccess: ({ html }) => {
        apply(html);
        toast.info('Nội dung soạn bằng Markdown đã được chuyển sang HTML, khung mail đi kèm.');
      },
      onError: (e) => { if (!handleAuthError(e)) toast.error(friendlyError(e)); },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return convert.isPending;
}

/** The sanitized mail in an isolated frame: no script runs, no link navigates this page. */
export function HtmlPreview({ html, phone }: { html: string; phone: boolean }) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-navy-600 dark:bg-navy-900">
      <iframe
        title="Xem trước mail"
        sandbox=""
        srcDoc={html}
        className={`mx-auto block h-[32rem] bg-white transition-[width] ${phone ? 'w-[375px] max-w-full' : 'w-full'}`}
      />
    </div>
  );
}

export interface BodyEditorHandle {
  /** Puts text (a {{variable}}) where the caret is, in whichever way the mail is being edited. */
  insert(text: string): boolean;
}

type EditMode = 'visual' | 'code';

/**
 * Writing a mail in HTML (Plan AY; Plan AZ 3 adds Sửa nhanh, the default): the mail itself,
 * its words edited where they stand and its links and pictures changed in a panel; or its
 * code in a plain monospace field (Tab indents) for whoever needs it. A designed mail opens
 * from its .html file, the club's frame is a press away, and under it what the server will
 * send: what it took out and how big the mail is, and (in code, where the screen has no
 * preview of its own) the mail itself, at a computer's or a phone's width.
 */
export const HtmlBodyEditor = forwardRef<BodyEditorHandle, {
  value: string;
  onChange: (html: string) => void;
  club: string;
  disabled?: boolean;
  /** Show the mail beside the code (templates, forms); a campaign has its own preview. */
  preview?: boolean;
  onFocus?: () => void;
  rows?: number;
  /** Buttons at the right of the tab bar (a campaign's Lưu vào mẫu, Plan BF); its own preview then sets the width. */
  actions?: React.ReactNode;
}>(function HtmlBodyEditor({ value, onChange, club, disabled, preview = true, onFocus, rows = 16, actions }, ref) {
  const check = useMailHtmlCheck(value);
  const confirm = useConfirm();
  const toast = useToast();
  const file = useRef<HTMLInputElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const visual = useRef<VisualEditorHandle>(null);
  const [phone, setPhone] = useState(false);
  const [mode, setMode] = useState<EditMode>('visual');

  useImperativeHandle(ref, () => ({
    insert(text: string) {
      if (mode === 'visual') return visual.current?.insert(text) ?? false;
      const el = field.current;
      if (!el) return false;
      const s = el.selectionStart, e = el.selectionEnd;
      onChange(`${value.slice(0, s)}${text}${value.slice(e)}`);
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(s + text.length, s + text.length);
      });
      return true;
    },
  }));

  const open = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 200_000) return toast.error('File quá lớn (tối đa 200 KB).');
    const text = await f.text();
    if (value.trim() && !(await confirm(`Thay nội dung hiện tại bằng "${f.name}"?`, { title: 'Mở file HTML', confirmText: 'Thay' }))) return;
    onChange(text);
    toast.success(`Đã mở ${f.name}`);
  };

  const reset = async () => {
    if (value.trim() && !(await confirm('Bỏ nội dung hiện tại và bắt đầu lại từ khung mail của CLB?', { title: 'Khung mặc định', danger: true, confirmText: 'Bắt đầu lại' }))) return;
    onChange(starterMailHtml(club));
  };

  const removed = check.data?.removed ?? [];
  const bytes = check.data?.bytes ?? 0;
  const widthSwitch = (
    <div role="radiogroup" aria-label="Khổ xem" className="flex rounded-lg bg-slate-100 p-0.5 dark:bg-navy-900">
      {([
        [false, 'Máy tính', Monitor],
        [true, 'Điện thoại', Smartphone],
      ] as const).map(([k, label, Icon]) => (
        <button key={label} type="button" role="radio" aria-checked={phone === k} aria-label={label} title={label} onClick={() => setPhone(k)}
          className={`flex min-h-9 items-center rounded-md px-2.5 ${phone === k ? 'bg-white text-brand-700 shadow-sm dark:bg-navy-700 dark:text-brand-300' : 'text-slate-600 dark:text-slate-300'}`}>
          <Icon size={15} />
        </button>
      ))}
    </div>
  );

  return (
    <div className="space-y-3" data-testid="html-editor">
      <div className="flex flex-wrap items-center gap-1.5">
        <div role="radiogroup" aria-label="Cách sửa" className="flex rounded-xl bg-slate-100 p-1 dark:bg-navy-900" data-testid="edit-mode">
          {([
            ['visual', 'Sửa nhanh', MousePointerClick],
            ['code', 'Mã HTML', Code2],
          ] as const).map(([k, label, Icon]) => (
            <button key={k} type="button" role="radio" aria-checked={mode === k} onClick={() => setMode(k)}
              className={`flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
                mode === k ? 'bg-white text-brand-700 shadow-sm dark:bg-navy-700 dark:text-brand-300' : 'text-slate-600 hover:text-slate-800 dark:text-slate-300 dark:hover:text-slate-100'
              }`}>
              {!actions && <Icon size={15} aria-hidden />} {label}
            </button>
          ))}
        </div>
        {/* A phone is already a phone's width: the switch is for computers. */}
        {mode === 'visual' && !actions && <div className="ml-auto hidden sm:block">{widthSwitch}</div>}
        {!disabled && mode === 'code' && (
          <>
            <button type="button" onClick={() => file.current?.click()} className={ui.button.secondarySm}>
              <FileUp size={15} /> Mở file .html
            </button>
            <button type="button" onClick={() => void reset()} className={ui.button.secondarySm}>
              <RotateCcw size={15} /> Khung mặc định
            </button>
          </>
        )}
        {actions && <div className="ml-auto flex flex-wrap items-center gap-1.5">{actions}</div>}
        <input
          ref={file}
          type="file"
          accept=".html,.htm,text/html"
          className="hidden"
          data-testid="html-file"
          onChange={(e) => {
            void open(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
      {mode === 'visual' ? (
        <div onFocus={onFocus}>
          <MailVisualEditor ref={visual} value={value} onChange={onChange} disabled={disabled} phone={phone} />
        </div>
      ) : (
        <textarea
          ref={field}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={onFocus}
          onKeyDown={(e) => {
            // Tab indents the code instead of leaving the field (Shift+Tab still leaves).
            if (e.key !== 'Tab' || e.shiftKey) return;
            e.preventDefault();
            const el = e.currentTarget;
            const s = el.selectionStart, en = el.selectionEnd;
            const next = `${value.slice(0, s)}  ${value.slice(en)}`;
            onChange(next);
            requestAnimationFrame(() => el.setSelectionRange(s + 2, s + 2));
          }}
          disabled={disabled}
          rows={rows}
          spellCheck={false}
          aria-label="Mã HTML của mail"
          placeholder="<html>… dán mail thiết kế sẵn hoặc viết HTML ở đây. Dùng {{Tên cột}} để chèn thông tin của từng người."
          className={`${ui.field} min-h-[18rem] whitespace-pre font-mono text-[13px] leading-relaxed lg:min-h-[24rem]`}
          data-testid="html-body"
        />
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400" aria-live="polite">
        {check.isFetching && <Loader2 size={13} className="animate-spin" />}
        {bytes > 0 && (
          <span className={bytes > MAIL_CLIP_BYTES ? 'font-semibold text-amber-700 dark:text-amber-400' : ''} data-testid="html-size">
            {(bytes / 1000).toFixed(1)} KB{bytes > MAIL_CLIP_BYTES ? ': Gmail sẽ cắt bớt' : ''}
          </span>
        )}
        <span>Cuối mail luôn có một dòng nhỏ: vì sao người nhận nhận được mail.</span>
      </div>
      {removed.length > 0 && (
        <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-200" data-testid="html-removed">
          <ShieldAlert size={15} className="mt-px shrink-0" />
          <span>Để an toàn, khi gửi sẽ bỏ: {removed.join(', ')}.</span>
        </p>
      )}
      {preview && mode === 'code' && check.data && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className={ui.sectionTitle}>Xem trước</p>
            {widthSwitch}
          </div>
          <HtmlPreview html={check.data.html} phone={phone} />
        </div>
      )}
    </div>
  );
});

/**
 * A small picture of a mail, for choosing a template (Plan AZ): the HTML drawn at a
 * computer's width (600 px) and shrunk into the card, in a sandboxed frame that runs
 * nothing and takes no clicks. A Markdown body (an old template) shows its words.
 */
export function MailThumb({ body, format }: { body: string; format: MailFormat }) {
  if (format !== 'html') {
    // Its words as a reader sees them, not "##" and "{{Họ tên}}" (Plan CE C).
    return (
      <div className="h-28 w-full space-y-0.5 overflow-hidden rounded-lg bg-white p-2.5 text-[9px] leading-tight text-slate-600 ring-1 ring-slate-200 dark:ring-navy-600" aria-hidden>
        {markdownThumb(body).map((l, i) => (
          <p key={i} className={l.heading ? 'text-[11px] font-bold text-slate-800' : ''}>{l.text}</p>
        ))}
      </div>
    );
  }
  return (
    <div className="relative h-28 w-full overflow-hidden rounded-lg bg-white ring-1 ring-slate-200 dark:ring-navy-600" aria-hidden>
      <iframe
        title=""
        tabIndex={-1}
        sandbox=""
        loading="lazy"
        srcDoc={body}
        className="pointer-events-none absolute left-0 top-0 h-[600px] w-[640px] origin-top-left scale-[0.42] border-0"
      />
    </div>
  );
}
