import { Loader2 } from 'lucide-react';
import { useSettingsDirty } from './settings-actions';
import type { ReactNode } from 'react';
import * as ui from '../../components/ui/styles';

/**
 * The pieces every section of Cài đặt is built from (Plan BJ, in the account dialog's language):
 * a white card, rows inside it with the setting's name and a line at the left and its value or
 * field at the right (stacked on a phone), and a bar at the card's foot to save.
 */
export function SettingsCard({ label, children, footer }: { label?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    // No overflow-hidden: a row's ⋯ menu must open past the card's edge. The save bar rounds its own corners.
    <section aria-label={label} className="rounded-2xl border border-slate-200 bg-white dark:border-navy-700 dark:bg-navy-800">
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
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  htmlFor?: string;
  align?: 'center' | 'start';
  children: ReactNode;
}) {
  return (
    <div
      className={`grid gap-2.5 border-b border-slate-100 px-4 py-4 last:border-b-0 sm:px-6 sm:py-5 lg:grid-cols-2 lg:gap-6 dark:border-navy-700 ${align === 'start' ? 'lg:items-start' : 'lg:items-center'}`}
    >
      <div>
        {htmlFor ? (
          <label htmlFor={htmlFor} className="text-sm font-semibold text-slate-900 dark:text-slate-100">{label}</label>
        ) : (
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{label}</p>
        )}
        {hint && <p className="mt-1 text-[13px] leading-5 text-slate-500 dark:text-slate-400">{hint}</p>}
      </div>
      <div className="min-w-0">{children}</div>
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
}: {
  dirty: boolean;
  saving: boolean;
  onSave: () => void;
  onReset?: () => void;
  saveLabel?: string;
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
        <button type="button" onClick={onSave} disabled={!dirty || saving} className={ui.button.primarySm}>
          {saving && <Loader2 size={16} className="animate-spin" aria-hidden />} {saveLabel}
        </button>
      </span>
    </div>
  );
}
