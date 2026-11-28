import { AlignCenter, AlignJustify, AlignLeft, AlignRight, ImageIcon, Link2, X, type LucideIcon } from 'lucide-react';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as ui from '../../components/ui/styles';
import { MailFrame } from './MailFrame';
import { ALIGNS, BLOCK_TAGS, EDIT_MARK, EDIT_STYLE, IMAGE_WIDTHS, TEXT_TAGS, alignOf, imageWidthOf, isImageAddress, isLinkAddress, serializeMail, withStyle, type Align } from './mail-visual';

const ALIGN_ICON: Record<Align, LucideIcon> = { left: AlignLeft, center: AlignCenter, right: AlignRight, justify: AlignJustify };
const BLOCK_SELECTOR = [...BLOCK_TAGS].map((t) => t.toLowerCase()).join(',');

export interface VisualEditorHandle {
  /** Puts text where the caret is in the mail; false when no place in the mail is chosen. */
  insert(text: string): boolean;
}

type Picked =
  | { kind: 'link'; el: HTMLAnchorElement; text: string | null; href: string }
  | { kind: 'image'; el: HTMLImageElement; src: string; alt: string };

/**
 * Sửa nhanh (Plan AZ 3, 17/10/2026), as Mailchimp, Brevo and Stripo do it: the mail as the
 * reader sees it, its words edited where they stand; a link or button, or a picture, picked
 * with a press and changed in a small panel (words and address; address and description).
 * Every change is written back to the HTML, the one source, without the editor's traces
 * (mail-visual.ts). The frame is sandboxed: nothing in the mail runs, and a link press
 * never leaves the page.
 */
export const MailVisualEditor = forwardRef<VisualEditorHandle, {
  value: string;
  onChange: (html: string) => void;
  disabled?: boolean;
  phone?: boolean;
}>(function MailVisualEditor({ value, onChange, disabled = false, phone = false }, ref) {
  const frame = useRef<HTMLIFrameElement>(null);
  // What this editor last wrote: the frame is reloaded only for a change made elsewhere
  // (the code, a file, the club's frame), never for its own, which would lose the caret.
  const written = useRef<string | null>(null);
  const [src, setSrc] = useState(value);
  const [picked, setPicked] = useState<Picked | null>(null);
  // The line being worked on (Plan CG 6): the block around the caret, the picture or the button picked.
  const [block, setBlock] = useState<HTMLElement | null>(null);
  const [align, setAlignState] = useState<Align | null>(null);
  const track = useCallback((el: Element | null) => {
    const b = el?.closest<HTMLElement>(BLOCK_SELECTOR) ?? null;
    setBlock(b);
    setAlignState(b ? alignOf(b.getAttribute('style'), b.getAttribute('align')) : null);
  }, []);
  const timer = useRef<number | undefined>(undefined);
  const change = useRef(onChange);
  change.current = onChange;

  useEffect(() => {
    if (value === written.current) return;
    setPicked(null);
    setBlock(null);
    setSrc(value);
  }, [value]);

  const doc = () => frame.current?.contentDocument ?? null;

  const emit = useCallback(() => {
    const d = doc();
    if (!d?.documentElement) return;
    const html = serializeMail(d.doctype ? d.doctype.name : null, d.documentElement.outerHTML);
    written.current = html;
    change.current(html);
  }, []);
  const emitSoon = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(emit, 250);
  }, [emit]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  /** Once the mail is in the frame: what can be edited is marked, presses are caught. */
  const prepare = () => {
    const d = doc();
    if (!d?.body) return;
    const style = d.createElement('style');
    style.setAttribute(EDIT_MARK, '');
    style.textContent = EDIT_STYLE;
    d.head?.appendChild(style);
    if (!disabled) {
      for (const el of d.body.querySelectorAll<HTMLElement>('*')) {
        if (!TEXT_TAGS.has(el.tagName) || el.closest(`[${EDIT_MARK}]`)) continue;
        const ownWords = [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
        if (!ownWords) continue;
        el.setAttribute(EDIT_MARK, '');
        el.setAttribute('contenteditable', 'true');
        el.setAttribute('spellcheck', 'false');
      }
    }
    d.addEventListener('input', emitSoon);
    d.addEventListener('selectionchange', () => {
      const n = d.getSelection()?.anchorNode;
      if (n) track(n.nodeType === Node.ELEMENT_NODE ? (n as Element) : n.parentElement);
    });
    d.addEventListener('click', (e) => {
      const target = e.target as Element | null;
      const link = target?.closest('a');
      const img = target?.closest('img');
      if (link) e.preventDefault();
      if (disabled) return;
      d.querySelectorAll('[data-hbac-picked]').forEach((x) => x.removeAttribute('data-hbac-picked'));
      track(img ?? link ?? target);
      if (img) {
        img.setAttribute('data-hbac-picked', '');
        setPicked({ kind: 'image', el: img, src: img.getAttribute('src') ?? '', alt: img.getAttribute('alt') ?? '' });
      } else if (link) {
        link.setAttribute('data-hbac-picked', '');
        // Words are offered only for a link that is words alone; one holding a picture or styled parts keeps them.
        const plain = [...link.childNodes].every((n) => n.nodeType === Node.TEXT_NODE);
        setPicked({ kind: 'link', el: link, text: plain ? link.textContent ?? '' : null, href: link.getAttribute('href') ?? '' });
      } else {
        setPicked(null);
      }
    });
    // Enter inside a cell or a button makes a line break, never a new copy of the element.
    // An Enter that confirms what an input method is composing (isComposing; 229 in Safari, whose
    // compositionend comes first) is left to it: breaking the line there would split the word.
    d.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        d.execCommand('insertLineBreak');
      }
    });
  };

  useImperativeHandle(ref, () => ({
    insert(text: string) {
      const d = doc();
      const sel = d?.getSelection();
      const node = sel?.anchorNode;
      const host = node && (node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement);
      const editable = host?.closest<HTMLElement>(`[${EDIT_MARK}]`);
      if (!d || !sel || sel.rangeCount === 0 || !editable) return false;
      // A press on a chip outside took the focus: give it back with the caret where it was.
      const range = sel.getRangeAt(0).cloneRange();
      frame.current?.focus();
      editable.focus();
      sel.removeAllRanges();
      sel.addRange(range);
      d.execCommand('insertText', false, text);
      emitSoon();
      return true;
    },
  }));

  /** Alignment on the line itself, inline (every client reads it); a cell also gets align, which Outlook reads. */
  const setAlign = (a: Align) => {
    if (!block) return;
    block.setAttribute('style', withStyle(block.getAttribute('style'), 'text-align', a));
    if (block.tagName === 'TD' || block.tagName === 'TH') block.setAttribute('align', a);
    setAlignState(a);
    emit();
  };
  const setImageWidth = (percent: number) => {
    if (picked?.kind !== 'image') return;
    const el = picked.el;
    let style = withStyle(el.getAttribute('style'), 'width', `${percent}%`);
    style = withStyle(style, 'max-width', '100%');
    style = withStyle(style, 'height', 'auto');
    el.setAttribute('style', style);
    el.removeAttribute('height');
    setPicked({ ...picked });
    emit();
  };

  const apply = (patch: (p: Picked) => void) => {
    if (!picked) return;
    patch(picked);
    emit();
  };

  return (
    <div className="space-y-2" data-testid="visual-editor">
      {!disabled && (
        <div role="toolbar" aria-label="Căn lề" className="flex flex-wrap items-center gap-1">
          {ALIGNS.map((a) => {
            const Icon = ALIGN_ICON[a.key];
            const on = align === a.key || (align === null && a.key === 'left' && block !== null);
            return (
              <button
                key={a.key}
                type="button"
                // Keeps the caret in the mail: a press here must not take the selection away.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setAlign(a.key)}
                disabled={!block || (a.key === 'justify' && picked !== null)}
                aria-pressed={on}
                aria-label={a.label}
                title={a.label}
                className={`${ui.iconButton} ${on ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300' : ''} disabled:opacity-40`}
              >
                <Icon size={16} aria-hidden />
              </button>
            );
          })}
          {!block && <span className="ml-1 text-xs text-slate-500 dark:text-slate-400">Bấm vào một dòng, ảnh hoặc nút để căn lề.</span>}
        </div>
      )}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-navy-600 dark:bg-navy-900">
        <MailFrame ref={frame} raw fit="width" title="Mail, bấm vào chữ để sửa" html={src} phone={phone} onLoad={prepare} minHeight={512} />
      </div>
      {!disabled && !picked && (
        <p className="text-xs text-slate-500 dark:text-slate-400">Bấm vào chữ để sửa; bấm nút hoặc ảnh để đổi địa chỉ.</p>
      )}
      {picked && (
        // On a phone it rides at the foot of the screen, over the mail, until closed.
        <div
          className="fixed inset-x-0 bottom-0 z-40 space-y-3 rounded-t-2xl border-t border-slate-200 bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-8px_rgba(15,23,42,0.25)] sm:static sm:z-auto sm:rounded-xl sm:border sm:p-3 sm:shadow-none dark:border-navy-600 dark:bg-navy-800"
          data-testid="visual-inspector"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200">
              {picked.kind === 'link' ? <Link2 size={16} aria-hidden /> : <ImageIcon size={16} aria-hidden />}
              {picked.kind === 'link' ? 'Nút hoặc liên kết' : 'Ảnh'}
            </p>
            <button
              type="button"
              aria-label="Đóng"
              onClick={() => {
                doc()?.querySelectorAll('[data-hbac-picked]').forEach((x) => x.removeAttribute('data-hbac-picked'));
                setPicked(null);
              }}
              className={ui.iconButton}
            >
              <X size={16} />
            </button>
          </div>
          {picked.kind === 'link' ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {picked.text !== null && (
                <label className="block">
                  <span className={ui.label}>Chữ</span>
                  <input
                    value={picked.text}
                    onChange={(e) => {
                      const text = e.target.value;
                      setPicked({ ...picked, text });
                      apply((p) => { (p.el as HTMLAnchorElement).textContent = text; });
                    }}
                    className={ui.field}
                    data-testid="visual-link-text"
                  />
                </label>
              )}
              <label className="block">
                <span className={ui.label}>Địa chỉ</span>
                <input
                  value={picked.href}
                  inputMode="url"
                  onChange={(e) => {
                    const href = e.target.value;
                    setPicked({ ...picked, href });
                    if (isLinkAddress(href)) apply((p) => p.el.setAttribute('href', href.trim()));
                  }}
                  aria-invalid={!isLinkAddress(picked.href) || undefined}
                  className={ui.field}
                  data-testid="visual-link-href"
                />
                {!isLinkAddress(picked.href) && <span className="mt-1 block text-xs text-rose-700 dark:text-rose-300">Địa chỉ web (https://…), email (mailto:), số điện thoại (tel:) hoặc {'{{Biến}}'}.</span>}
              </label>
            </div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="block">
                <span className={ui.label}>Địa chỉ ảnh</span>
                <input
                  value={picked.src}
                  inputMode="url"
                  onChange={(e) => {
                    const srcUrl = e.target.value;
                    setPicked({ ...picked, src: srcUrl });
                    if (isImageAddress(srcUrl)) apply((p) => p.el.setAttribute('src', srcUrl.trim()));
                  }}
                  aria-invalid={!isImageAddress(picked.src) || undefined}
                  className={ui.field}
                  data-testid="visual-image-src"
                />
                {!isImageAddress(picked.src) && <span className="mt-1 block text-xs text-rose-700 dark:text-rose-300">Ảnh cần địa chỉ https:// (hộp thư không tải ảnh http).</span>}
              </label>
              <label className="block">
                <span className={ui.label}>Mô tả ảnh (khi ảnh không tải)</span>
                <input
                  value={picked.alt}
                  onChange={(e) => {
                    const alt = e.target.value;
                    setPicked({ ...picked, alt });
                    apply((p) => p.el.setAttribute('alt', alt));
                  }}
                  className={ui.field}
                />
              </label>
              <div className="sm:col-span-2">
                <span className={ui.label} id="visual-image-width">Cỡ ảnh</span>
                <div role="group" aria-labelledby="visual-image-width" className="flex gap-1">
                  {IMAGE_WIDTHS.map((w) => {
                    const on = imageWidthOf(picked.el.getAttribute('style')) === w.key;
                    return (
                      <button key={w.key} type="button" aria-pressed={on} onClick={() => setImageWidth(w.percent)}
                        className={`${ui.button.secondarySm} ${on ? '!bg-brand-50 !text-brand-700 dark:!bg-brand-500/15 dark:!text-brand-300' : ''}`}>
                        {w.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
