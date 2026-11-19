import { Bold, Heading2, Heading3, Italic, Link2, List, ListChecks, ListOrdered, Quote, Strikethrough, Table, type LucideIcon } from 'lucide-react';
import type { KeyboardEvent, ReactNode, RefObject } from 'react';
import { diffRange, insertBlock, insertLink, prefixLines, wrap, type Edit } from '../lib/markdown-edit';

/**
 * Writing Markdown without remembering it (Plan CC: shared by the article and the document editors). Edits go
 * through the browser's own insert command, so Ctrl+Z and Ctrl+Shift+Z undo and redo them like typing.
 */

export type MarkdownEdit = (text: string, start: number, end: number) => Edit;

/** `apply(edit)` for one textarea: only the changed stretch is replaced, the selection put back after. */
export function useMarkdownApply(area: RefObject<HTMLTextAreaElement | null>, value: string, setValue: (text: string) => void) {
  const replace = (r: Edit) => {
    const el = area.current;
    if (!el) return setValue(r.text);
    const d = diffRange(el.value, r.text);
    el.focus();
    el.setSelectionRange(d.start, d.end);
    const done = d.start === d.end && d.text === '' ? true : document.execCommand('insertText', false, d.text);
    // A browser without the command (or refusing it) still gets the text, only without undo.
    if (!done || el.value !== r.text) setValue(r.text);
    requestAnimationFrame(() => el.setSelectionRange(r.start, r.end));
  };
  const apply = (fn: MarkdownEdit) => {
    const el = area.current;
    const text = el?.value ?? value;
    replace(fn(text, el?.selectionStart ?? text.length, el?.selectionEnd ?? text.length));
  };
  return { apply, replace };
}

/** Ctrl+B and Ctrl+I (Cmd on a Mac) in the textarea, as the buttons' labels say. */
export function markdownShortcut(e: KeyboardEvent<HTMLTextAreaElement>, apply: (fn: MarkdownEdit) => void): void {
  if (!(e.ctrlKey || e.metaKey)) return;
  const k = e.key.toLowerCase();
  if (k === 'b') {
    e.preventDefault();
    apply((t, s, en) => wrap(t, s, en, '**', 'chữ đậm'));
  }
  if (k === 'i') {
    e.preventDefault();
    apply((t, s, en) => wrap(t, s, en, '_', 'chữ nghiêng'));
  }
}

export function ToolButton({ icon: Icon, label, onClick, disabled }: { icon: LucideIcon; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()} // keep the textarea's selection
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-navy-700 dark:hover:text-white"
    >
      <Icon size={17} />
    </button>
  );
}

export const ToolDivider = () => <span aria-hidden className="mx-1 h-5 w-px bg-slate-200 dark:bg-navy-600" />;

/**
 * The text tools every Markdown editor has; `onLink` opens an editor's own link dialog (the plain insert puts
 * `[chữ](https://)` at the caret, to finish the address). `children` are an editor's own tools, after a divider.
 */
export function MarkdownToolbar({ apply, onLink, children }: { apply: (fn: MarkdownEdit) => void; onLink?: () => void; children?: ReactNode }) {
  const link = onLink ?? (() => apply((t, s, e) => insertLink(t, s, e, t.slice(s, e) || 'liên kết', 'https://')));
  return (
    <div className="flex flex-wrap items-center gap-0.5 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-navy-600 dark:bg-navy-900" role="toolbar" aria-label="Định dạng">
      <ToolButton icon={Bold} label="In đậm (Ctrl+B)" onClick={() => apply((t, s, e) => wrap(t, s, e, '**', 'chữ đậm'))} />
      <ToolButton icon={Italic} label="In nghiêng (Ctrl+I)" onClick={() => apply((t, s, e) => wrap(t, s, e, '_', 'chữ nghiêng'))} />
      <ToolButton icon={Strikethrough} label="Gạch ngang" onClick={() => apply((t, s, e) => wrap(t, s, e, '~~', 'chữ gạch'))} />
      <ToolDivider />
      <ToolButton icon={Heading2} label="Tiêu đề mục" onClick={() => apply((t, s, e) => prefixLines(t, s, e, '## '))} />
      <ToolButton icon={Heading3} label="Tiêu đề nhỏ" onClick={() => apply((t, s, e) => prefixLines(t, s, e, '### '))} />
      <ToolButton icon={List} label="Danh sách" onClick={() => apply((t, s, e) => prefixLines(t, s, e, '- '))} />
      <ToolButton icon={ListOrdered} label="Danh sách đánh số" onClick={() => apply((t, s, e) => prefixLines(t, s, e, '', true))} />
      <ToolButton icon={ListChecks} label="Danh sách việc" onClick={() => apply((t, s, e) => prefixLines(t, s, e, '- [ ] '))} />
      <ToolButton icon={Quote} label="Trích dẫn" onClick={() => apply((t, s, e) => prefixLines(t, s, e, '> '))} />
      <ToolButton icon={Table} label="Bảng" onClick={() => apply((t, s, e) => insertBlock(t, s, e, '| Cột 1 | Cột 2 |\n| --- | --- |\n|  |  |', 'Cột 1'))} />
      <ToolButton icon={Link2} label="Liên kết" onClick={link} />
      {children && (
        <>
          <ToolDivider />
          {children}
        </>
      )}
    </div>
  );
}
