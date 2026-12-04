import { EmptyState, ErrorState } from '../../components/ui/StatePanel';
import { friendlyError, TEMP_GRANT_PERMISSION, type CampaignStatus, type CampaignSummary, CAMPAIGN_STATUS_LABEL } from '@hbac/contract';
import { LendDialog } from '../../components/LendDialog';
import { Modal } from '../../components/ui/Modal';
import { useAccountDialog } from '../../hooks/use-account-dialog';
import { SETTINGS_LINKS } from '../settings/account-dialog';
import { useAuth } from '../../contexts/auth';
import { CheckCircle2, CircleAlert, ClipboardList, Clock, Copy, ExternalLink, Eye, EyeOff, Inbox, LayoutTemplate, Library, Loader2, Pause, PenLine, Pencil, Play, Plus, RotateCcw, Search, Send, ShieldCheck, UserPlus, X, Trash2, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { mailFormsQuery, mailTemplatesQuery, mailThreadsQuery } from '../../services/screen-queries';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { FilterPopover } from '../../components/ui/FilterBar';
import { Tabs } from '../../components/ui/Tabs';
import { useConfirm } from '../../contexts/confirm';
import { campaignBadge, campaignLine, filterCampaigns, isScheduled, leftToSend, retriedMessage, splitAttention, statusCounts, type CampaignFilter, type CampaignTone } from './campaign-list';
import { HUB_BAR, HUB_BODY, HUB_CARD, HUB_FRAME, HUB_HEAD, HUB_LIST, HUB_ROW_HOVER, HubNav, NEUTRAL_TINT } from '../../components/ui/HubNav';
import { MoreMenu } from '../../components/ui/MoreMenu';
import { Select } from '../../components/ui/Select';
import { SelectBox } from '../../components/ui/SelectBox';
import { SelectionHeader } from '../../components/ui/SelectionHeader';
import { SelectToggle } from '../../components/ui/SelectToggle';
import { FormsPanel } from './FormsPanel';
import { TemplatesPanel } from './TemplatesPanel';
import { TemplateCards, useTemplateChoices } from './TemplateCards';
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
    <Modal open onClose={onClose} size="work" label="Tạo đợt gửi">
      <form
        onSubmit={(e) => { e.preventDefault(); void submit(); }}
        className="flex min-h-0 flex-1 flex-col"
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

/** A campaign's actions, and the one that fits its state in words (Plan AW), shared by its row and its card. */
function useCampaignActions(c: CampaignSummary) {
  const { can, member } = useAuth();
  // Plan DG B: who may do what on this one. mail.campaigns all; one's own draft its writer; someone else's sent campaign
  // is read, and copied by whoever writes campaigns.
  const full = can('mail.campaigns');
  const writer = full || can('mail.draft');
  const mine = c.createdById === member?.memberId;
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const action = useCampaignAction();
  const [busy, setBusy] = useState<string | null>(null);
  const left = leftToSend(c);
  const act = async (kind: 'duplicate' | 'pause' | 'send' | 'retry' | 'delete' | 'hide' | 'show') => {
    if (kind === 'send' && !(await confirm(`Gửi tiếp "${c.name}" cho ${left} người chưa nhận?`, { title: 'Gửi tiếp', confirmText: 'Gửi tiếp' }))) return;
    if (kind === 'delete' && !(await confirm(`Xoá đợt gửi "${c.name}"? Không khôi phục được.`, { title: 'Xoá đợt gửi', danger: true, confirmText: 'Xoá' }))) return;
    setBusy(kind);
    try {
      const r = await action.mutateAsync({ id: c.id, action: kind });
      if (kind === 'duplicate') navigate(`/mail/${(r as { publicId: string }).publicId}`);
      else if (kind === 'retry') toast.success(retriedMessage(r as CampaignSummary, c.failed));
      else toast.success(kind === 'delete' ? `Đã xoá đợt gửi "${c.name}"` : kind === 'pause' ? 'Đã tạm dừng' : kind === 'hide' ? 'Đã ẩn khỏi thành viên' : kind === 'show' ? 'Thành viên lại thấy đợt gửi này' : 'Đang gửi tiếp');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };
  const open = () => navigate(`/mail/${c.publicId}`);
  // The name with its state and where it stands, the progress with its count, the one action that
  // fits the state in words, the rest in a ⋯ menu. A phone puts the action on its own line, in words.
  const main =
    !full
      ? c.status === 'draft' && mine ? { label: 'Soạn tiếp', Icon: Pencil, run: open }
        : writer ? { label: 'Nhân bản', Icon: Copy, run: () => void act('duplicate') }
        : { label: 'Xem', Icon: ExternalLink, run: open }
    : c.status === 'sending' ? { label: 'Tạm dừng', Icon: Pause, run: () => void act('pause') }
    : c.status === 'paused' && left > 0 ? { label: 'Gửi tiếp', Icon: Play, run: () => void act('send') }
    : isScheduled(c) ? { label: 'Xem', Icon: ExternalLink, run: open }
    : c.status === 'draft' ? { label: 'Soạn tiếp', Icon: Pencil, run: open }
    : c.failed > 0 ? { label: `Gửi lại ${c.failed} lỗi`, Icon: RotateCcw, run: () => void act('retry') }
    : { label: 'Nhân bản', Icon: Copy, run: () => void act('duplicate') };
  const busyMain = busy !== null && busy !== 'duplicate' ? true : busy === 'duplicate' && main.label === 'Nhân bản';
  return { busy, act, open, main, busyMain, full, writer, mine };
}

/** One campaign in the list: where it stands at a glance, and the quick actions (Plan AW). */
function CampaignRow({ c, select }: { c: CampaignSummary; select?: { open: boolean; checked: boolean; why: string; onToggle: () => void } }) {
  const { busy, act, open, main, busyMain, full, writer, mine } = useCampaignActions(c);
  const pct = (n: number) => (c.total ? `${(n / c.total) * 100}%` : '0%');
  const done = c.total ? Math.round((c.sent / c.total) * 100) : 0;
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
      className={`flex flex-wrap items-center gap-x-3 pr-3 first:border-t first:border-t-transparent md:flex-nowrap sm:gap-4 sm:pr-5 ${HUB_ROW_HOVER} ${select ? (select.open ? 'cursor-pointer' : 'cursor-not-allowed') : ''} ${select?.checked ? 'bg-brand-50 [&_.text-slate-500]:text-slate-600 dark:bg-brand-500/10 dark:[&_.text-slate-500]:text-slate-400' : ''}`}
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
            ...(writer && c.status !== 'done' ? [{ label: 'Nhân bản', icon: Copy, onClick: () => void act('duplicate'), disabled: busy !== null }] : []),
            // Plan DG B: a sent campaign is read by every member unless mail.campaigns hides it.
            ...(full && c.status !== 'draft'
              ? [c.hiddenFromMembers
                  ? { label: 'Hiện cho thành viên', icon: Eye, onClick: () => void act('show'), disabled: busy !== null }
                  : { label: 'Ẩn khỏi thành viên', icon: EyeOff, onClick: () => void act('hide'), disabled: busy !== null }]
              : []),
            // Only one that reached nobody (decided 27/11/2026): a sent campaign is the record of what went out.
            ...(!(full || (mine && c.status === 'draft'))
              ? []
              : c.status !== 'sending' && c.sent === 0
              ? [{ label: 'Xoá đợt gửi', icon: Trash2, danger: true, onClick: () => void act('delete'), disabled: busy !== null }]
              : [{ label: 'Xoá đợt gửi', icon: Trash2, danger: true, onClick: () => undefined, disabled: true, hint: c.status === 'sending' ? 'Đang gửi, tạm dừng rồi xoá' : 'Đã gửi đi, không xoá được' }]),
          ]}
        />
      </span>
      )}
    </li>
  );
}

type MailTab = 'campaigns' | 'templates' | 'forms' | 'replies';

/** Each part's and each state's icon and tile in the hub's column (Plan CR), as Tài liệu's groups have theirs. */
const TAB_LOOK: Record<MailTab, { icon: LucideIcon; tint: string }> = {
  campaigns: { icon: Send, tint: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300' },
  templates: { icon: LayoutTemplate, tint: 'bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300' },
  forms: { icon: ClipboardList, tint: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  replies: { icon: Inbox, tint: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
};
const STATUS_LOOK: Record<CampaignFilter, { icon: LucideIcon; tint: string }> = {
  all: { icon: Library, tint: NEUTRAL_TINT },
  approval: { icon: ShieldCheck, tint: TONE_CLASS.approval },
  sending: { icon: Send, tint: TONE_CLASS.sending },
  scheduled: { icon: Clock, tint: TONE_CLASS.scheduled },
  paused: { icon: Pause, tint: TONE_CLASS.paused },
  done: { icon: CheckCircle2, tint: TONE_CLASS.done },
  failed: { icon: CircleAlert, tint: TONE_CLASS.failed },
  draft: { icon: PenLine, tint: NEUTRAL_TINT },
};

/** A campaign that wants a look, as a card (Plan CR): its name and state, where it stands, its progress. */
function CampaignCard({ c }: { c: CampaignSummary }) {
  const { busy, main, busyMain } = useCampaignActions(c);
  const badge = campaignBadge(c);
  const pct = (n: number) => (c.total ? `${(n / c.total) * 100}%` : '0%');
  // The whole card opens the campaign (its name's link stretched over it), and the one action that fits its state
  // stands above that, as on its row: a card must not lose Tạm dừng, Gửi tiếp or Gửi lại lỗi.
  return (
    <div className={`relative ${HUB_CARD}`} data-testid="campaign-card">
      <span className="flex min-w-0 items-center gap-2">
        <Link to={`/mail/${c.publicId}`} className="min-w-0 flex-1 truncate font-bold text-slate-900 after:absolute after:inset-0 after:rounded-xl after:content-[''] group-hover:text-brand-700 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-brand-600 dark:text-slate-100 dark:focus-visible:after:ring-brand-400 dark:group-hover:text-brand-300">{c.name}</Link>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${TONE_CLASS[badge.tone]}`}>{badge.label}</span>
      </span>
      <span className="truncate text-sm text-slate-600 dark:text-slate-300">{campaignLine(c, Date.now())}</span>
      <span className="mt-auto flex items-center gap-2 text-xs tabular-nums text-slate-500 dark:text-slate-400">
        <span className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-navy-700" aria-hidden>
          <span className="h-full bg-brand-600" style={{ width: pct(c.sent) }} />
          <span className="h-full bg-rose-400" style={{ width: pct(c.failed) }} />
        </span>
        {c.status === 'draft' ? `${c.total} người` : `${c.sent}/${c.total}`}
      </span>
      <span className="relative z-[1] flex justify-end">
        <button type="button" onClick={main.run} disabled={busy !== null} aria-label={`${main.label}: ${c.name}`} className={`${ui.button.secondarySm} whitespace-nowrap`}>
          {busyMain ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <main.Icon size={16} aria-hidden />}
          {main.label}
        </button>
      </span>
    </div>
  );
}

/** Gửi mail (Plan AB): campaigns to a list, forms that mail by themselves (?tab=forms), templates (?tab=templates). */
export function MailPage() {
  const settingsDialog = useAccountDialog();
  const { data, isPending, isError, refetch } = useCampaigns();
  const { can } = useAuth();
  const qc = useQueryClient();
  // Plan DG B: mail.campaigns does everything; mail.draft writes its own and asks for approval; every other member reads
  // the sent campaigns. The server lists each what they may read.
  const full = can('mail.campaigns');
  const writer = full || can('mail.draft');
  const reviewOnly = !full;
  const canLend = can(TEMP_GRANT_PERMISSION.campaign);
  const [lending, setLending] = useState(false);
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
  const budget = useMailBudget();
  // Only the data of the part in view is asked for (Plan DL 6). The others read when opened, or ahead when their tab is pointed at,
  // touched or focused; their counts show once they have been read.
  const templates = useMailTemplates(tab === 'templates');
  const forms = useMailForms(tab === 'forms');
  // Replies (Plan CG 7): unread ones counted on the tab, once read.
  const threads = useMailThreads(false, tab === 'replies');
  const warm = (k: MailTab) => {
    if (k === 'templates' && writer) void qc.prefetchQuery(mailTemplatesQuery());
    else if (k === 'forms' && full) void qc.prefetchQuery(mailFormsQuery());
    else if (k === 'replies' && full) void qc.prefetchQuery(mailThreadsQuery());
  };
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
  // Chọn (Plan BW): stop the ones sending, or send the paused ones on, several at once; one kind at a time.
  const selection = useSelection<number>();
  const { attention, rest } = filter !== 'all' || q.trim() !== '' || selection.active ? { attention: [] as CampaignSummary[], rest: shown } : splitAttention(shown);
  const paged = usePaged(rest, { id: 'campaigns', prefix: 'camp', rowEstimate: wide ? 85 : 168, resetKey: `${filter}|${q}|${selection.active}` });
  const bulk = useBulkCampaigns();
  const choosable = paged.rows.filter((c) => campaignKind(c) !== null);
  // Whether Chọn is offered: something shown can be paused or sent on, in the list or in the cards above it.
  // Pausing and sending on several at once is mail.campaigns' (Plan DG B).
  const canChoose = full && shown.some((c) => campaignKind(c) !== null);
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

  const setTab = (k: MailTab) => setParams((current) => {
    const next = new URLSearchParams(current);
    if (k === 'campaigns') next.delete('tab');
    else next.set('tab', k);
    return next;
  }, { replace: true });
  const tabItems: Array<{ key: MailTab; label: string; short?: string; count?: number }> = reviewOnly
    ? [{ key: 'campaigns', label: 'Đợt gửi', count: isPending ? undefined : all.length }]
    : [
        { key: 'campaigns', label: 'Đợt gửi', count: isPending ? undefined : all.length },
        { key: 'templates', label: 'Mẫu mail', short: 'Mẫu', count: templates.data?.length },
        { key: 'forms', label: 'Form tự động', short: 'Form', count: forms.data?.length },
        { key: 'replies', label: 'Hòm thư', count: unreadReplies || undefined },
      ];
  // Unfiltered, what wants a look stands first as cards; filtered or choosing, everything is in the list.
  const filtering = filter !== 'all' || q.trim() !== '';

  // A hub like Tài liệu and Bài viết (Plan CR): the parts of Gửi mail and the campaigns' states down the left from lg,
  // the search and Tạo đợt gửi on top, what wants a look first as cards, then every campaign one per line.
  return (
    <div className={HUB_FRAME} data-testid="mail-page">
      <HubNav
        label="Gửi mail"
        groups={[
          {
            heading: 'Mục',
            value: tab,
            onChange: (k) => setTab(k as MailTab),
            onWarm: (k: string) => warm(k as MailTab),
            items: tabItems.map((it) => ({ key: it.key, label: it.label, count: it.count, icon: TAB_LOOK[it.key].icon, tint: TAB_LOOK[it.key].tint })),
          },
          ...(tab === 'campaigns'
            ? [{
                heading: 'Trạng thái',
                value: filter as string,
                onChange: (k: string) => setFilter(k as CampaignFilter),
                items: statusFilter.items.map((it) => ({ key: it.key as string, label: it.label, count: it.count, icon: STATUS_LOOK[it.key].icon, tint: STATUS_LOOK[it.key].tint })),
              }]
            : []),
        ]}
      />

      <div className={HUB_BODY}>
        {/* Below lg, where the column is not: the parts as tabs. */}
        <div className="pt-2.5 lg:hidden">
          <Tabs label="Gửi mail" value={tab} onChange={setTab} onWarm={warm} items={tabItems.map((it) => ({ ...it, count: undefined }))} />
        </div>

        {tab === 'replies' ? <RepliesPanel /> : tab === 'templates' ? <TemplatesPanel /> : tab === 'forms' ? <FormsPanel /> : (
          <>
            {/* The search and Tạo đợt gửi stay on top while the list scrolls (28/11/2026). */}
            <div className={HUB_BAR}>
              <div className="relative min-w-0 flex-1 sm:max-w-xl">
                <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 sm:left-3 dark:text-slate-400" />
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm đợt gửi" aria-label="Tìm đợt gửi" enterKeyHint="search" className={`${ui.field} h-8 !py-0 pl-8 sm:h-9 sm:pl-9`} />
              </div>
              <FilterPopover
                label="Lọc đợt gửi"
                count={filter !== 'all' ? 1 : 0}
                onClear={() => setFilter('all')}
                className="lg:hidden"
                testId="mail-filter-button"
              >
                <div>
                  <label htmlFor="mail-filter-status" className={ui.label}>Trạng thái</label>
                  <Select
                    id="mail-filter-status"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value as CampaignFilter)}
                    className={`${ui.field} pr-9`}
                  >
                    {statusFilter.items.map((it) => (
                      <option key={it.key} value={it.key}>{it.label}</option>
                    ))}
                  </Select>
                </div>
              </FilterPopover>
              {canLend && (
                <>
                  <button type="button" onClick={() => setLending(true)} className={`${ui.button.secondary} ml-auto hidden md:inline-flex`} data-testid="lend-open-button">
                    <UserPlus size={16} aria-hidden /> Cấp tạm
                  </button>
                  <div className="ml-auto md:hidden">
                    <MoreMenu label="Thao tác khác với đợt gửi" items={[{ label: 'Cấp tạm', icon: UserPlus, onClick: () => setLending(true) }]} />
                  </div>
                </>
              )}
              {writer && (
                // On a phone the bar's "+" starts one (Plan BY).
                <button type="button" onClick={() => setCreating(true)} onPointerEnter={() => warm('templates')} onFocus={() => warm('templates')} className={`${ui.button.primary} ${canLend ? '' : 'ml-auto '}hidden md:inline-flex`}>
                  <Plus size={16} aria-hidden /> Tạo đợt gửi
                </button>
              )}
            </div>

            {/* No mail can go at all (Plan CA): said before anyone writes a campaign, not when it fails. */}
            {budget.data?.problem && (
              <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200" data-testid="mail-problem">
                <CircleAlert size={16} aria-hidden className="mt-0.5 shrink-0" />
                <p>
                  Chưa gửi được mail: {budget.data.problem}{' '}
                  {can('settings.manage')
                    ? <Link {...settingsDialog.link(SETTINGS_LINKS.email)} className="font-semibold underline">Mở Cài đặt, Email</Link>
                    : 'Nhờ quản trị viên cấu hình.'}
                </p>
              </div>
            )}
            {/* What is left to send in 24 hours, every account together (Plan CG 4); nothing for one only reviewing. */}
            {!reviewOnly && budget.data?.accounts && budget.data.accounts.length > 0 && <AccountBudgets accounts={budget.data.accounts} />}

            {isPending ? (
              <Spinner />
            ) : isError && !data ? (
              <ErrorState detail="Chưa tải được các đợt gửi." retry={() => void refetch()} />
            ) : !all.length ? (
              <EmptyState title="Chưa có đợt gửi nào" detail={`Tạo một đợt, dán danh sách từ Excel hay Google Sheets, soạn nội dung với {{Tên cột}} rồi gửi thử cho mình trước.`}
                action={writer && <button type="button" onClick={() => setCreating(true)} className={ui.button.primary}><Plus size={16} aria-hidden /> Tạo đợt gửi đầu tiên</button>} />
            ) : !shown.length ? (
              <EmptyState title="Không có đợt gửi nào khớp." detail="Thử bỏ lọc hoặc dùng từ khoá khác."
                action={<button type="button" className={ui.button.secondarySm} onClick={() => { setQ(''); setFilter('all'); }}>Bỏ lọc</button>} />
            ) : (
              <>
                {attention.length > 0 && (
                  <section aria-labelledby="mail-attention" className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <h2 id="mail-attention" className="flex items-center gap-1.5 text-sm font-bold text-slate-800 dark:text-slate-100">
                        <CircleAlert size={14} aria-hidden className="text-amber-700 dark:text-amber-300" /> Cần để ý
                      </h2>
                      {/* What can be paused or sent on is mostly here: Chọn stands beside it, and choosing lays every campaign out as rows. */}
                      {canChoose && <SelectToggle quiet active={false} onEnter={selection.enter} onExit={selection.exit} label="Chọn nhiều đợt gửi để tạm dừng hoặc gửi tiếp" />}
                    </div>
                    <ul className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3" data-testid="mail-attention">
                      {attention.map((c) => <li key={c.id}><CampaignCard c={c} /></li>)}
                    </ul>
                  </section>
                )}

                {/* Every campaign already in the cards above: no empty list under them. */}
                {(rest.length > 0 || selection.active) && (
                  <section aria-label="Danh sách đợt gửi" className={HUB_LIST}>
                    {selection.active ? (
                      <SelectionHeader
                        className="!top-[4.25rem] border-b border-slate-100 px-3 py-2 sm:px-4 dark:border-navy-700"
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
                    ) : (
                      <div className={HUB_HEAD}>
                        <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                          {filtering ? `${shown.length} đợt gửi` : attention.length ? 'Đợt gửi khác' : 'Tất cả đợt gửi'}
                        </h2>
                        {canChoose && attention.length === 0 && <SelectToggle quiet active={false} onEnter={selection.enter} onExit={selection.exit} label="Chọn nhiều đợt gửi để tạm dừng hoặc gửi tiếp" />}
                      </div>
                    )}
                    {/* The first row carries an unseen top line like the others, so a page's height is rows times the first row's (Plan BK). */}
                    <ul ref={paged.listRef} style={paged.minHeight ? { minHeight: paged.minHeight } : undefined} className="divide-y divide-slate-100 dark:divide-navy-700" data-testid="campaign-list">
                      {paged.rows.map((c) => (
                        <CampaignRow
                          key={c.id}
                          c={c}
                          select={selection.active ? { open: pickable(lock, campaignKind(c)), checked: selection.has(c.id), why: campaignWhy(c, lock), onToggle: () => selection.toggle(c.id) } : undefined}
                        />
                      ))}
                    </ul>
                    <PageBar paged={paged} noun="đợt gửi" />
                  </section>
                )}
              </>
            )}
          </>
        )}
      </div>
      {lending && <LendDialog kind="campaign" onClose={() => setLending(false)} />}
      {creating && <NewCampaign onClose={() => setCreating(false)} />}
    </div>
  );
}
