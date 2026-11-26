import { friendlyError, type MailSettings, type MailSettingsInput } from '@hbac/contract';
import { AlertTriangle, CheckCircle2, Loader2, Send } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useAuth } from '../../contexts/auth';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useMailSettings, useRemoveMailAccount, useSendTestEmail, useUpdateMailSettings } from '../../services/queries';
import { Tabs } from '../../components/ui/Tabs';
import { useConfirm } from '../../contexts/confirm';
import * as ui from '../../components/ui/styles';
import { Spinner } from '../../components/ui/Spinner';
import { useMailBudget } from '../../services/mail-queries';
import { SettingsActions } from './settings-actions';
import { SaveBar, SettingsCard, SettingsRow } from './settings-ui';

const GMAIL_HOST = 'smtp.gmail.com';
/** A stored secret is never shown: the field stays empty, and leaving it empty keeps it. */
const KEPT = 'Đã lưu, nhập mã mới để thay';

/** Gmail is SMTP to smtp.gmail.com with the address as the account, so it is a channel of its own here. */
type Channel = 'gmail' | 'smtp' | 'resend';
const CHANNELS: { value: Channel; label: string }[] = [
  { value: 'gmail', label: 'Gmail' },
  { value: 'smtp', label: 'SMTP' },
  { value: 'resend', label: 'Resend' },
];

type Form = { channel: Channel; fromAddress: string; fromName: string; smtpHost: string; smtpPort: string; smtpUser: string; dailyBudget: string; replyInbox: string; replyForwardTo: string };

/** What the screen shows for the stored settings: any SMTP server other than Gmail's is "SMTP". */
function formOf(s: MailSettings): Form {
  const channel: Channel = s.provider === 'resend' ? 'resend' : s.smtpHost !== '' && s.smtpHost !== GMAIL_HOST ? 'smtp' : 'gmail';
  return { channel, fromAddress: s.fromAddress, fromName: s.fromName, smtpHost: s.smtpHost, smtpPort: String(s.smtpPort || 465), smtpUser: s.smtpUser, dailyBudget: String(s.dailyBudget), replyInbox: s.replyInbox ?? '', replyForwardTo: s.replyForwardTo ?? '' };
}

const sameForm = (a: Form, b: Form) => (Object.keys(a) as (keyof Form)[]).every((k) => a[k] === b[k]);

/**
 * Email settings (Plan BJ): a status card with the channel in use and the day's sending, then
 * one card of rows. The club sends from a Gmail account with an App Password, so Gmail asks for
 * the address, the App Password and the sender's name only; another SMTP server or Resend are
 * the other two channels.
 */
export function MailSettingsPanel() {
  // Two accounts (Plan CG 3): the backup sends on when the main one has used its day.
  const [account, setAccount] = useState<1 | 2>(1);
  return (
    <>
      <Tabs label="Tài khoản gửi" value={String(account)} onChange={(k) => setAccount(k === '2' ? 2 : 1)}
        items={[{ key: '1', label: 'Tài khoản chính' }, { key: '2', label: 'Tài khoản dự phòng' }]} />
      <MailAccountForm key={account} account={account} />
    </>
  );
}

function MailAccountForm({ account }: { account: 1 | 2 }) {
  const { member } = useAuth();
  const confirm = useConfirm();
  const remove = useRemoveMailAccount();
  // The day's sending, in the status card (Plan BF); read only by those who send campaigns.
  const budget = useMailBudget();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const { data: settings } = useMailSettings(account);
  const save = useUpdateMailSettings();
  const test = useSendTestEmail(account);

  const [form, setForm] = useState<Form | null>(null);
  const [password, setPassword] = useState('');
  const [resendApiKey, setResendApiKey] = useState('');
  const [lastTest, setLastTest] = useState<{ ok: boolean; text: string } | null>(null);

  // Seed once (and again after a save); a background refetch must not overwrite what is being typed.
  useEffect(() => {
    if (form || !settings) return;
    setForm(formOf(settings));
  }, [settings, form]);

  const handleSave = async () => {
    if (!form) return;
    const { channel, fromAddress, fromName, smtpHost, smtpPort, smtpUser, dailyBudget, replyInbox, replyForwardTo } = form;
    const common = { account, dailyBudget: Number(dailyBudget), ...(account === 1 ? { replyInbox: replyInbox.trim(), replyForwardTo: replyForwardTo.trim() } : {}) };
    const payload: MailSettingsInput =
      channel === 'gmail'
        ? { ...common, provider: 'smtp', fromAddress, fromName, smtpHost: GMAIL_HOST, smtpPort: 465, smtpUser: fromAddress.trim() }
        : channel === 'smtp'
          ? { ...common, provider: 'smtp', fromAddress, fromName, smtpHost, smtpPort: Number(smtpPort), smtpUser }
          : { ...common, provider: 'resend', fromAddress, fromName };
    // Only send a secret that was typed: omitted means "keep the stored one".
    if (payload.provider === 'smtp' && password) payload.smtpPassword = password;
    if (payload.provider === 'resend' && resendApiKey) payload.resendApiKey = resendApiKey;
    try {
      // Resolves once the settings were read again, so the form is seeded from what was stored.
      await save.mutateAsync(payload);
      setPassword('');
      setResendApiKey('');
      setLastTest(null);
      setForm(null);
      toast.success('Đã lưu cấu hình email');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  const handleTest = async () => {
    setLastTest(null);
    try {
      const res = await test.mutateAsync();
      setLastTest(
        res.ok
          ? { ok: true, text: `Đã gửi tới ${res.to}. Kiểm tra hộp thư (cả mục Spam).` }
          : { ok: false, text: res.quotaExceeded ? `Hết lượt gửi trong ngày: ${res.error}` : (res.error ?? 'Gửi thất bại') },
      );
    } catch (e) {
      if (!handleAuthError(e)) setLastTest({ ok: false, text: friendlyError(e) });
    }
  };

  const handleRemove = async () => {
    if (!(await confirm('Bỏ tài khoản dự phòng? Mail chỉ còn gửi từ tài khoản chính.', { title: 'Bỏ tài khoản dự phòng', danger: true, confirmText: 'Bỏ' }))) return;
    try {
      await remove.mutateAsync();
      setForm(null);
      toast.success('Đã bỏ tài khoản dự phòng');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  const testButton = (
    <SettingsActions>
      {account === 2 && settings?.configured && (
        <button type="button" onClick={() => void handleRemove()} disabled={remove.isPending} className={ui.button.dangerSoft}>Bỏ tài khoản này</button>
      )}
      <button type="button" onClick={() => void handleTest()} disabled={test.isPending} title={member?.email ? `Gửi tới ${member.email}` : undefined} className={ui.button.secondarySm}>
        {test.isPending ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Send size={16} aria-hidden />} Gửi thử cho tôi
      </button>
    </SettingsActions>
  );

  if (!settings || !form) return <>{testButton}<Spinner /></>;

  const saved = formOf(settings);
  const dirty = !sameForm(form, saved) || password !== '' || resendApiKey !== '';
  const set = (patch: Partial<Form>) => setForm({ ...form, ...patch });
  const reset = () => {
    setForm(saved);
    setPassword('');
    setResendApiKey('');
  };

  // What is stored, not what is being typed: the status says how mail goes out right now.
  const configured = Boolean(settings.fromAddress) && (settings.provider === 'resend' ? settings.hasApiKey : settings.smtpHost !== '' && settings.hasPassword);
  const savedName = CHANNELS.find((c) => c.value === saved.channel)?.label ?? 'SMTP';
  // This account's day (Plan CG 4); the totals only when the server is older than the accounts.
  const b = budget.data ? (budget.data.accounts ? budget.data.accounts.find((a) => a.account === account) : account === 1 ? budget.data : undefined) : undefined;

  return (
    <>
      {testButton}

      <SettingsCard label="Tình trạng gửi mail">
        <div className="flex flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5">
          <div className="flex min-w-0 items-center gap-3.5">
            <span
              aria-hidden
              className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
                configured
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
              }`}
            >
              {configured ? <CheckCircle2 size={20} /> : <AlertTriangle size={20} />}
            </span>
            <div className="min-w-0">
              <p className="text-[15px] font-bold text-slate-900 dark:text-slate-100">
                {configured ? `Đang gửi qua ${savedName}` : account === 2 ? 'Chưa có tài khoản dự phòng' : 'Chưa cấu hình gửi mail'}
              </p>
              <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">
                {account === 2 && !configured
                  ? 'Tài khoản chính hết hạn mức thì mail tự gửi tiếp từ tài khoản này.'
                  : configured ? 'Đổi tài khoản thì gửi thử một mail.' : 'Điền tài khoản, lưu, rồi gửi thử.'}
              </p>
            </div>
          </div>
          {b && (
            <div className="w-full shrink-0 sm:w-72" title={`Hệ thống tự dừng ở ${b.budget} mail trong 24 giờ để Gmail không khoá tài khoản.`}>
              <div className="flex items-baseline justify-between gap-3 text-[13px]">
                <span className="whitespace-nowrap text-slate-500 dark:text-slate-400">Đã gửi trong 24 giờ</span>
                <span className="whitespace-nowrap font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {b.sent24h} trên {b.budget}
                </span>
              </div>
              <div aria-hidden className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-navy-700">
                <div
                  className={`h-full rounded-full ${b.left === 0 ? 'bg-rose-600 dark:bg-rose-400' : 'bg-brand-600 dark:bg-brand-400'}`}
                  style={{ width: `${Math.min(100, (b.sent24h / Math.max(1, b.budget)) * 100)}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </SettingsCard>

      {lastTest && (
        <p
          role="status"
          data-testid="mail-test-result"
          className={`flex items-start gap-2 rounded-xl border p-3 text-sm ${
            lastTest.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
              : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300'
          }`}
        >
          {lastTest.ok ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" aria-hidden /> : <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />}
          <span className="break-words">{lastTest.text}</span>
        </p>
      )}

      <SettingsCard label="Tài khoản gửi mail" footer={<SaveBar dirty={dirty} saving={save.isPending} onSave={() => void handleSave()} onReset={reset} />}>
        <SettingsRow label={<span id="mail-channel-label">Kênh gửi</span>} hint="Gmail cho tài khoản Google; SMTP hoặc Resend cho dịch vụ khác.">
          <ChannelPicker value={form.channel} onChange={(channel) => set({ channel })} />
        </SettingsRow>

        <SettingsRow label={form.channel === 'gmail' ? 'Gmail gửi' : 'Địa chỉ gửi'} htmlFor="mail-from">
          <input id="mail-from" type="email" value={form.fromAddress} onChange={(e) => set({ fromAddress: e.target.value })} placeholder="ten-clb@gmail.com" className={ui.field} />
        </SettingsRow>
        <SettingsRow label="Tên người gửi" htmlFor="mail-from-name">
          <input id="mail-from-name" value={form.fromName} onChange={(e) => set({ fromName: e.target.value })} placeholder="HBAC" className={ui.field} />
        </SettingsRow>
        <SettingsRow label="Hạn mức mỗi ngày" hint="Số mail tối đa trong 24 giờ. Gmail cho 500." htmlFor="mail-budget">
          <input id="mail-budget" type="number" min={1} value={form.dailyBudget} onChange={(e) => set({ dailyBudget: e.target.value })} className={`${ui.fieldBox} w-32`} />
        </SettingsRow>

        {form.channel === 'gmail' && (
          <SettingsRow label="App Password" hint="Mật khẩu ứng dụng 16 ký tự, không phải mật khẩu Gmail." htmlFor="mail-app-password" align="start">
            <input
              id="mail-app-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={settings.hasPassword && settings.smtpHost === GMAIL_HOST ? KEPT : 'abcd efgh ijkl mnop'}
              className={`${ui.field} font-mono placeholder:font-sans`}
            />
            <details className="mt-2 rounded-xl bg-slate-50 p-3 text-[13px] text-slate-600 dark:bg-navy-900 dark:text-slate-300">
              <summary className="-my-1 cursor-pointer py-1 font-semibold">Lấy App Password ở đâu?</summary>
              <ol className="mt-2 list-decimal space-y-1 pl-4">
                <li>Đăng nhập Gmail của CLB, bật <strong>Xác minh 2 bước</strong> ở myaccount.google.com/security.</li>
                <li>
                  Mở{' '}
                  <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer noopener" className="font-semibold text-brand-700 underline dark:text-brand-300">
                    myaccount.google.com/apppasswords
                  </a>
                  , đặt tên "HBAC", bấm Tạo.
                </li>
                <li>Dán mã 16 ký tự vào ô trên, Lưu thay đổi rồi Gửi thử.</li>
              </ol>
            </details>
          </SettingsRow>
        )}

        {form.channel === 'smtp' && (
          <>
            <SettingsRow label="Máy chủ SMTP" htmlFor="smtp-host">
              <input id="smtp-host" value={form.smtpHost} onChange={(e) => set({ smtpHost: e.target.value })} placeholder="smtp.example.com" className={ui.field} />
            </SettingsRow>
            <SettingsRow label="Cổng" htmlFor="smtp-port" align="start">
              <input id="smtp-port" type="number" value={form.smtpPort} onChange={(e) => set({ smtpPort: e.target.value })} className={`${ui.fieldBox} w-32`} />
              {Number(form.smtpPort) === 587 && (
                <p className="mt-2 flex gap-2 rounded-xl bg-amber-50 p-3 text-[13px] text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden /> Cổng 587 chưa ổn định trên Cloudflare Workers, nên dùng 465.
                </p>
              )}
            </SettingsRow>
            <SettingsRow label="Tài khoản" htmlFor="smtp-user">
              <input id="smtp-user" value={form.smtpUser} onChange={(e) => set({ smtpUser: e.target.value })} className={ui.field} />
            </SettingsRow>
            <SettingsRow label="Mật khẩu" htmlFor="smtp-pass">
              <input
                id="smtp-pass"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={settings.hasPassword ? KEPT : ''}
                className={ui.field}
              />
            </SettingsRow>
          </>
        )}

        {account === 1 && (
          <>
            <SettingsRow label="Nhận phản hồi trên web" hint="Địa chỉ Email Routing chuyển vào hệ thống. Để trống là tắt." htmlFor="mail-reply-inbox">
              <input id="mail-reply-inbox" type="email" value={form.replyInbox} onChange={(e) => set({ replyInbox: e.target.value })} placeholder="phanhoi@hbac.io.vn" className={ui.field} />
            </SettingsRow>
            <SettingsRow label="Chuyển tiếp bản gốc tới" hint="Địa chỉ đã xác minh trong Email Routing." htmlFor="mail-reply-forward">
              <input id="mail-reply-forward" type="email" value={form.replyForwardTo} onChange={(e) => set({ replyForwardTo: e.target.value })} placeholder="clb@gmail.com" className={ui.field} />
            </SettingsRow>
          </>
        )}
        {form.channel === 'resend' && (
          <SettingsRow label="Resend API key" htmlFor="resend-key">
            <input
              id="resend-key"
              type="password"
              autoComplete="new-password"
              value={resendApiKey}
              onChange={(e) => setResendApiKey(e.target.value)}
              placeholder={settings.hasApiKey ? KEPT : 're_...'}
              className={ui.field}
            />
          </SettingsRow>
        )}
      </SettingsCard>
    </>
  );
}

/** Three options in one track (the APG radio group): one Tab stop, the arrows move and choose. */
function ChannelPicker({ value, onChange }: { value: Channel; onChange: (c: Channel) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent, i: number) => {
    const n = CHANNELS.length;
    const to = { ArrowRight: (i + 1) % n, ArrowDown: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, ArrowUp: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = CHANNELS[to];
    if (!next) return;
    onChange(next.value);
    refs.current[to]?.focus();
  };
  return (
    <div role="radiogroup" aria-labelledby="mail-channel-label" className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-navy-900">
      {CHANNELS.map((c, i) => {
        const on = c.value === value;
        return (
          <button
            key={c.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(c.value)}
            onKeyDown={(e) => onKey(e, i)}
            className={`min-h-10 rounded-lg px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 sm:min-h-9 dark:focus-visible:ring-brand-400 ${
              on
                ? 'bg-white text-slate-900 shadow-sm dark:bg-navy-700 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            {c.label}
          </button>
        );
      })}
    </div>
  );
}
