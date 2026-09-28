import { MAIL_PRESETS, friendlyError, type CampaignStatus, type MailPreset } from '@hbac/contract';
import { Loader2, Mail, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import * as ui from '../../components/ui/styles';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useCampaigns, useCreateCampaign } from '../../services/mail-queries';

export const STATUS_LABEL: Record<CampaignStatus, string> = { draft: 'Nháp', sending: 'Đang gửi', paused: 'Tạm dừng', done: 'Đã gửi' };
export const STATUS_CLASS: Record<CampaignStatus, string> = {
  draft: 'bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-300',
  sending: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300',
  paused: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  done: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
};

const PRESETS = Object.entries(MAIL_PRESETS) as Array<[MailPreset, (typeof MAIL_PRESETS)[MailPreset]]>;

/** A new campaign from one of the club's four starting points, or blank. */
function NewCampaign({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const create = useCreateCampaign();
  const [preset, setPreset] = useState<MailPreset | ''>('event');
  const [name, setName] = useState('');

  const submit = async () => {
    const p = preset ? MAIL_PRESETS[preset] : null;
    try {
      const { id } = await create.mutateAsync({ name: name.trim() || p?.label || 'Đợt gửi mới', subject: p?.subject ?? '', body: p?.body ?? '' });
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
            {[...PRESETS.map(([k, p]) => [k, p.label] as const), ['', 'Trống'] as const].map(([k, label]) => (
              <button key={k || 'blank'} type="button" role="radio" aria-checked={preset === k} onClick={() => setPreset(k)}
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

/** Gửi mail (Plan AB): campaigns to a list; forms that send by themselves come in part 2. */
export function MailPage() {
  const { data, isPending } = useCampaigns();
  const [creating, setCreating] = useState(false);

  return (
    <div className="mx-auto max-w-5xl space-y-4" data-testid="mail-page">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800 dark:text-slate-100">
          <Mail size={20} className="text-brand-600 dark:text-brand-400" /> Gửi mail
        </h2>
        <button type="button" onClick={() => setCreating(true)} className={ui.button.primary}>
          <Plus size={16} /> Tạo đợt gửi
        </button>
      </div>

      <div className={`${ui.card} !p-0 overflow-hidden`}>
        {isPending ? (
          <Loader2 size={22} className="mx-auto my-10 animate-spin text-brand-500" />
        ) : !data?.length ? (
          <p className="px-4 py-10 text-center text-sm text-slate-400">Chưa có đợt gửi nào.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-navy-700">
            {data.map((c) => (
              <li key={c.id}>
                <Link to={`/mail/${c.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 transition-colors hover:bg-slate-50 dark:hover:bg-navy-700/50">
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_CLASS[c.status]}`}>{STATUS_LABEL[c.status]}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{c.name}</span>
                    <span className="block truncate text-xs text-slate-400">{c.subject || 'Chưa có tiêu đề'} · {c.createdByName}</span>
                  </span>
                  <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {c.status === 'draft' ? `${c.total} người` : `${c.sent}/${c.total} đã gửi${c.failed ? ` · ${c.failed} lỗi` : ''}`}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      {creating && <NewCampaign onClose={() => setCreating(false)} />}
    </div>
  );
}
