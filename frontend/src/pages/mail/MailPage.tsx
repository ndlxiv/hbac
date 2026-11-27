import { vnDate } from '@hbac/contract';
import { RangeFilter, readDateRange } from '../../components/ui/RangeFilter';
import { EmptyState, ErrorState } from '../../components/ui/StatePanel';
import { friendlyError, type CampaignStatus, type CampaignSummary, CAMPAIGN_STATUS_LABEL } from '@hbac/contract';
import { Modal } from '../../components/ui/Modal';
import { useAuth } from '../../contexts/auth';
import { CircleAlert, Copy, ExternalLink, Info, Loader2, Pause, Pencil, Play, Plus, RotateCcw, Search, X, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { FilterPills } from '../../components/ui/FilterPills';
import { Tabs } from '../../components/ui/Tabs';
import { useConfirm } from '../../contexts/confirm';
import { campaignBadge, campaignLine, filterCampaigns, isScheduled, leftToSend, retriedMessage, statusCounts, type CampaignFilter, type CampaignTone } from './campaign-list';
import { MoreMenu } from '../../components/ui/MoreMenu';
import { SelectBox } from '../../components/ui/SelectBox';
import { SelectionHeader } from '../../components/ui/SelectionHeader';
import { SelectToggle } from '../../components/ui/SelectToggle';
import { FormsPanel } from './FormsPanel';
import { TemplatesPanel } from './TemplatesPanel';
import { TemplateCards, useTemplateChoices } from './TemplateCards';
import { AppliedFilter, FilterButton } from '../../components/ui/PhoneFilter';
import * as ui from '../../components/ui/styles';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useCampaignAction, useCampaignPump, useCampaigns, useCreateCampaign, useMailBudget, useMailForms, useMailTemplates, useMailThreads } from '../../services/mail-queries';
import { RepliesPanel } from './RepliesPanel';
import { AccountBudgets } from './SenderCard';
import { Spinner } from '../../components/ui/Spinner';
import { useMediaQuery } from '../../hooks/use-media-query';
import { PageBar } from '../../components/ui/PageBar';
import { usePaged } from '../../hooks/use-paged';
import { useSelection } from '../../hooks/use-selection';
import { allIn, lockedKind, pickable, someIn } from '../../lib/selection';
import { campaignKind, campaignWhy } from './campaign-bulk';
import { useBulkCampaigns } from './use-bulk-campaigns';

export const STATUS_LABEL: Record<CampaignStatus, string> = CAMPAIGN_STATUS_LABEL;
export const TONE_CLASS: Record<CampaignTone, string> = {
  draft: 'bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-300',
  approval: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  scheduled: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300',
  sending: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300',
  paused: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  done: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  partial: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  failed: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
};


/** A new campaign from one of the club's templates (Plan AM, kept in Mẫu mail), or blank: each a card showing what it says (Plan AW). */
function NewCampaign({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const create = useCreateCampaign();
  const { choices, loading: loadingTemplates } = useTemplateChoices();
  const [picked, setPicked] = useState<number | 'blank' | null>(null);
  const preset = picked ?? choices[0]?.key ?? 'blank';
  const [name, setName] = useState('');

  const submit = async () => {
    const p = choices.find((t) => t.key === preset) ?? choices[choices.length - 1]!;
    try {
      // Every campaign starts from a template (Plan AZ): one of the club's, remembered so changes can
      // be saved back to it, or the club's own frame. A Markdown template is written out in HTML on save.
      const { publicId } = await create.mutateAsync(p.templateId !== null
        ? { name: name.trim() || p.name, subject: p.subject, body: p.body, style: p.style, format: p.format, templateId: p.templateId, ...(p.sender ? { sender: p.sender } : {}) }
        : { name: name.trim() || 'Đợt gửi mới', subject: '', body: p.body, format: 'html' });
      // This dialog was the Mẫu step: on to Người nhận (Plan CE C).
      navigate(`/mail/${publicId}?step=2`);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  return (
    <Modal open onClose={onClose} label="Tạo đợt gửi" className="max-w-3xl max-sm:mb-0 max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none">
      <form
        onSubmit={(e) => { e.preventDefault(); void submit(); }}
        className="flex max-h-[92dvh] flex-col"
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
            <TemplateCards choices={choices} loading={loadingTemplates} value={preset} onChange={(t) => setPicked(t.key)} />
          </div>
        </div>
        <div className="flex gap-2 border-t border-slate-100 px-5 py-4 dark:border-navy-700">
          <button type="button" onClick={onClose} className={`${ui.button.secondary} flex-1 sm:flex-none`}>Huỷ</button>
          <button type="submit" disabled={create.isPending || loadingTemplates} className={`${ui.button.primary} flex-1 sm:ml-auto sm:flex-none`}>
            {create.isPending ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} Tạo và soạn
          </button>
        </div>
      </form>
    </Modal>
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
  const act = async (kind: 'duplicate' | 'pause' | 'send' | 'retry' | 'delete') => {
    if (kind === 'send' && !(await confirm(`Gửi tiếp "${c.name}" cho ${left} người chưa nhận?`, { title: 'Gửi tiếp', confirmText: 'Gửi tiếp' }))) return;
    if (kind === 'delete' && !(await confirm(`Xoá đợt gửi "${c.name}"? Không khôi phục được.`, { title: 'Xoá đợt gửi', danger: true, confirmText: 'Xoá' }))) return;
    setBusy(kind);
    try {
      const r = await action.mutateAsync({ id: c.id, action: kind });
      if (kind === 'duplicate') navigate(`/mail/${(r as { publicId: string }).publicId}`);
      else if (kind === 'retry') toast.success(retriedMessage(r as CampaignSummary, c.failed));
      else toast.success(kind === 'delete' ? `Đã xoá đợt gửi "${c.name}"` : kind === 'pause' ? 'Đã tạm dừng' : 'Đang gửi tiếp');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };
  const pct = (n: number) => (c.total ? `${(n / c.total) * 100}%` : '0%');
  const done = c.total ? Math.round((c.sent / c.total) * 100) : 0;
  const open = () => navigate(`/mail/${c.publicId}`);
  // The name with its state and where it stands, the progress with its count, the one action that
  // fits the state in words, the rest in a ⋯ menu. A phone puts the action on its own line, in words.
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
      className={`flex flex-wrap items-center gap-x-3 pr-3 first:border-t first:border-t-transparent md:flex-nowrap transition-colors hover:bg-slate-50 sm:gap-4 sm:pr-5 dark:hover:bg-navy-700/50 ${select ? (select.open ? 'cursor-pointer' : 'cursor-not-allowed') : ''} ${select?.checked ? 'bg-brand-50 [&_.text-slate-500]:text-slate-600 dark:bg-brand-500/10 dark:[&_.text-slate-500]:text-slate-400' : ''}`}
      data-testid="campaign-row"
    >
      {/* While choosing the tick is the one control (a link holding a checkbox is not valid). */}
      {select ? (
        <div className="flex min-w-0 flex-1 items-center gap-3 pl-3 sm:pl-4">
          {select.open ? <SelectBox compact checked={select.checked} onChange={select.onToggle} label={`Chọn đợt gửi: ${c.name}`} /> : <span className="w-10 shrink-0" aria-hidden />}
          <div className={lead.replace('pl-4 sm:pl-5', 'pl-0')}>{body}</div>
        </div>
      ) : <Link to={`/mail/${c.publicId}`} className={lead}>{body}</Link>}
      {!select && (
      <span className="flex w-full shrink-0 items-center justify-end gap-1 pb-3 pl-4 sm:pl-5 md:w-44 md:pb-0 md:pl-0">
        <button type="button" onClick={main.run} disabled={busy !== null} aria-label={`${main.label}: ${c.name}`} className={`${ui.button.secondarySm} whitespace-nowrap`}>
          {busyMain ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <main.Icon size={16} aria-hidden />}
          {main.label}
        </button>
        <MoreMenu
          label={`Thêm thao tác: ${c.name}`}
          items={[
            { label: 'Mở đợt gửi', icon: ExternalLink, onClick: open },
            ...(c.status !== 'done' ? [{ label: 'Nhân bản', icon: Copy, onClick: () => void act('duplicate'), disabled: busy !== null }] : []),
            // Only one that reached nobody (decided 27/11/2026): a sent campaign is the record of what went out.
            ...(c.status !== 'sending' && c.sent === 0
              ? [{ label: 'Xoá đợt gửi', icon: Trash2, danger: true, onClick: () => void act('delete'), disabled: busy !== null }]
              : [{ label: 'Xoá đợt gửi', icon: Trash2, danger: true, onClick: () => undefined, disabled: true, hint: c.status === 'sending' ? 'Đang gửi, tạm dừng rồi xoá' : 'Đã gửi đi, không xoá được' }]),
          ]}
        />
      </span>
      )}
    </li>
  );
}

/** Gửi mail (Plan AB): campaigns to a list, forms that mail by themselves (?tab=forms), templates (?tab=templates). */
export function MailPage() {
  const { data, isPending, isError, refetch } = useCampaigns();
  // Read ahead, so "Tạo đợt gửi" opens on the club's templates; with the forms, they count their tabs.
  const templates = useMailTemplates();
  const forms = useMailForms();
  const { can } = useAuth();
  // Plan CL 5: an approver without mail.campaigns only reviews; the server lists them just what waits for approval.
  const reviewOnly = !can('mail.campaigns');
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState('');
  const [params, setParams] = useSearchParams();
  const status = params.get('status');
  const filter: CampaignFilter = status === 'approval' || status === 'sending' || status === 'scheduled' || status === 'paused' || status === 'done' || status === 'failed' || status === 'draft' ? status : 'all';
  const setFilter = (next: CampaignFilter) => setParams((current) => {
    const query = new URLSearchParams(current);
    if (next === 'all') query.delete('status');
    else query.set('status', next);
    return query;
  }, { replace: true });
  const asked = params.get('tab') === 'forms' ? 'forms' : params.get('tab') === 'templates' ? 'templates' : params.get('tab') === 'replies' ? 'replies' : 'campaigns';
  const tab = reviewOnly ? 'campaigns' : asked;
  const history = tab === 'campaigns' ? readDateRange(params.get('range')) ?? { from: '2000-01-01', to: vnDate() } : undefined;
  const budget = useMailBudget(history);
  // Replies (Plan CG 7): unread ones counted on the tab.
  const threads = useMailThreads();
  const unreadReplies = (threads.data?.threads ?? []).reduce((n, t) => n + (t.unread > 0 ? 1 : 0), 0);
  const all = data ?? [];
  const counts = statusCounts(all);
  // The list open keeps the oldest sending campaign going, round after round (Plan CI); the next follows once it ends.
  const sending = [...all].filter((x) => x.status === 'sending').sort((a, b) => a.id - b.id)[0];
  useCampaignPump(sending?.id ?? null, Boolean(sending));
  const shown = filterCampaigns(all, filter, q);
  const statusFilter = {
    label: 'Lọc theo trạng thái',
    value: filter,
    onChange: setFilter,
    // Chờ duyệt only when something waits (Plan CL 5): an approver's first look, a writer's own request.
    items: (['all', ...(counts.approval || filter === 'approval' ? ['approval' as const] : []), 'sending', 'scheduled', 'paused', 'done', 'failed', 'draft'] as const).map((k) => ({ key: k, label: k === 'all' ? 'Tất cả' : k === 'approval' ? 'Chờ duyệt' : k === 'failed' ? 'Có lỗi' : k === 'scheduled' ? 'Hẹn giờ' : STATUS_LABEL[k as CampaignStatus], count: counts[k] })),
  };
  // The phone bar's "+" comes here with ?new=1 (Plan BY): the dialog opens, and the key goes, so Back does not reopen it.
  useEffect(() => {
    if (!params.has('new')) return;
    setCreating(true);
    setParams((p) => { const next = new URLSearchParams(p); next.delete('new'); return next; }, { replace: true });
  }, [params, setParams]);
  // Pages (Plan BK): a row is one line from md, the progress under the name below it.
  const wide = useMediaQuery('(min-width: 768px)');
  const paged = usePaged(shown, { id: 'campaigns', prefix: 'camp', rowEstimate: wide ? 85 : 168, resetKey: `${filter}|${q}` });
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
          onChange={(k) => setParams((current) => {
            const next = new URLSearchParams(current);
            if (k === 'campaigns') next.delete('tab');
            else next.set('tab', k);
            return next;
          }, { replace: true })}
          items={reviewOnly ? [{ key: 'campaigns', label: 'Đợt gửi chờ duyệt', count: isPending ? undefined : all.length }] : [
            { key: 'campaigns', label: 'Đợt gửi', count: isPending ? undefined : all.length },
            { key: 'templates', label: 'Mẫu mail', short: 'Mẫu', count: templates.data?.length },
            { key: 'forms', label: 'Form tự động', short: 'Form', count: forms.data?.length },
            { key: 'replies', label: 'Hòm thư', count: unreadReplies || undefined },
          ]}
        />
        {tab === 'campaigns' && !reviewOnly && (
          // On a phone the bar's "+" starts one (Plan BY).
          <button type="button" onClick={() => setCreating(true)} className={`${ui.button.primary} hidden md:inline-flex`}>
            <Plus size={16} /> Tạo đợt gửi
          </button>
        )}
      </div>

      {tab === 'replies' ? <RepliesPanel /> : tab === 'templates' ? <TemplatesPanel /> : tab === 'forms' ? <FormsPanel /> : (
        <div className="space-y-4">
          {!reviewOnly && (
          <section className={`${ui.card} space-y-3`} aria-labelledby="mail-sent-by-day">
            <h2 id="mail-sent-by-day" className="font-semibold">Mail đã gửi theo ngày</h2>
            <RangeFilter />
            {budget.isPending ? <p role="status" className="text-sm">Đang tải số liệu gửi mail…</p>
              : budget.isError ? <ErrorState detail="Chưa tải được số mail đã gửi." retry={() => void budget.refetch()} />
              : !budget.data?.dailySent?.length ? <p className="text-sm">Chưa có thư từ đợt gửi hoặc Form trong khoảng ngày này.</p>
              : <div className="max-h-56 overflow-auto">
                <table className="w-full text-sm tabular-nums">
                  <thead><tr><th scope="col" className="text-left">Ngày</th><th scope="col" className="text-right">Số thư</th></tr></thead>
                  <tbody>{budget.data.dailySent.map(({ day, sent }) => (
                    <tr key={day}><td className="py-1">{day.split('-').reverse().join('/')}</td><td className="text-right">{sent.toLocaleString('vi-VN')}</td></tr>
                  ))}</tbody>
                </table>
              </div>}
          </section>
          )}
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
          {/* Each account's day (Plan CG 4), counting a khoản's mail and sign-in codes too. */}
          {budget.data?.accounts && budget.data.accounts.length > 0 ? (
            <AccountBudgets accounts={budget.data.accounts} />
          ) : budget.data && (
            <p className={`${budget.data.sent24h >= budget.data.budget * 0.8 ? 'flex' : 'hidden sm:flex'} items-start gap-2.5 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200`}>
              <Info size={16} aria-hidden className="mt-0.5 shrink-0" />
              <span>Hôm nay đã gửi {budget.data.sent24h}/{budget.data.budget} mail.</span>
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
              <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:px-5 2xl:flex-row 2xl:items-center dark:border-navy-700">
                <FilterPills className="hidden sm:flex" {...statusFilter} />
                <div className="flex items-center gap-2 2xl:ml-auto">
                  <div className="relative min-w-0 flex-1 2xl:w-72 2xl:flex-none">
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
            ) : isError && !data ? (
              <ErrorState detail="Chưa tải được các đợt gửi." retry={() => void refetch()} />
            ) : !all.length ? (
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-5">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Chưa có đợt gửi nào</p>
                  <p className="max-w-xl text-sm text-slate-500 dark:text-slate-400">Tạo một đợt, dán danh sách từ Excel hay Google Sheets, soạn nội dung với {'{{Tên cột}}'} rồi gửi thử cho mình trước.</p>
                </div>
                <button type="button" onClick={() => setCreating(true)} className={ui.button.primary}><Plus size={16} /> Tạo đợt gửi đầu tiên</button>
              </div>
            ) : !shown.length ? (
              <EmptyState title="Không có đợt gửi nào khớp." detail="Thử bỏ lọc hoặc dùng từ khoá khác."
                action={<button type="button" className={ui.button.secondarySm} onClick={() => { setQ(''); setFilter('all'); }}>Bỏ lọc</button>} />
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
