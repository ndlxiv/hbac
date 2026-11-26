import { starterMailHtml, type MailFormat, type MailStyle, type MailSender } from '@hbac/contract';
import { Check, FilePlus2, LayoutTemplate } from 'lucide-react';
import { useAppData } from '../../services/queries';
import { useMailTemplates } from '../../services/mail-queries';
import { MailThumb } from './MailBodyHtml';

/**
 * The club's templates as cards showing what each says (Plan AW), and the club's own frame: chosen when a
 * campaign is created, and again on its Mẫu step (Plan CE C).
 */
export interface TemplateChoice {
  key: number | 'blank';
  /** The template's id, or null for the club's frame. */
  templateId: number | null;
  name: string;
  subject: string;
  body: string;
  format: MailFormat;
  style?: MailStyle;
  /** Who a campaign from it is from and how it ends (Plan CG 5). */
  sender?: MailSender;
}

export function useTemplateChoices(): { choices: TemplateChoice[]; loading: boolean; club: string } {
  const { data: templates, isPending } = useMailTemplates();
  const club = useAppData().data?.settings.configs.find((x) => x.key === 'CLUB_NAME')?.value?.toString() || 'HBAC';
  const choices: TemplateChoice[] = [
    ...(templates ?? []).map((t) => ({ key: t.id, templateId: t.id, name: t.name, subject: t.subject, body: t.body, format: t.format, style: t.style, sender: t.sender })),
    { key: 'blank' as const, templateId: null, name: 'Khung CLB', subject: '', body: starterMailHtml(club), format: 'html' as const },
  ];
  return { choices, loading: isPending, club };
}

export function TemplateCards({ choices, loading, value, onChange, label = 'Mẫu mail' }: {
  choices: TemplateChoice[];
  loading: boolean;
  value: number | 'blank' | null;
  onChange: (c: TemplateChoice) => void;
  label?: string;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={label} aria-busy={loading}>
      {/* The club's templates are on their way: the cards wait for them, never a lone "Khung CLB". */}
      {loading && [0, 1].map((i) => <div key={i} className="min-h-24 animate-pulse rounded-xl bg-slate-100 dark:bg-navy-700" />)}
      {!loading && choices.map((t) => (
        <button key={t.key} type="button" role="radio" aria-checked={value === t.key} onClick={() => onChange(t)}
          className={`flex min-h-24 min-w-0 flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
            value === t.key ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500 dark:bg-brand-500/10' : 'border-slate-200 hover:border-slate-300 dark:border-navy-600 dark:hover:border-navy-500'
          }`}>
          <span className="flex w-full items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
            {t.key === 'blank' ? <FilePlus2 size={15} className="shrink-0 text-slate-500" /> : <LayoutTemplate size={15} className="shrink-0 text-brand-700 dark:text-brand-400" />}
            <span className="min-w-0 flex-1 truncate">{t.name}</span>
            {value === t.key && <Check size={15} className="shrink-0 text-brand-700 dark:text-brand-300" />}
          </span>
          <span className="w-full truncate text-xs font-semibold text-slate-600 dark:text-slate-300">{t.key === 'blank' ? 'Khung mail của CLB, sửa được mọi chỗ' : t.subject}</span>
          <MailThumb body={t.body} format={t.format} />
        </button>
      ))}
    </div>
  );
}
