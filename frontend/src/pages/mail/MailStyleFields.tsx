import { DEFAULT_MAIL_ACCENT, MAIL_STYLE_LIMITS, type MailStyle } from '@hbac/contract';
import { Check } from 'lucide-react';
import * as ui from '../../components/ui/styles';

/** Colours that read well as a bar with white text (Plan AM); any other can be picked. */
const SWATCHES = ['#0ea5e9', '#1e3a8a', '#0f766e', '#15803d', '#b45309', '#be123c', '#7c3aed', '#334155'];

/**
 * A mail's frame (Plan AM): the accent colour of its top bar and buttons, the
 * bar's text, and a line of the sender's above the footer. Empty keeps the
 * defaults (the club's name on sky blue). The server checks it all again.
 */
export function MailStyleFields({ value, onChange, club, disabled = false }: { value: MailStyle; onChange: (s: MailStyle) => void; club: string; disabled?: boolean }) {
  const accent = value.accent || DEFAULT_MAIL_ACCENT;
  const set = (patch: Partial<MailStyle>) => onChange({ ...value, ...patch });
  return (
    <div className="space-y-3" data-testid="mail-style">
      <div>
        <p className={ui.label}>Màu nhấn (thanh trên cùng và nút bấm)</p>
        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Màu nhấn">
          {SWATCHES.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={accent === c}
              aria-label={`Màu ${c}`}
              disabled={disabled}
              onClick={() => set({ accent: c === DEFAULT_MAIL_ACCENT ? '' : c })}
              className="flex h-8 w-8 items-center justify-center rounded-full ring-offset-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 disabled:opacity-50 dark:ring-offset-navy-800"
              style={{ backgroundColor: c }}
            >
              {accent === c && <Check size={16} color="white" />}
            </button>
          ))}
          <label className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <input type="color" value={accent} disabled={disabled} onChange={(e) => set({ accent: e.target.value })} aria-label="Chọn màu khác" className="h-8 w-10 cursor-pointer rounded border-0 bg-transparent p-0" />
            Màu khác
          </label>
        </div>
      </div>
      <label className="block">
        <span className={ui.label}>Dòng trên cùng</span>
        <input value={value.header} onChange={(e) => set({ header: e.target.value })} maxLength={MAIL_STYLE_LIMITS.header} placeholder={club} disabled={disabled} className={ui.field} />
      </label>
      <label className="block">
        <span className={ui.label}>Dòng cuối thư (chữ ký, địa chỉ; không bắt buộc)</span>
        <textarea value={value.footer} onChange={(e) => set({ footer: e.target.value })} maxLength={MAIL_STYLE_LIMITS.footer} rows={2} disabled={disabled} className={`${ui.field} resize-none`} />
      </label>
    </div>
  );
}
