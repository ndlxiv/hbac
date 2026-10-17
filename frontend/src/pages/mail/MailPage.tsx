import { friendlyError, starterMailHtml, type CampaignStatus, type CampaignSummary, type MailFormat } from '@hbac/contract';
import { Check, ClipboardList, Copy, FilePlus2, LayoutTemplate, Loader2, Mail, Pause, Play, Plus, Search, Send, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { FilterPills } from '../../components/ui/FilterPills';
import { dayVN } from '../../lib/format';
import { Tabs } from '../../components/ui/Tabs';
import { useConfirm } from '../../contexts/confirm';
import { filterCampaigns, statusCounts, type CampaignFilter } from './campaign-list';
import { useAppData } from '../../services/queries';
import { FormsPanel } from './FormsPanel';
import { TemplatesPanel } from './TemplatesPanel';
import { MailThumb } from './MailBodyHtml';
import * as ui from '../../components/ui/styles';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useCampaignAction, useCampaigns, useCreateCampaign, useMailTemplates } from '../../services/mail-queries';
import { Spinner } from '../../components/ui/Spinner';
import { useModal } from '../../hooks/use-modal';

export const STATUS_LABEL: Record<CampaignStatus, string> = { draft: 'Nháp', sending: 'Đang gửi', paused: 'Tạm dừng', done: 'Đã gửi' };
export const STATUS_CLASS: Record<CampaignStatus, string> = {
  draft: 'bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-300',
  sending: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300',
  paused: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  done: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
};


/** A new campaign from one of the club's templates (Plan AM, kept in Mẫu mail), or blank: each a card showing what it says (Plan AW). */
function NewCampaign({ onClose }: { onClose: () => void }) {
  const dialogRef = useModal<HTMLDivElement>(onClose);
  const navigate = useNavigate();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const create = useCreateCampaign();
  const { data: templates, isPending: loadingTemplates } = useMailTemplates();
  const [picked, setPicked] = useState<number | 'blank' | null>(null);
  const preset = picked ?? templates?.[0]?.id ?? 'blank';
  const [name, setName] = useState('');
  const club = useAppData().data?.settings.configs.find((x) => x.key === 'CLUB_NAME')?.value?.toString() || 'HBAC';


  const submit = async () => {
    const p = preset === 'blank' ? null : (templates?.find((t) => t.id === preset) ?? null);
    try {
      // Every campaign starts from a template (Plan AZ): one of the club's, remembered so changes can
      // be saved back to it, or the club's own frame. A Markdown template is written out in HTML on save.
      const { id } = await create.mutateAsync(p
        ? { name: name.trim() || p.name, subject: p.subject, body: p.body, style: p.style, format: p.format, templateId: p.id }
        : { name: name.trim() || 'Đợt gửi mới', subject: '', body: starterMailHtml(club), format: 'html' });
      navigate(`/mail/${id}`);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  const cards: Array<{ key: number | 'blank'; name: string; subject: string; body: string; format: MailFormat }> = [
    ...(templates ?? []).map((t) => ({ key: t.id, name: t.name, subject: t.subject, body: t.body, format: t.format })),
    { key: 'blank' as const, name: 'Khung CLB', subject: 'Khung mail của CLB, sửa được mọi chỗ', body: starterMailHtml(club), format: 'html' as const },
  ];

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center p-0 sm:items-center sm:p-4" ref={dialogRef} role="dialog" aria-modal="true" aria-label="Tạo đợt gửi">
      <div className="overlay-in absolute inset-0 bg-navy-950/50" onClick={onClose} />
      <form
        onSubmit={(e) => { e.preventDefault(); void submit(); }}
        className="modal-in relative flex max-h-[92dvh] w-full max-w-3xl flex-col rounded-t-3xl bg-white shadow-2xl dark:bg-navy-800 sm:rounded-3xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-4 dark:border-navy-700">
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">Tạo đợt gửi</h3>
          <button type="button" onClick={onClose} aria-label="Đóng" className={ui.iconButton}><X size={18} /></button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          <div>
            <label htmlFor="campaign-name" className={ui.label}>Tên đợt gửi (chỉ ban quản lý thấy)</label>
            <input id="campaign-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ví dụ: Xác nhận đăng ký HBAAC 2026" className={ui.field} autoFocus />
          </div>
          <div>
            <p className={ui.label}>Bắt đầu từ</p>
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Mẫu mail" aria-busy={loadingTemplates}>
              {/* The club's templates are on their way: the cards wait for them, never a lone "Khung CLB". */}
              {loadingTemplates && [0, 1].map((i) => <div key={i} className="min-h-24 animate-pulse rounded-xl bg-slate-100 dark:bg-navy-700" />)}
              {!loadingTemplates && cards.map((t) => (
                <button key={t.key} type="button" role="radio" aria-checked={preset === t.key} onClick={() => setPicked(t.key)}
                  className={`flex min-h-24 min-w-0 flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
                    preset === t.key ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500 dark:bg-brand-500/10' : 'border-slate-200 hover:border-slate-300 dark:border-navy-600 dark:hover:border-navy-500'
                  }`}>
                  <span className="flex w-full items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
                    {t.key === 'blank' ? <FilePlus2 size={15} className="shrink-0 text-slate-500" /> : <LayoutTemplate size={15} className="shrink-0 text-brand-700 dark:text-brand-400" />}
                    <span className="min-w-0 flex-1 truncate">{t.name}</span>
                    {preset === t.key && <Check size={15} className="shrink-0 text-brand-700 dark:text-brand-300" />}
                  </span>
                  {t.subject && <span className="w-full truncate text-xs font-semibold text-slate-600 dark:text-slate-300">{t.subject}</span>}
                  <MailThumb body={t.body} format={t.format} />
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="flex gap-2 border-t border-slate-100 px-5 py-4 dark:border-navy-700">
          <button type="button" onClick={onClose} className={`${ui.button.secondary} flex-1 sm:flex-none`}>Huỷ</button>
          <button type="submit" disabled={create.isPending || loadingTemplates} className={`${ui.button.primary} flex-1 sm:ml-auto sm:flex-none`}>
            {create.isPending ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} Tạo và soạn
          </button>
        </div>
      </form>
    </div>
  );
}

/** One campaign in the list: where it stands at a glance, and the quick actions (Plan AW). */
function CampaignRow({ c }: { c: CampaignSummary }) {
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const action = useCampaignAction();
  const [busy, setBusy] = useState<string | null>(null);
  const act = async (kind: 'duplicate' | 'pause' | 'send') => {
    if (kind === 'send' && !(await confirm(`Gửi tiếp "${c.name}" cho ${c.total - c.sent - c.failed} người chưa nhận?`, { title: 'Gửi tiếp', confirmText: 'Gửi tiếp' }))) return;
    setBusy(kind);
    try {
      const r = await action.mutateAsync({ id: c.id, action: kind });
      if (kind === 'duplicate') navigate(`/mail/${(r as { id: number }).id}`);
      else toast.success(kind === 'pause' ? 'Đã tạm dừng' : 'Đang gửi tiếp');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };
  const pct = (n: number) => (c.total ? `${(n / c.total) * 100}%` : '0%');
  const quick = (kind: 'duplicate' | 'pause' | 'send', label: string, Icon: typeof Copy, labelled: boolean) => (
    <button type="button" onClick={() => void act(kind)} disabled={busy !== null} aria-label={`${label}: ${c.name}`} title={label} className={labelled ? `${ui.button.secondarySm} whitespace-nowrap` : ui.iconButton}>
      {busy === kind ? <Loader2 size={16} className="animate-spin" /> : <Icon size={16} />}
      {labelled && <span className="hidden sm:inline">{label}</span>}
    </button>
  );
  const done = c.total ? Math.round((c.sent / c.total) * 100) : 0;
  // As drawn (Plan BD): the name with its state, a progress block with its count, the action that
  // fits the state in words (Tạm dừng, Gửi tiếp, otherwise Nhân bản).
  return (
    <li className="flex items-center gap-2 pr-3 transition-colors hover:bg-slate-50 sm:pr-4 dark:hover:bg-navy-700/50" data-testid="campaign-row">
      <Link to={`/mail/${c.id}`} className="grid min-w-0 flex-1 grid-cols-1 items-center gap-x-6 gap-y-2 py-3.5 pl-4 sm:pl-5 md:grid-cols-[minmax(0,1fr)_13rem]">
        <span className="min-w-0">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-sm font-bold text-slate-800 dark:text-slate-100">{c.name}</span>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${STATUS_CLASS[c.status]}`}>{STATUS_LABEL[c.status]}</span>
          </span>
          <span className="mt-0.5 block truncate text-xs text-slate-500 dark:text-slate-400">
            {c.subject || 'Chưa có tiêu đề'} · {c.createdByName} · {dayVN(c.createdAt)}
          </span>
        </span>
        <span className="flex flex-col gap-1.5">
          <span className="flex items-center justify-between text-xs tabular-nums">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              {c.status === 'draft' ? (c.total ? `${c.total} người nhận` : 'Chưa có người nhận') : `${c.sent}/${c.total} đã gửi${c.failed ? ` · ${c.failed} lỗi` : ''}`}
            </span>
            {c.total > 0 && c.status !== 'draft' && <span className="text-slate-500 dark:text-slate-400">{done}%</span>}
          </span>
          <span className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-navy-700" aria-hidden>
            <span className={`h-full ${c.status === 'done' && !c.failed ? 'bg-emerald-500' : 'bg-brand-600'}`} style={{ width: pct(c.sent) }} />
            <span className="h-full bg-rose-400" style={{ width: pct(c.failed) }} />
          </span>
        </span>
      </Link>
      <span className="flex shrink-0 items-center gap-1">
        {c.status === 'sending' && quick('pause', 'Tạm dừng', Pause, true)}
        {c.status === 'paused' && quick('send', 'Gửi tiếp', Play, true)}
        {quick('duplicate', 'Nhân bản', Copy, c.status !== 'sending' && c.status !== 'paused')}
      </span>
    </li>
  );
}

/** Gửi mail (Plan AB): campaigns to a list, forms that mail by themselves (?tab=forms), templates (?tab=templates). */
export function MailPage() {
  const { data, isPending } = useCampaigns();
  // Read ahead, so "Tạo đợt gửi" opens on the club's templates.
  useMailTemplates();
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<CampaignFilter>('all');
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'forms' ? 'forms' : params.get('tab') === 'templates' ? 'templates' : 'campaigns';
  const all = data ?? [];
  const counts = statusCounts(all);
  const shown = filterCampaigns(all, filter, q);

  return (
    <div className={`${ui.page.manage} ${ui.stack}`} data-testid="mail-page">
      {/* The tabs at the left, the screen's action at the right, on one row (as drawn, Plan BD). */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          label="Gửi mail"
          value={tab}
          onChange={(k) => setParams(k === 'campaigns' ? {} : { tab: k }, { replace: true })}
          items={[
            { key: 'campaigns', label: 'Đợt gửi', icon: Send, count: isPending ? undefined : all.length },
            { key: 'forms', label: 'Form tự động', short: 'Form', icon: ClipboardList },
            { key: 'templates', label: 'Mẫu mail', short: 'Mẫu', icon: LayoutTemplate },
          ]}
        />
        {tab === 'campaigns' && (
          <button type="button" onClick={() => setCreating(true)} className={ui.button.primary}>
            <Plus size={16} /> Tạo đợt gửi
          </button>
        )}
      </div>

      {tab === 'templates' ? <TemplatesPanel /> : tab === 'forms' ? <FormsPanel /> : (
        <div className="space-y-3">
          <div className={`${ui.card} !p-0 overflow-hidden`}>
            {all.length > 0 && (
              <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:px-5 lg:flex-row lg:items-center dark:border-navy-700">
                <FilterPills
                  label="Lọc theo trạng thái"
                  value={filter}
                  onChange={setFilter}
                  items={(['all', 'draft', 'sending', 'paused', 'done'] as const).map((k) => ({ key: k, label: k === 'all' ? 'Tất cả' : STATUS_LABEL[k], count: counts[k] }))}
                />
                <div className="relative lg:ml-auto lg:w-72">
                  <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tên, tiêu đề, người tạo" aria-label="Tìm đợt gửi" className={`${ui.field} pl-9`} />
                </div>
              </div>
            )}
            {isPending ? (
              <Spinner />
            ) : !all.length ? (
              <div className="flex flex-col items-center gap-3 px-4 py-14 text-center">
                <Mail size={32} strokeWidth={1.5} className="text-slate-300 dark:text-slate-600" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Chưa có đợt gửi nào</p>
                <p className="max-w-sm text-sm text-slate-500 dark:text-slate-400">Tạo một đợt, dán danh sách từ Excel hay Google Sheets, soạn nội dung với {'{{Tên cột}}'} rồi gửi thử cho mình trước.</p>
                <button type="button" onClick={() => setCreating(true)} className={ui.button.primary}><Plus size={16} /> Tạo đợt gửi đầu tiên</button>
              </div>
            ) : !shown.length ? (
              <p className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">Không có đợt gửi nào khớp.</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-navy-700">
                {shown.map((c) => <CampaignRow key={c.id} c={c} />)}
              </ul>
            )}
          </div>
        </div>
      )}
      {creating && <NewCampaign onClose={() => setCreating(false)} />}
    </div>
  );
}
