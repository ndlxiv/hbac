import { Loader2 } from 'lucide-react';
import { useSettingsDirty } from './settings-actions';
import type { ReactNode } from 'react';
import * as ui from '../../components/ui/styles';

/**
 * The pieces every section of Cài đặt is built from (Plan BJ, in the account dialog's language):
 * a white card, rows inside it with the setting's name and a line at the left and its value or
 * field at the right (stacked on a phone), and a bar at the card's foot to save.
 */
export function SettingsCard({ label, title, children, footer }: { label?: string; title?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    // No overflow-hidden: a row's ⋯ menu must open past the card's edge. The save bar rounds its own corners.
    // A title (28/11/2026) names a group of rows when a section holds several cards (Hồ sơ: Tài khoản, Trong CLB).
    <section aria-label={title ? undefined : label} className="rounded-2xl border border-slate-200 bg-white dark:border-navy-700 dark:bg-navy-800">
      {title && <h3 className="border-b border-slate-100 px-4 pb-3 pt-4 text-xs font-bold uppercase tracking-wide text-slate-500 sm:px-6 dark:border-navy-700 dark:text-slate-400">{title}</h3>}
      {children}
      {footer}
    </section>
  );
}

export function SettingsRow({
  label,
  hint,
  htmlFor,
  align = 'center',
  end = false,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  htmlFor?: string;
  align?: 'center' | 'start';
  /** One small control (a switch, a button) sits at the right edge, as in every settings screen; fields fill the column. */
  end?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      // A row with one small control keeps it beside its name on a phone too: stacked, a switch sat alone on a line.
      className={`grid border-b border-slate-100 px-4 py-4 last:border-b-0 sm:px-6 sm:py-5 dark:border-navy-700 ${end ? 'grid-cols-[minmax(0,1fr)_auto] items-center gap-4 lg:gap-6' : `gap-2.5 lg:grid-cols-2 lg:gap-6 ${align === 'start' ? 'lg:items-start' : 'lg:items-center'}`}`}
    >
      <div>
        {htmlFor ? (
          <label htmlFor={htmlFor} className="text-sm font-semibold text-slate-900 dark:text-slate-100">{label}</label>
        ) : (
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{label}</p>
        )}
        {hint && <p className="mt-1 text-[13px] leading-5 text-slate-500 dark:text-slate-400">{hint}</p>}
      </div>
      <div className={end ? 'flex justify-end' : 'min-w-0'}>{children}</div>
    </div>
  );
}

/** The card's foot: what is unsaved at the left, Huỷ and the save button at the right; both off until something changed. */
export function SaveBar({
  dirty,
  saving,
  onSave,
  onReset,
  saveLabel = 'Lưu thay đổi',
  testId,
}: {
  dirty: boolean;
  saving: boolean;
  onSave: () => void;
  onReset?: () => void;
  saveLabel?: string;
  testId?: string;
}) {
  useSettingsDirty(dirty);
  return (
    <div className="flex items-center justify-between gap-3 rounded-b-2xl border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-6 dark:border-navy-700 dark:bg-navy-900/60">
      <span className="text-[13px] text-slate-500 dark:text-slate-400" aria-live="polite">
        {dirty ? 'Có thay đổi chưa lưu' : ''}
      </span>
      <span className="flex gap-2.5">
        {onReset && (
          <button type="button" onClick={onReset} disabled={!dirty || saving} className={ui.button.secondarySm}>
            Huỷ
          </button>
        )}
        <button type="button" onClick={onSave} disabled={!dirty || saving} className={ui.button.primarySm} data-testid={testId}>
          {saving && <Loader2 size={16} className="animate-spin" aria-hidden />} {saveLabel}
        </button>
      </span>
    </div>
  );
}
