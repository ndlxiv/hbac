import {
  CLUB_WEBHOOK_KINDS, WEBHOOK_GROUP_LABEL, WEBHOOK_KINDS, WEBHOOK_NAME_MAX, friendlyError, ntfyServer,
  type TelegramChat, type WebhookChannel, type WebhookChannelInput, type WebhookKind, type WebhookKindGroup, type WebhookProvider,
} from '@hbac/contract';
import { AlertTriangle, CheckCircle2, Loader2, Search, Send } from 'lucide-react';
import { useState } from 'react';
import * as ui from '../../components/ui/styles';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useFindTelegramChats, useSaveWebhookChannel, useTestWebhookChannel } from '../../services/webhook-queries';

/*
 * One channel's form (Plan DV), in pieces: the dialog that adds or edits a channel and the steps a provider with no
 * channel shows on its page (Plan DX) are built from the same fields and the same actions.
 */

const SECRET_LABEL: Record<WebhookProvider, string> = {
  ntfy: 'Token (không bắt buộc)',
  discord: 'URL webhook Discord',
  telegram: 'Token bot Telegram',
  generic: 'Khoá ký (không bắt buộc)',
};
const GROUPS: WebhookKindGroup[] = ['news', 'work'];
const NOTE = 'mt-2 flex gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[13px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-200';

export interface Form {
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

export const blankForm = (provider: WebhookProvider): Form => ({ name: '', provider, origin: 'https://ntfy.sh', topic: '', chatId: '', threadId: '', url: '', secret: '', kinds: [...WEBHOOK_KINDS], enabled: true });

export const formOf = (c: WebhookChannel): Form => ({
  id: c.id, name: c.name, provider: c.provider, origin: c.target.origin ?? '', topic: c.target.topic ?? '', chatId: c.target.chatId ?? '',
  threadId: c.target.threadId ?? '', url: c.target.url ?? '', secret: '', kinds: c.kinds, enabled: c.enabled,
});

/** The channel as the server takes it: only the fields its provider uses; an empty secret keeps the saved one. */
export function inputOf(f: Form): WebhookChannelInput {
  const target = f.provider === 'ntfy' ? { origin: f.origin.trim(), topic: f.topic.trim() }
    : f.provider === 'telegram' ? { chatId: f.chatId.trim(), ...(f.threadId.trim() ? { threadId: f.threadId.trim() } : {}) }
    : f.provider === 'discord' ? (f.threadId.trim() ? { threadId: f.threadId.trim() } : {})
    : { url: f.url.trim() };
  return { ...(f.id ? { id: f.id } : {}), name: f.name.trim(), provider: f.provider, target, secret: f.secret.trim(), kinds: f.kinds, enabled: f.enabled };
}

/** The form's state and what its buttons do: save, send a test, find the Telegram groups. */
export function useChannelForm(initial: Form, saved: WebhookChannel | null, onSaved: () => void) {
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

  const submit = async () => {
    setProblem(null);
    try {
      await save.mutateAsync(inputOf(f));
      toast.success(f.id ? `Đã lưu kênh ${f.name.trim()}` : `Đã thêm kênh ${f.name.trim()}`);
      onSaved();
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

  return {
    f, set, problem, result, chats, saved, hasSecret, movedServer, submit, sendTest, findChats,
    saving: save.isPending, testing: test.isPending, finding: find.isPending,
  };
}

export type ChannelFormState = ReturnType<typeof useChannelForm>;

export function FormProblem({ form }: { form: ChannelFormState }) {
  if (!form.problem) return null;
  return <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-[13px] text-rose-800 dark:bg-rose-500/10 dark:text-rose-200" data-testid="webhook-form-error">{form.problem}</p>;
}

export function NameField({ form, autoFocus }: { form: ChannelFormState; autoFocus?: boolean }) {
  return (
    <div>
      <label htmlFor="wh-name" className={ui.label}>Tên kênh</label>
      <input id="wh-name" value={form.f.name} onChange={(e) => form.set({ name: e.target.value })} maxLength={WEBHOOK_NAME_MAX} placeholder="Thông báo CLB" className={ui.field} data-autofocus={autoFocus ? true : undefined} />
    </div>
  );
}

/** ntfy's server and topic, or the generic webhook's address; the other providers have none. */
export function AddressFields({ form }: { form: ChannelFormState }) {
  const { f, set } = form;
  if (f.provider === 'ntfy') {
    return (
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
    );
  }
  if (f.provider === 'generic') {
    return (
      <div>
        <label htmlFor="wh-url" className={ui.label}>Địa chỉ nhận</label>
        <input id="wh-url" value={f.url} onChange={(e) => set({ url: e.target.value })} inputMode="url" placeholder="https://example.com/hooks/hbac" className={ui.field} />
      </div>
    );
  }
  return null;
}

/** Telegram's group, found with the bot's token or typed, and the topic inside it. */
export function TelegramFields({ form }: { form: ChannelFormState }) {
  const { f, set, chats, hasSecret, finding, findChats } = form;
  const noToken = !f.secret.trim() && !hasSecret;
  return (
    <div className="space-y-3">
      <div>
        <label htmlFor="wh-chat" className={ui.label}>Chat ID của nhóm</label>
        <div className="flex gap-2">
          <input id="wh-chat" value={f.chatId} onChange={(e) => set({ chatId: e.target.value })} placeholder="-1001234567890" className={ui.field} />
          <button type="button" onClick={() => void findChats()} disabled={finding || noToken} className={`${ui.button.secondary} shrink-0`}>
            {finding ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Search size={16} aria-hidden />} Tìm nhóm
          </button>
        </div>
        {noToken && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Nhập token bot Telegram để tìm nhóm.</p>}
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
  );
}

export function ThreadField({ form }: { form: ChannelFormState }) {
  return (
    <div>
      <label htmlFor="wh-thread" className={ui.label}>Mã thread (không bắt buộc)</label>
      <input id="wh-thread" value={form.f.threadId} onChange={(e) => form.set({ threadId: e.target.value })} inputMode="numeric" className={ui.field} />
    </div>
  );
}

export function SecretField({ form, canStore }: { form: ChannelFormState; canStore: boolean }) {
  const { f, set, saved, hasSecret, movedServer } = form;
  const publicNtfy = f.provider === 'ntfy' && /^https:\/\/ntfy\.sh\/?$/i.test(f.origin.trim()) && !f.secret.trim() && !hasSecret;
  return (
    <div>
      <label htmlFor="wh-secret" className={ui.label}>{SECRET_LABEL[f.provider]}</label>
      <input id="wh-secret" type="password" autoComplete="off" value={f.secret} onChange={(e) => set({ secret: e.target.value })} placeholder={hasSecret ? `Đã lưu (kết thúc bằng ${saved?.secretTail || '…'}). Để trống để giữ nguyên.` : undefined} disabled={!canStore} className={ui.field} />
      <p className="mt-1.5 text-[13px] text-slate-500 dark:text-slate-400">Được mã hoá khi lưu và không hiện lại ở đâu, kể cả với người đã nhập.</p>
      {movedServer && (
        <p role="status" className={NOTE} data-testid="ntfy-token-dropped">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden /> Máy chủ đã đổi nên token đã lưu không được dùng cho máy chủ này. Nhập token mới nếu máy chủ cần; để trống thì kênh gửi không kèm token.
        </p>
      )}
      {publicNtfy && (
        <p role="status" className={NOTE} data-testid="ntfy-public-warning">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden /> ntfy.sh không có token là topic công khai: ai biết tên topic đều đọc được tin. Hãy đặt topic khó đoán hoặc dùng token.
        </p>
      )}
    </div>
  );
}

/** What the channel gets, and whether it is on. */
export function KindFields({ form }: { form: ChannelFormState }) {
  const { f, set } = form;
  const toggleKind = (k: WebhookKind) => set({ kinds: f.kinds.includes(k) ? f.kinds.filter((x) => x !== k) : [...f.kinds, k] });
  return (
    <>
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
    </>
  );
}

export function TestSend({ form }: { form: ChannelFormState }) {
  const { result, testing, sendTest } = form;
  return (
    <div className="space-y-2">
      <button type="button" onClick={() => void sendTest()} disabled={testing} className={ui.button.secondary} data-testid="webhook-test">
        {testing ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Send size={16} aria-hidden />} Gửi thử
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
  );
}
