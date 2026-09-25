import { ArrowDown, ArrowUp, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';

/** Small form building blocks for the site-content editor. */

export const INPUT =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-600 dark:bg-navy-900 dark:text-slate-100';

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
          <span className={`font-normal ${value.length > max ? 'text-rose-500' : 'text-slate-400'}`}>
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

export function Card({ title, hint, children, action }: { title: string; hint?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">{title}</h3>
          {hint && <p className="mt-0.5 text-xs text-slate-400">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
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
    'rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-30 dark:hover:bg-navy-700 dark:hover:text-slate-200';
  return (
    <div className="flex gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-navy-700 dark:bg-navy-900" data-testid="content-row">
      <span className="mt-2 w-5 shrink-0 text-center text-xs font-bold text-slate-400">{index + 1}</span>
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
            className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-30 dark:hover:bg-rose-500/10"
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
      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 py-2 text-xs font-semibold text-slate-500 hover:border-brand-400 hover:text-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-40 dark:border-navy-600 dark:text-slate-300 dark:hover:text-brand-300"
    >
      <Plus size={14} /> {label}
    </button>
  );
}

/** Sticky footer: who saved last, whether there are unsaved edits, and Save. */
export function SaveBar({
  dirty,
  busy,
  onSave,
  onReset,
  updated,
}: {
  dirty: boolean;
  busy: boolean;
  onSave: () => void;
  onReset: () => void;
  updated: { by: string | null; at: string } | null;
}) {
  return (
    // Sticky only on desktop: on a phone the bottom nav and the keyboard leave
    // no room, and a floating bar would sit on top of the fields being edited.
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-lg md:sticky md:bottom-4 md:z-10 md:bg-white/95 md:backdrop-blur dark:border-navy-700 dark:bg-navy-800 md:dark:bg-navy-800/95">
      <p className="text-xs text-slate-500 dark:text-slate-400">
        {dirty ? (
          <span className="font-semibold text-amber-600 dark:text-amber-400">Có thay đổi chưa lưu</span>
        ) : updated ? (
          <>Sửa lần cuối: {updated.by ?? 'không rõ'} · {new Date(updated.at).toLocaleString('vi-VN')}</>
        ) : (
          'Đang dùng nội dung mặc định'
        )}
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onReset}
          disabled={!dirty || busy}
          className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-40 dark:bg-navy-700 dark:text-slate-200 dark:hover:bg-navy-600"
        >
          Hoàn tác
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={!dirty || busy}
          className="flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-40"
        >
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Lưu
        </button>
      </div>
    </div>
  );
}
