import { friendlyError, starterMailHtml, type CampaignStatus, type CampaignSummary, type MailFormat } from '@hbac/contract';
import { CircleAlert } from 'lucide-react';
import { useAuth } from '../../contexts/auth';
import { Check, Copy, ExternalLink, FilePlus2, Info, LayoutTemplate, Loader2, Mail, Pause, Pencil, Play, Plus, RotateCcw, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { FilterPills } from '../../components/ui/FilterPills';
import { dayVN } from '../../lib/format';
import { Tabs } from '../../components/ui/Tabs';
import { useConfirm } from '../../contexts/confirm';
import { campaignBadge, campaignLine, filterCampaigns, isScheduled, leftToSend, retriedMessage, statusCounts, type CampaignFilter, type CampaignTone } from './campaign-list';
import { MoreMenu } from '../../components/ui/MoreMenu';
import { SelectBox } from '../../components/ui/SelectBox';
import { SelectionHeader } from '../../components/ui/SelectionHeader';
import { SelectToggle } from '../../components/ui/SelectToggle';
import { useAppData } from '../../services/queries';
import { FormsPanel } from './FormsPanel';
import { TemplatesPanel } from './TemplatesPanel';
import { MailThumb } from './MailBodyHtml';
import { AppliedFilter, FilterButton } from '../../components/ui/PhoneFilter';
import * as ui from '../../components/ui/styles';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useCampaignAction, useCampaigns, useCreateCampaign, useMailBudget, useMailForms, useMailTemplates } from '../../services/mail-queries';
import { Spinner } from '../../components/ui/Spinner';
import { useModal } from '../../hooks/use-modal';
import { useMediaQuery } from '../../hooks/use-media-query';
import { PageBar } from '../../components/ui/PageBar';
import { usePaged } from '../../hooks/use-paged';
import { useSelection } from '../../hooks/use-selection';
import { allIn, lockedKind, pickable, someIn } from '../../lib/selection';
import { campaignKind, campaignWhy } from './campaign-bulk';
import { useBulkCampaigns } from './use-bulk-campaigns';

export const STATUS_LABEL: Record<CampaignStatus, string> = { draft: 'Nháp', sending: 'Đang gửi', paused: 'Tạm dừng', done: 'Đã gửi xong' };
export const TONE_CLASS: Record<CampaignTone, string> = {
  draft: 'bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-300',
  scheduled: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300',
  sending: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300',
  paused: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  done: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  partial: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  failed: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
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
function CampaignRow({ c, select }: { c: CampaignSummary; select?: { open: boolean; checked: boolean; why: string; onToggle: () => void } }) {
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const action = useCampaignAction();
  const [busy, setBusy] = useState<string | null>(null);
  const left = leftToSend(c);
  const act = async (kind: 'duplicate' | 'pause' | 'send' | 'retry') => {
    if (kind === 'send' && !(await confirm(`Gửi tiếp "${c.name}" cho ${left} người chưa nhận?`, { title: 'Gửi tiếp', confirmText: 'Gửi tiếp' }))) return;
    setBusy(kind);
    try {
      const r = await action.mutateAsync({ id: c.id, action: kind });
      if (kind === 'duplicate') navigate(`/mail/${(r as { id: number }).id}`);
      else if (kind === 'retry') toast.success(retriedMessage(r as CampaignSummary, c.failed));
      else toast.success(kind === 'pause' ? 'Đã tạm dừng' : 'Đang gửi tiếp');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };
  const pct = (n: number) => (c.total ? `${(n / c.total) * 100}%` : '0%');
  const done = c.total ? Math.round((c.sent / c.total) * 100) : 0;
  const open = () => navigate(`/mail/${c.id}`);
  // As drawn (Plan BF): a small picture of a mail, the name with its state and where it stands,
  // the progress with its count, the one action that fits the state in words, the rest in a ⋯ menu.
  const main =
    c.status === 'sending' ? { label: 'Tạm dừng', Icon: Pause, run: () => void act('pause') }
    : c.status === 'paused' && left > 0 ? { label: 'Gửi tiếp', Icon: Play, run: () => void act('send') }
    : isScheduled(c) ? { label: 'Xem', Icon: ExternalLink, run: open }
    : c.status === 'draft' ? { label: 'Soạn tiếp', Icon: Pencil, run: open }
    : c.failed > 0 ? { label: `Gửi lại ${c.failed} lỗi`, Icon: RotateCcw, run: () => void act('retry') }
    : { label: 'Nhân bản', Icon: Copy, run: () => void act('duplicate') };
  const busyMain = busy !== null && busy !== 'duplicate' ? true : busy === 'duplicate' && main.label === 'Nhân bản';
  const badge = campaignBadge(c);
  const body = (
    <>
        <span aria-hidden className="hidden h-[52px] w-[72px] shrink-0 flex-col gap-1 overflow-hidden rounded-md border border-slate-200 bg-white px-2 pt-4 [background-image:linear-gradient(theme(colors.brand.700)_0_10px,transparent_10px)] sm:flex dark:border-navy-600">
          <span className="h-1 w-[70%] rounded bg-slate-300" />
          <span className="h-1 w-[90%] rounded bg-slate-200" />
          <span className="mt-0.5 h-1.5 w-[40%] rounded bg-brand-600" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate font-bold text-slate-800 dark:text-slate-100">{c.name}</span>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${TONE_CLASS[badge.tone]}`}>{badge.label}</span>
          </span>
          <span className="mt-0.5 block truncate text-xs text-slate-500 dark:text-slate-400">{select && !select.open ? select.why : campaignLine(c, Date.now())}</span>
        </span>
        <span className="flex w-full flex-col gap-1.5 md:w-52 md:shrink-0">
          <span className="flex items-center justify-between text-xs tabular-nums">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              {c.status === 'draft' ? (c.total ? `${c.total} người` : 'Chưa có người nhận') : `${c.sent}/${c.total}`}
            </span>
            <span className="text-slate-500 dark:text-slate-400">{c.status === 'draft' ? '0' : done}%</span>
          </span>
          <span className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-navy-700" aria-hidden>
            <span className={`h-full ${badge.tone === 'done' ? 'bg-emerald-500' : 'bg-brand-600'}`} style={{ width: pct(c.sent) }} />
            <span className="h-full bg-rose-400" style={{ width: pct(c.failed) }} />
          </span>
        </span>
    </>
  );
  const lead = 'flex min-w-0 flex-1 flex-col gap-2.5 py-4 pl-4 sm:pl-5 md:flex-row md:items-center md:gap-4';
  return (
    <li
      onClick={select ? (select.open ? select.onToggle : undefined) : undefined}
      className={`flex items-center gap-3 pr-3 first:border-t first:border-t-transparent transition-colors hover:bg-slate-50 sm:gap-4 sm:pr-5 dark:hover:bg-navy-700/50 ${select ? (select.open ? 'cursor-pointer' : 'cursor-not-allowed') : ''} ${select?.checked ? 'bg-brand-50 [&_.text-slate-500]:text-slate-600 dark:bg-brand-500/10 dark:[&_.text-slate-500]:text-slate-400' : ''}`}
      data-testid="campaign-row"
    >
      {/* While choosing the tick is the one control (a link holding a checkbox is not valid). */}
      {select ? (
        <div className="flex min-w-0 flex-1 items-center gap-3 pl-3 sm:pl-4">
          {select.open ? <SelectBox compact checked={select.checked} onChange={select.onToggle} label={`Chọn đợt gửi: ${c.name}`} /> : <span className="w-10 shrink-0" aria-hidden />}
          <div className={lead.replace('pl-4 sm:pl-5', 'pl-0')}>{body}</div>
        </div>
      ) : <Link to={`/mail/${c.id}`} className={lead}>{body}</Link>}
      {!select && (
      <span className="flex shrink-0 items-center gap-1 md:w-40 md:justify-end">
        <button type="button" onClick={main.run} disabled={busy !== null} aria-label={`${main.label}: ${c.name}`} className={`${ui.button.secondarySm} whitespace-nowrap`}>
          {busyMain ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <main.Icon size={16} aria-hidden />}
          <span className="hidden sm:inline">{main.label}</span>
        </button>
        <MoreMenu
          label={`Thêm thao tác: ${c.name}`}
          items={[
            { label: 'Mở đợt gửi', icon: ExternalLink, onClick: open },
            ...(c.status !== 'done' ? [{ label: 'Nhân bản', icon: Copy, onClick: () => void act('duplicate'), disabled: busy !== null }] : []),
          ]}
        />
      </span>
      )}
    </li>
  );
}

/** Gửi mail (Plan AB): campaigns to a list, forms that mail by themselves (?tab=forms), templates (?tab=templates). */
export function MailPage() {
  const { data, isPending } = useCampaigns();
  // Read ahead, so "Tạo đợt gửi" opens on the club's templates; with the forms, they count their tabs.
  const templates = useMailTemplates();
  const forms = useMailForms();
  const budget = useMailBudget();
  const { can } = useAuth();
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<CampaignFilter>('all');
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'forms' ? 'forms' : params.get('tab') === 'templates' ? 'templates' : 'campaigns';
  const all = data ?? [];
  const counts = statusCounts(all);
  const shown = filterCampaigns(all, filter, q);
  const statusFilter = {
    label: 'Lọc theo trạng thái',
    value: filter,
    onChange: setFilter,
    items: (['all', 'sending', 'scheduled', 'paused', 'done', 'failed', 'draft'] as const).map((k) => ({ key: k, label: k === 'all' ? 'Tất cả' : k === 'failed' ? 'Có lỗi' : k === 'scheduled' ? 'Hẹn giờ' : STATUS_LABEL[k], count: counts[k] })),
  };
  // The phone bar's "+" comes here with ?new=1 (Plan BY): the dialog opens, and the key goes, so Back does not reopen it.
  useEffect(() => {
    if (!params.has('new')) return;
    setCreating(true);
    setParams((p) => { const next = new URLSearchParams(p); next.delete('new'); return next; }, { replace: true });
  }, [params, setParams]);
  // Pages (Plan BK): a row is one line from md, the progress under the name below it.
  const wide = useMediaQuery('(min-width: 768px)');
  const paged = usePaged(shown, { id: 'campaigns', prefix: 'camp', rowEstimate: wide ? 85 : 122, resetKey: `${filter}|${q}` });
  // Chọn (Plan BW): stop the ones sending, or send the paused ones on, several at once; one kind at a time.
  const selection = useSelection<number>();
  const bulk = useBulkCampaigns();
  const choosable = paged.rows.filter((c) => campaignKind(c) !== null);
  const choosableKey = choosable.map((c) => c.id).join(',');
  useEffect(() => {
    selection.keepOnly(choosableKey ? choosableKey.split(',').map(Number) : []);
  }, [choosableKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const lock = lockedKind(selection.selected, paged.rows, (c) => c.id, campaignKind);
  const firstKind = choosable[0] ? campaignKind(choosable[0]) : null;
  const sameKindIds = choosable.filter((c) => campaignKind(c) === (lock ?? firstKind)).map((c) => c.id);
  const chosen = paged.rows.filter((c) => selection.has(c.id));
  const runChosen = async (job: (rows: CampaignSummary[]) => Promise<boolean>) => {
    if (await job(chosen)) selection.exit();
  };

  return (
    <div className={`${ui.page.manage} ${ui.stack}`} data-testid="mail-page">
      {/* The tabs at the left, the screen's action at the right, on one row (as drawn, Plan BD). */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          label="Gửi mail"
          value={tab}
          onChange={(k) => setParams(k === 'campaigns' ? {} : { tab: k }, { replace: true })}
          items={[
            { key: 'campaigns', label: 'Đợt gửi', count: isPending ? undefined : all.length },
            { key: 'templates', label: 'Mẫu mail', short: 'Mẫu', count: templates.data?.length },
            { key: 'forms', label: 'Form tự động', short: 'Form', count: forms.data?.length },
          ]}
        />
        {tab === 'campaigns' && (
          // On a phone the bar's "+" starts one (Plan BY).
          <button type="button" onClick={() => setCreating(true)} className={`${ui.button.primary} hidden md:inline-flex`}>
            <Plus size={16} /> Tạo đợt gửi
          </button>
        )}
      </div>

      {tab === 'templates' ? <TemplatesPanel /> : tab === 'forms' ? <FormsPanel /> : (
        <div className="space-y-4">
          {/* No mail can go at all (Plan CA): said before anyone writes a campaign, not when it fails. */}
          {budget.data?.problem && (
            <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200" data-testid="mail-problem">
              <CircleAlert size={16} aria-hidden className="mt-0.5 shrink-0" />
              <p>
                Chưa gửi được mail: {budget.data.problem}{' '}
                {can('settings.manage')
                  ? <Link to="/settings?tab=email" className="font-semibold underline">Mở Cài đặt, Email</Link>
                  : 'Nhờ quản trị viên cấu hình.'}
              </p>
            </div>
          )}
          {/* The day's budget, shared by every mail the queue sends (as drawn, Plan BF). */}
          {/* On a phone only once it matters (Plan BY): it pushed the list three rows down every day. */}
          {budget.data && (
            <p className={`${budget.data.sent24h >= budget.data.budget * 0.8 ? 'flex' : 'hidden sm:flex'} items-start gap-2.5 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200`}>
              <Info size={16} aria-hidden className="mt-0.5 shrink-0" />
              <span>Trong 24 giờ qua đã gửi {budget.data.sent24h} trên {budget.data.budget} mail, tính cả mail khoản và mã đăng nhập. Đợt gửi vượt hạn mức tự tạm dừng và gửi tiếp khi có chỗ.</span>
            </p>
          )}
          <div className={`${ui.card} !p-0 overflow-clip`}>
            {all.length > 0 && selection.active && (
              <SelectionHeader
                className="border-b border-slate-100 px-3 py-2 sm:px-4 dark:border-navy-700"
                count={selection.count}
                noun="đợt gửi"
                total={sameKindIds.length}
                checked={allIn(selection.selected, sameKindIds)}
                some={someIn(selection.selected, sameKindIds)}
                onToggleAll={() => selection.toggleEvery(sameKindIds)}
                busy={bulk.busy}
                hint="Chọn đợt đang gửi hoặc tạm dừng"
                onCancel={selection.exit}
                primary={
                  lock === 'pause'
                    ? { label: `Tạm dừng ${selection.count} đợt`, short: 'Tạm dừng', icon: Pause, onClick: () => void runChosen(bulk.pauseMany) }
                    : lock === 'resume'
                      ? { label: `Gửi tiếp ${selection.count} đợt`, short: 'Gửi tiếp', icon: Play, onClick: () => void runChosen(bulk.resumeMany) }
                      : undefined
                }
              />
            )}
            {all.length > 0 && !selection.active && (
              <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:px-5 lg:flex-row lg:items-center dark:border-navy-700">
                <FilterPills className="hidden sm:flex" {...statusFilter} />
                <div className="flex items-center gap-2 lg:ml-auto">
                  <div className="relative min-w-0 flex-1 lg:w-72 lg:flex-none">
                    <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
                    <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm đợt gửi" aria-label="Tìm đợt gửi" className={`${ui.field} pl-9`} />
                  </div>
                  <FilterButton allKey={'all' as const} {...statusFilter} />
                  {choosable.length > 0 && <SelectToggle quiet active={false} onEnter={selection.enter} onExit={selection.exit} label="Chọn nhiều đợt gửi để tạm dừng hoặc gửi tiếp" />}
                </div>
                <AppliedFilter allKey={'all' as const} items={statusFilter.items} value={statusFilter.value} onChange={statusFilter.onChange} />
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
              <>
                {/* The first row carries an unseen top line like the others, so a page's height is rows times the first row's (Plan BK). */}
                <ul ref={paged.listRef} style={paged.minHeight ? { minHeight: paged.minHeight } : undefined} className="divide-y divide-slate-100 dark:divide-navy-700">
                  {paged.rows.map((c) => (
                    <CampaignRow
                      key={c.id}
                      c={c}
                      select={selection.active ? { open: pickable(lock, campaignKind(c)), checked: selection.has(c.id), why: campaignWhy(c, lock), onToggle: () => selection.toggle(c.id) } : undefined}
                    />
                  ))}
                </ul>
                <PageBar paged={paged} noun="đợt gửi" />
              </>
            )}
          </div>
        </div>
      )}
      {creating && <NewCampaign onClose={() => setCreating(false)} />}
    </div>
  );
}
