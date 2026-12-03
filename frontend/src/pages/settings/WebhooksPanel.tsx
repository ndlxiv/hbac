import {
  CLUB_WEBHOOK_KINDS, WEBHOOK_GROUP_LABEL, WEBHOOK_KINDS, WEBHOOK_NAME_MAX, WEBHOOK_PROVIDERS, WEBHOOK_PROVIDER_LABEL, friendlyError, ntfyServer,
  type TelegramChat, type WebhookChannel, type WebhookChannelInput, type WebhookKind, type WebhookKindGroup, type WebhookProvider,
} from '@hbac/contract';
import { AlertTriangle, CheckCircle2, Loader2, Pencil, Plus, Search, Send, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DataTable, type Column } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import { MoreMenu } from '../../components/ui/MoreMenu';
import { Select } from '../../components/ui/Select';
import { Spinner } from '../../components/ui/Spinner';
import * as ui from '../../components/ui/styles';
import { Switch } from '../../components/ui/Switch';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useDeleteWebhookChannel, useFindTelegramChats, useSaveWebhookChannel, useTestWebhookChannel, useWebhookChannels } from '../../services/webhook-queries';
import { SettingsActions } from './settings-actions';
import { WebhookWarnings } from './WebhookWarnings';

const when = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' });

/** What the form says about each provider: where to get the pieces, in order. */
const GUIDE: Record<WebhookProvider, string> = {
  ntfy: 'Nhập máy chủ ntfy và tên topic. Ai đăng ký topic đó trên app ntfy sẽ nhận được tin.',
  discord: 'Trong Discord: Cài đặt kênh, Tích hợp, Webhook, Webhook mới, rồi chép URL webhook dán vào ô bên dưới.',
  telegram: 'Tạo bot với @BotFather để lấy token, thêm bot vào nhóm, nhắn /start@tên_bot trong nhóm rồi bấm "Tìm nhóm".',
  generic: 'CLB gửi một yêu cầu POST JSON tới địa chỉ này. Nếu có khoá ký, mỗi yêu cầu kèm X-HBAC-Signature để bên nhận kiểm tra.',
};
const SECRET_LABEL: Record<WebhookProvider, string> = {
  ntfy: 'Token (không bắt buộc)',
  discord: 'URL webhook Discord',
  telegram: 'Token bot Telegram',
  generic: 'Khoá ký (không bắt buộc)',
};
const GROUPS: WebhookKindGroup[] = ['news', 'work'];

interface Form {
  id?: number;
  name: string;
  provider: WebhookProvider;
  origin: string;
  topic: string;
  chatId: string;
  threadId: string;
  url: string;
  secret: string;
  kinds: WebhookKind[];
  enabled: boolean;
}

const blank = (provider: WebhookProvider = 'ntfy'): Form => ({ name: '', provider, origin: 'https://ntfy.sh', topic: '', chatId: '', threadId: '', url: '', secret: '', kinds: [...WEBHOOK_KINDS], enabled: true });

const formOf = (c: WebhookChannel): Form => ({
  id: c.id, name: c.name, provider: c.provider, origin: c.target.origin ?? '', topic: c.target.topic ?? '', chatId: c.target.chatId ?? '',
  threadId: c.target.threadId ?? '', url: c.target.url ?? '', secret: '', kinds: c.kinds, enabled: c.enabled,
});

/** The channel as the server takes it: only the fields its provider uses; an empty secret keeps the saved one. */
function inputOf(f: Form): WebhookChannelInput {
  const target = f.provider === 'ntfy' ? { origin: f.origin.trim(), topic: f.topic.trim() }
    : f.provider === 'telegram' ? { chatId: f.chatId.trim(), ...(f.threadId.trim() ? { threadId: f.threadId.trim() } : {}) }
    : f.provider === 'discord' ? (f.threadId.trim() ? { threadId: f.threadId.trim() } : {})
    : { url: f.url.trim() };
  return { ...(f.id ? { id: f.id } : {}), name: f.name.trim(), provider: f.provider, target, secret: f.secret.trim(), kinds: f.kinds, enabled: f.enabled };
}

const asInput = (c: WebhookChannel, enabled: boolean): WebhookChannelInput => ({ ...inputOf(formOf(c)), enabled });

/**
 * Cài đặt → Kết nối (Plan DV, Plan DW): the club's channels on ntfy, Discord, Telegram or a generic webhook. Opened from
 * a provider's card it holds that provider's channels only (`provider`), the form has no platform to pick, and a
 * provider with no channel yet opens the add form at once.
 */
export function WebhooksPanel({ provider }: { provider?: WebhookProvider }) {
  const { data, isPending, error, refetch } = useWebhookChannels();
  const save = useSaveWebhookChannel();
  const del = useDeleteWebhookChannel();
  const test = useTestWebhookChannel();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const [editing, setEditing] = useState<Form | null>(null);
  const offered = useRef(false);
  const [busy, setBusy] = useState<ReadonlySet<number>>(new Set());
  const markBusy = (id: number, active: boolean) => setBusy((previous) => {
    const next = new Set(previous);
    if (active) next.add(id);
    else next.delete(id);
    return next;
  });

  const fail = (e: unknown) => {
    if (!handleAuthError(e)) toast.error(friendlyError(e));
  };

  const toggle = async (c: WebhookChannel, on: boolean) => {
    markBusy(c.id, true);
    try {
      await save.mutateAsync(asInput(c, on));
      toast.success(on ? `Đã bật kênh ${c.name}` : `Đã tắt kênh ${c.name}`);
    } catch (e) {
      fail(e);
    } finally {
      markBusy(c.id, false);
    }
  };

  const remove = async (c: WebhookChannel) => {
    const ok = await confirm(`Xoá kênh ${c.name}? Các tin đang chờ gửi vào kênh này cũng mất.`, { title: 'Xoá kênh', danger: true, confirmText: 'Xoá' });
    if (!ok) return;
    markBusy(c.id, true);
    try {
      await del.mutateAsync(c.id);
      toast.success(`Đã xoá kênh ${c.name}`);
    } catch (e) {
      fail(e);
    } finally {
      markBusy(c.id, false);
    }
  };

  const sendTest = async (c: WebhookChannel) => {
    markBusy(c.id, true);
    try {
      const r = await test.mutateAsync({ id: c.id, provider: c.provider, target: c.target });
      if (r.ok) toast.success(`Đã gửi tin thử tới ${c.name}`);
      else toast.error(r.error ?? 'Không gửi được tin thử.');
    } catch (e) {
      fail(e);
    } finally {
      markBusy(c.id, false);
    }
  };

  const channels = data ? data.channels.filter((c) => !provider || c.provider === provider) : [];
  // "Kết nối" on a provider with no channel goes straight to the form, once.
  useEffect(() => {
    if (!provider || !data || offered.current) return;
    offered.current = true;
    if (channels.length === 0) setEditing(blank(provider));
  }, [provider, data]); // eslint-disable-line react-hooks/exhaustive-deps -- once, on the first read

  if (isPending) return <Spinner />;
  if (!data) return (
    <div className={ui.stack}>
      <p role="alert">{friendlyError(error)}</p>
      <button type="button" className={ui.button.secondary} onClick={() => void refetch()}>Tải lại</button>
    </div>
  );

  const columns: Column<WebhookChannel>[] = [
    {
      key: 'name',
      header: 'Kênh',
      className: 'pl-4 sm:pl-6',
      cell: (c) => (
        <div className="min-w-0 break-words">
          <p className="font-semibold text-slate-900 dark:text-slate-100">{c.name}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{WEBHOOK_PROVIDER_LABEL[c.provider]}{c.pending > 0 ? `, ${c.pending} tin đang chờ` : ''}</p>
          {(c.disabledReason || c.lastError) && (
            <p className="mt-1 flex gap-1.5 text-xs text-rose-700 dark:text-rose-300" data-testid="webhook-problem">
              <AlertTriangle size={14} className="mt-px shrink-0" aria-hidden />
              <span className="min-w-0">{c.disabledReason ? `Đã tự tắt: ${c.disabledReason}` : `Lỗi gần nhất: ${c.lastError}`}</span>
            </p>
          )}
        </div>
      ),
    },
    { key: 'kinds', header: 'Loại tin', cell: (c) => `${c.kinds.length}/${WEBHOOK_KINDS.length} loại`, className: 'text-slate-600 dark:text-slate-300' },
    { key: 'last', header: 'Gửi gần nhất', cell: (c) => (c.lastSentAt ? when(c.lastSentAt) : 'Chưa gửi'), className: 'text-slate-600 dark:text-slate-300' },
    {
      key: 'on',
      header: 'Bật',
      width: 'w-16',
      srHeader: true,
      cell: (c) => <Switch on={c.enabled} label={`Bật kênh ${c.name}`} onChange={(v) => void toggle(c, v)} disabled={busy.has(c.id)} />,
    },
    {
      key: 'actions',
      header: 'Thao tác',
      srHeader: true,
      align: 'right',
      width: 'w-14',
      className: '!py-1 sm:pr-4',
      cell: (c) => busy.has(c.id) ? (
        <span className="inline-grid h-10 w-10 place-items-center text-slate-500 dark:text-slate-400"><Loader2 size={16} className="animate-spin" aria-label={`Đang xử lý ${c.name}`} /></span>
      ) : (
        <span className="inline-flex">
          <MoreMenu
            label={`Thao tác với kênh ${c.name}`}
            items={[
              { label: 'Sửa', icon: Pencil, onClick: () => setEditing(formOf(c)) },
              { label: 'Gửi thử', icon: Send, onClick: () => void sendTest(c) },
              { label: 'Xoá', icon: Trash2, danger: true, onClick: () => void remove(c) },
            ]}
          />
        </span>
      ),
    },
  ];

  return (
    <div className={ui.stack} data-testid="webhooks-panel">
      <SettingsActions>
        <button type="button" onClick={() => setEditing(blank(provider))} className={ui.button.primarySm} data-testid="webhook-add">
          <Plus size={16} aria-hidden /> Thêm kênh
        </button>
      </SettingsActions>

      <WebhookWarnings enabled={data.enabled} canStore={data.canStore} />

      <section aria-label="Danh sách kênh" className="rounded-2xl border border-slate-200 bg-white dark:border-navy-700 dark:bg-navy-800">
        <DataTable
          label="Kênh ngoài"
          rows={channels}
          rowKey={(c) => c.id}
          rowProps={() => ({ testId: 'webhook-row' })}
          empty={<p className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">Chưa có kênh nào. Thêm một kênh để thông báo của CLB hiện luôn trên ntfy, Discord hay Telegram.</p>}
          columns={columns}
          cards={{
            below: 'md',
            render: (c) => (
              <div className="space-y-2 p-4">
                {columns[0]!.cell(c)}
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {columns.slice(1, 3).map((column) => (
                    <div key={column.key} className="contents"><dt>{column.header}</dt><dd>{column.cell(c)}</dd></div>
                  ))}
                </dl>
                <div className="flex items-center justify-between">{columns.slice(3).map((column) => <div key={column.key}>{column.cell(c)}</div>)}</div>
              </div>
            ),
          }}
        />
      </section>

      {editing && <ChannelEditor lockedProvider={Boolean(provider)} initial={editing} saved={data.channels.find((c) => c.id === editing.id) ?? null} canStore={data.canStore} onClose={() => setEditing(null)} />}
    </div>
  );
}

function ChannelEditor({ lockedProvider, initial, saved, canStore, onClose }: { lockedProvider: boolean; initial: Form; saved: WebhookChannel | null; canStore: boolean; onClose: () => void }) {
  const save = useSaveWebhookChannel();
  const test = useTestWebhookChannel();
  const find = useFindTelegramChats();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const [f, setF] = useState<Form>(initial);
  const [problem, setProblem] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [chats, setChats] = useState<TelegramChat[] | null>(null);
  const set = (patch: Partial<Form>) => {
    setF((prev) => ({ ...prev, ...patch }));
    setResult(null);
    setProblem(null);
  };
  const savedSecret = Boolean(saved?.hasSecret) && saved?.provider === f.provider;
  // Plan DX 1: the server keeps a saved ntfy token for its own server only.
  const movedServer = savedSecret && f.provider === 'ntfy' && ntfyServer(f.origin) !== ntfyServer(saved?.target.origin);
  const hasSecret = savedSecret && !movedServer;
  const secretHint = hasSecret ? `Đã lưu (kết thúc bằng ${saved?.secretTail || '…'}). Để trống để giữ nguyên.` : undefined;
  const publicNtfy = f.provider === 'ntfy' && /^https:\/\/ntfy\.sh\/?$/i.test(f.origin.trim()) && !f.secret.trim() && !hasSecret;
  const toggleKind = (k: WebhookKind) => set({ kinds: f.kinds.includes(k) ? f.kinds.filter((x) => x !== k) : [...f.kinds, k] });

  const submit = async () => {
    setProblem(null);
    try {
      await save.mutateAsync(inputOf(f));
      toast.success(f.id ? `Đã lưu kênh ${f.name.trim()}` : `Đã thêm kênh ${f.name.trim()}`);
      onClose();
    } catch (e) {
      if (!handleAuthError(e)) setProblem(friendlyError(e));
    }
  };

  const sendTest = async () => {
    setResult(null);
    try {
      const { provider, target, secret } = inputOf(f);
      const r = await test.mutateAsync({ ...(f.id ? { id: f.id } : {}), provider, target, ...(secret ? { secret } : {}) });
      setResult({ ok: r.ok, text: r.ok ? 'Đã gửi tin thử. Kiểm tra kênh xem tin đã tới chưa.' : r.error ?? 'Không gửi được tin thử.' });
    } catch (e) {
      if (!handleAuthError(e)) setResult({ ok: false, text: friendlyError(e) });
    }
  };

  const findChats = async () => {
    setChats(null);
    setProblem(null);
    try {
      const r = await find.mutateAsync({ ...(f.id ? { id: f.id } : {}), provider: 'telegram', target: {}, ...(f.secret.trim() ? { secret: f.secret.trim() } : {}) });
      setChats(r.chats);
    } catch (e) {
      if (!handleAuthError(e)) setProblem(friendlyError(e));
    }
  };

  return (
    <Modal open onClose={onClose} size="form" closedBy="closerequest" labelledBy="webhook-editor-title">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-navy-700">
        <h2 id="webhook-editor-title" className="text-base font-bold text-slate-900 dark:text-slate-100">{f.id ? 'Sửa kênh' : 'Thêm kênh'}{lockedProvider ? ` ${WEBHOOK_PROVIDER_LABEL[f.provider]}` : ''}</h2>
        <button type="button" onClick={onClose} aria-label="Đóng" className={`${ui.iconButton} -mr-2`}>
          <X size={18} aria-hidden />
        </button>
      </div>

      <form
        className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5"
        data-testid="webhook-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {problem && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-[13px] text-rose-800 dark:bg-rose-500/10 dark:text-rose-200" data-testid="webhook-form-error">{problem}</p>}

        <div>
          <label htmlFor="wh-name" className={ui.label}>Tên kênh</label>
          <input id="wh-name" value={f.name} onChange={(e) => set({ name: e.target.value })} maxLength={WEBHOOK_NAME_MAX} placeholder="Thông báo CLB" className={ui.field} data-autofocus />
        </div>

        {lockedProvider ? (
          <p className="text-[13px] leading-5 text-slate-500 dark:text-slate-400">{GUIDE[f.provider]}</p>
        ) : (
          <div>
            <label htmlFor="wh-provider" className={ui.label}>Nền tảng</label>
            <Select id="wh-provider" value={f.provider} onChange={(e) => set({ provider: e.target.value as WebhookProvider })} className={ui.field}>
              {WEBHOOK_PROVIDERS.map((p) => <option key={p} value={p}>{WEBHOOK_PROVIDER_LABEL[p]}</option>)}
            </Select>
            <p className="mt-1.5 text-[13px] leading-5 text-slate-500 dark:text-slate-400">{GUIDE[f.provider]}</p>
          </div>
        )}

        {f.provider === 'ntfy' && (
          <>
            <div>
              <label htmlFor="wh-origin" className={ui.label}>Máy chủ ntfy</label>
              <input id="wh-origin" value={f.origin} onChange={(e) => set({ origin: e.target.value })} inputMode="url" placeholder="https://ntfy.sh" className={ui.field} />
            </div>
            <div>
              <label htmlFor="wh-topic" className={ui.label}>Topic</label>
              <input id="wh-topic" value={f.topic} onChange={(e) => set({ topic: e.target.value })} maxLength={64} placeholder="hbac-thong-bao" className={ui.field} />
            </div>
          </>
        )}
        {f.provider === 'telegram' && (
          <div className="space-y-3">
            <div>
              <label htmlFor="wh-chat" className={ui.label}>Chat ID của nhóm</label>
              <div className="flex gap-2">
                <input id="wh-chat" value={f.chatId} onChange={(e) => set({ chatId: e.target.value })} placeholder="-1001234567890" className={ui.field} />
                <button type="button" onClick={() => void findChats()} disabled={find.isPending || (!f.secret.trim() && !hasSecret)} className={`${ui.button.secondary} shrink-0`}>
                  {find.isPending ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Search size={16} aria-hidden />} Tìm nhóm
                </button>
              </div>
              {!f.secret.trim() && !hasSecret && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Nhập token bot Telegram để tìm nhóm.</p>}
              {chats && (
                <ul className="mt-2 space-y-1" data-testid="telegram-chats">
                  {chats.length === 0 && <li className="text-[13px] text-slate-500 dark:text-slate-400">Chưa thấy nhóm nào. Nhắn /start@tên_bot trong nhóm (thay tên_bot bằng tên của bot) rồi bấm Tìm nhóm lại. Telegram chỉ giữ tin trong 24 giờ.</li>}
                  {chats.map((c) => (
                    <li key={c.chatId}>
                      <button type="button" onClick={() => set({ chatId: c.chatId, threadId: c.threadIds[0] ?? '' })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-left text-[13px] hover:border-brand-600 dark:border-navy-600 dark:hover:border-brand-400">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">{c.title}</span>
                        <span className="ml-2 text-slate-500 dark:text-slate-400">{c.chatId}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <label htmlFor="wh-thread" className={ui.label}>Mã chủ đề trong nhóm (không bắt buộc)</label>
              <input id="wh-thread" value={f.threadId} onChange={(e) => set({ threadId: e.target.value })} inputMode="numeric" className={ui.field} />
            </div>
          </div>
        )}
        {f.provider === 'discord' && (
          <div>
            <label htmlFor="wh-thread" className={ui.label}>Mã thread (không bắt buộc)</label>
            <input id="wh-thread" value={f.threadId} onChange={(e) => set({ threadId: e.target.value })} inputMode="numeric" className={ui.field} />
          </div>
        )}
        {f.provider === 'generic' && (
          <div>
            <label htmlFor="wh-url" className={ui.label}>Địa chỉ nhận</label>
            <input id="wh-url" value={f.url} onChange={(e) => set({ url: e.target.value })} inputMode="url" placeholder="https://example.com/hooks/hbac" className={ui.field} />
          </div>
        )}

        <div>
          <label htmlFor="wh-secret" className={ui.label}>{SECRET_LABEL[f.provider]}</label>
          <input id="wh-secret" type="password" autoComplete="off" value={f.secret} onChange={(e) => set({ secret: e.target.value })} placeholder={secretHint} disabled={!canStore} className={ui.field} />
          <p className="mt-1.5 text-[13px] text-slate-500 dark:text-slate-400">Được mã hoá khi lưu và không hiện lại ở đâu, kể cả với người đã nhập.</p>
          {movedServer && (
            <p role="status" className="mt-2 flex gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[13px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-200" data-testid="ntfy-token-dropped">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden /> Máy chủ đã đổi nên token đã lưu không được dùng cho máy chủ này. Nhập token mới nếu máy chủ cần; để trống thì kênh gửi không kèm token.
            </p>
          )}
          {publicNtfy && (
            <p role="status" className="mt-2 flex gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[13px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-200" data-testid="ntfy-public-warning">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden /> ntfy.sh không có token là topic công khai: ai biết tên topic đều đọc được tin. Hãy đặt topic khó đoán hoặc dùng token.
            </p>
          )}
        </div>

        <fieldset>
          <legend className={ui.label}>Loại thông báo gửi ra kênh</legend>
          <div className="space-y-3">
            {GROUPS.map((g) => (
              <div key={g}>
                <p className="text-[13px] font-semibold text-slate-700 dark:text-slate-200">{WEBHOOK_GROUP_LABEL[g]}</p>
                {g === 'work' && <p className="text-xs text-slate-500 dark:text-slate-400">Chỉ gửi tiêu đề và liên kết, không kèm nội dung.</p>}
                <div className="mt-1 grid gap-1 sm:grid-cols-2">
                  {WEBHOOK_KINDS.filter((k) => CLUB_WEBHOOK_KINDS[k].group === g).map((k) => (
                    <label key={k} className="flex min-h-11 items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200">
                      <input type="checkbox" checked={f.kinds.includes(k)} onChange={() => toggleKind(k)} /> {CLUB_WEBHOOK_KINDS[k].label}
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Tin dành cho một người (thanh toán, vai trò, giao việc) không bao giờ ra kênh chung. Tin của CLB chỉ ra kênh khi gửi cho cả CLB.</p>
        </fieldset>

        <label className="flex min-h-11 items-center gap-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100">
          <input type="checkbox" checked={f.enabled} onChange={(e) => set({ enabled: e.target.checked })} /> Bật kênh này
        </label>

        <div className="space-y-2">
          <button type="button" onClick={() => void sendTest()} disabled={test.isPending} className={ui.button.secondary} data-testid="webhook-test">
            {test.isPending ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Send size={16} aria-hidden />} Gửi thử
          </button>
          {result && (
            <p
              role={result.ok ? 'status' : 'alert'}
              data-testid="webhook-test-result"
              className={`flex gap-2 rounded-xl px-3 py-2 text-[13px] ${result.ok ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200' : 'bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-200'}`}
            >
              {result.ok ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" aria-hidden /> : <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />} {result.text}
            </p>
          )}
        </div>
      </form>

      <div className="grid shrink-0 grid-cols-2 gap-2 border-t border-slate-100 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] dark:border-navy-700">
        <button type="button" onClick={onClose} className={ui.button.secondary}>Huỷ</button>
        <button type="button" onClick={() => void submit()} disabled={save.isPending} className={ui.button.primary} data-testid="webhook-save">
          {save.isPending && <Loader2 size={16} className="animate-spin" aria-hidden />} {f.id ? 'Lưu' : 'Thêm'}
        </button>
      </div>
    </Modal>
  );
}
