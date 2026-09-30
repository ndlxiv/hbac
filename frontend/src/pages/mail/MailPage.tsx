import { foldText, friendlyError, type CampaignStatus } from '@hbac/contract';
import { Loader2, Mail, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { FormsPanel } from './FormsPanel';
import { TemplatesPanel } from './TemplatesPanel';
import * as ui from '../../components/ui/styles';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useCampaigns, useCreateCampaign, useMailTemplates } from '../../services/mail-queries';
import { Spinner } from '../../components/ui/Spinner';

export const STATUS_LABEL: Record<CampaignStatus, string> = { draft: 'Nháp', sending: 'Đang gửi', paused: 'Tạm dừng', done: 'Đã gửi' };
export const STATUS_CLASS: Record<CampaignStatus, string> = {
  draft: 'bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-300',
  sending: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300',
  paused: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  done: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
};


/** A new campaign from one of the club's templates (Plan AM, kept in Mẫu mail), or blank. */
function NewCampaign({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const create = useCreateCampaign();
  const { data: templates } = useMailTemplates();
  const [picked, setPicked] = useState<number | 'blank' | null>(null);
  const preset = picked ?? templates?.[0]?.id ?? 'blank';
  const [name, setName] = useState('');

  const submit = async () => {
    const p = preset === 'blank' ? null : (templates?.find((t) => t.id === preset) ?? null);
    try {
      const { id } = await create.mutateAsync({ name: name.trim() || p?.name || 'Đợt gửi mới', subject: p?.subject ?? '', body: p?.body ?? '', style: p?.style });
      navigate(`/mail/${id}`);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-label="Tạo đợt gửi">
      <div className="overlay-in absolute inset-0 bg-navy-950/50" onClick={onClose} />
      <form
        onSubmit={(e) => { e.preventDefault(); void submit(); }}
        className="modal-in relative w-full max-w-md space-y-4 rounded-t-3xl bg-white p-5 shadow-2xl dark:bg-navy-800 sm:rounded-3xl"
      >
        <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">Tạo đợt gửi</h3>
        <div>
          <label htmlFor="campaign-name" className={ui.label}>Tên đợt gửi (chỉ ban quản lý thấy)</label>
          <input id="campaign-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ví dụ: Xác nhận đăng ký HBAAC 2026" className={ui.field} autoFocus />
        </div>
        <div>
          <p className={ui.label}>Bắt đầu từ mẫu</p>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Mẫu mail">
            {[...(templates ?? []).map((t) => [t.id, t.name] as const), ['blank', 'Trống'] as const].map(([k, label]) => (
              <button key={k} type="button" role="radio" aria-checked={preset === k} onClick={() => setPicked(k)}
                className={`min-h-11 rounded-xl border px-3 text-sm font-semibold transition-colors ${preset === k ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300' : 'border-slate-200 text-slate-600 hover:border-slate-300 dark:border-navy-600 dark:text-slate-300'}`}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className={`${ui.button.secondary} flex-1`}>Huỷ</button>
          <button type="submit" disabled={create.isPending} className={`${ui.button.primary} flex-1`}>
            {create.isPending ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} Tạo
          </button>
        </div>
      </form>
    </div>
  );
}

/** Gửi mail (Plan AB): campaigns to a list, and forms that mail by themselves (?tab=forms). */
export function MailPage() {
  const { data, isPending } = useCampaigns();
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState('');
  const shown = (data ?? []).filter((c) => !q.trim() || foldText(`${c.name} ${c.subject}`).includes(foldText(q.trim())));
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'forms' ? 'forms' : params.get('tab') === 'templates' ? 'templates' : 'campaigns';

  return (
    <div className="mx-auto max-w-5xl space-y-4" data-testid="mail-page">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800 dark:text-slate-100">
          <Mail size={20} className="text-brand-600 dark:text-brand-400" /> Gửi mail
        </h2>
        {tab === 'campaigns' && (
          <button type="button" onClick={() => setCreating(true)} className={ui.button.primary}>
            <Plus size={16} /> Tạo đợt gửi
          </button>
        )}
      </div>

      <div role="tablist" aria-label="Gửi mail" className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-navy-800">
        {([['campaigns', 'Đợt gửi'], ['forms', 'Form tự động'], ['templates', 'Mẫu mail']] as const).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setParams(k === 'campaigns' ? {} : { tab: k }, { replace: true })}
            className={`min-h-9 flex-1 rounded-lg px-3 text-sm font-bold transition-colors ${tab === k ? 'bg-white text-brand-700 shadow-sm dark:bg-navy-700 dark:text-brand-300' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'templates' ? <TemplatesPanel /> : tab === 'forms' ? <FormsPanel /> : (
      <div className="space-y-3">
      {(data?.length ?? 0) > 5 && (
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm đợt gửi" aria-label="Tìm đợt gửi" className={`${ui.field} pl-9`} />
        </div>
      )}
      <div className={`${ui.card} !p-0 overflow-hidden`}>
        {isPending ? (
          <Spinner />
        ) : !shown.length ? (
          <p className="px-4 py-10 text-center text-sm text-slate-400">{data?.length ? 'Không có đợt gửi nào khớp.' : 'Chưa có đợt gửi nào.'}</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-navy-700">
            {shown.map((c) => (
              <li key={c.id}>
                <Link to={`/mail/${c.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 transition-colors hover:bg-slate-50 dark:hover:bg-navy-700/50">
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_CLASS[c.status]}`}>{STATUS_LABEL[c.status]}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{c.name}</span>
                    <span className="block truncate text-xs text-slate-400">
                      {c.subject || 'Chưa có tiêu đề'} · {c.createdByName} · {new Date(c.createdAt).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
                    </span>
                  </span>
                  <span className="flex w-28 shrink-0 flex-col items-end gap-1">
                    <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      {c.status === 'draft' ? `${c.total} người` : `${c.sent}/${c.total} đã gửi${c.failed ? ` · ${c.failed} lỗi` : ''}`}
                    </span>
                    {c.status !== 'draft' && c.total > 0 && (
                      <span className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-navy-700" aria-hidden>
                        <span className="h-full bg-brand-500" style={{ width: `${(c.sent / c.total) * 100}%` }} />
                        <span className="h-full bg-rose-400" style={{ width: `${(c.failed / c.total) * 100}%` }} />
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      </div>
      )}
      {creating && <NewCampaign onClose={() => setCreating(false)} />}
    </div>
  );
}
