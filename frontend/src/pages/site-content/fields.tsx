import { AlertTriangle, ArrowDown, ArrowUp, Loader2, Plus, Trash2 } from 'lucide-react';
import { useSettingsDirty } from '../settings/settings-actions';
import type { ReactNode } from 'react';
import * as ui from '../../components/ui/styles';

/** Small form building blocks for the site-content editor. */

export const INPUT = ui.field;

export function Field({
  label,
  value,
  onChange,
  max,
  multiline = false,
  placeholder,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  max?: number;
  multiline?: boolean;
  placeholder?: string;
  type?: 'text' | 'url' | 'datetime-local';
}) {
  return (
    <label className="block">
      <span className="mb-1 flex items-baseline justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
        {label}
        {max && value.length > max * 0.8 && (
          <span className={`font-normal ${value.length > max ? 'text-rose-600' : 'text-slate-500 dark:text-slate-400'}`}>
            {value.length}/{max}
          </span>
        )}
      </span>
      {multiline ? (
        <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={3} placeholder={placeholder} className={INPUT} />
      ) : (
        <input type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={INPUT} />
      )}
    </label>
  );
}

export function Card({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    // A title over a line, then the fields (as drawn, Plan BF).
    <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm dark:border-navy-700 dark:bg-navy-800">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3.5 sm:px-5 dark:border-navy-700">
        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">{title}</h3>
        {action}
      </div>
      <div className="space-y-3 p-4 sm:p-5">{children}</div>
    </section>
  );
}

/** One editable row of a list, with move and remove controls. */
export function Row({
  index,
  count,
  onMove,
  onRemove,
  canRemove = true,
  children,
}: {
  index: number;
  count: number;
  onMove?: (dir: -1 | 1) => void;
  onRemove?: () => void;
  canRemove?: boolean;
  children: ReactNode;
}) {
  const btn =
    'rounded-lg p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 disabled:opacity-30 dark:hover:bg-navy-700 dark:hover:text-slate-200';
  return (
    <div className="flex gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-navy-700 dark:bg-navy-900" data-testid="content-row">
      <span className="mt-2 w-5 shrink-0 text-center text-xs font-bold text-slate-500 dark:text-slate-400">{index + 1}</span>
      <div className="min-w-0 flex-1 space-y-2">{children}</div>
      <div className="flex shrink-0 flex-col gap-0.5">
        {onMove && (
          <>
            <button type="button" onClick={() => onMove(-1)} disabled={index === 0} aria-label="Lên trên" className={btn}>
              <ArrowUp size={14} />
            </button>
            <button type="button" onClick={() => onMove(1)} disabled={index === count - 1} aria-label="Xuống dưới" className={btn}>
              <ArrowDown size={14} />
            </button>
          </>
        )}
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            disabled={!canRemove}
            aria-label="Xoá dòng"
            className="rounded-lg p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 disabled:opacity-30 dark:hover:bg-rose-500/10"
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>
    </div>
  );
}

export function AddButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 py-2 text-xs font-semibold text-slate-500 hover:border-brand-400 hover:text-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 disabled:opacity-40 dark:border-navy-600 dark:text-slate-300 dark:hover:text-brand-300"
    >
      <Plus size={14} /> {label}
    </button>
  );
}

/** Sticky footer: who saved last, whether there are unsaved edits, and Save. */
/**
 * Unsaved changes, as drawn (Plan BF): an amber bar above the tabs, Hoàn tác and Lưu at its right,
 * that stays in view while the form scrolls. Nothing when there is nothing to save; who last saved
 * the section is said under Cài đặt's title.
 */
export function SaveBar({
  dirty,
  busy,
  onSave,
  onReset,
}: {
  dirty: boolean;
  busy: boolean;
  onSave: () => void;
  onReset: () => void;
}) {
  useSettingsDirty(dirty);
  if (!dirty && !busy) return null;
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 md:sticky md:top-0 md:z-10 dark:border-amber-500/30 dark:bg-amber-950">
      <p className="flex items-center gap-2 text-sm font-semibold text-amber-800 dark:text-amber-200">
        <AlertTriangle size={16} aria-hidden /> Có thay đổi chưa lưu
      </p>
      <div className="flex gap-2">
        <button type="button" onClick={onReset} disabled={!dirty || busy} className={ui.button.secondarySm}>
          Hoàn tác
        </button>
        <button type="button" onClick={onSave} disabled={!dirty || busy} className={ui.button.primarySm}>
          {busy && <Loader2 size={15} className="animate-spin" aria-hidden />} Lưu
        </button>
      </div>
    </div>
  );
}
