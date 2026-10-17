import { friendlyError, type MailProviderName, type MailSettingsInput } from '@hbac/contract';
import { AlertTriangle, CheckCircle2, ChevronDown, Loader2, Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/auth';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useMailSettings, useSendTestEmail, useUpdateMailSettings } from '../../services/queries';
import * as ui from '../../components/ui/styles';
import { useMailBudget } from '../../services/mail-queries';

const FIELD = ui.field;
const LABEL = ui.label;

const GMAIL_HOST = 'smtp.gmail.com';
/** A stored secret shows as a placeholder; leaving the box empty keeps it. */
const KEPT = '•••• •••• •••• •••• (đã lưu)';

/**
 * Email settings.
 *
 * The club sends from a Gmail account with an App Password, so that is the
 * whole default form: address, App Password, sender name. Server and port
 * are filled in. Any other SMTP server, or Resend, sits under "Nâng cao".
 */
export function MailSettingsPanel() {
  const { member } = useAuth();
  // The day's sending, beside the account (Plan BF); read only by those who send campaigns.
  const budget = useMailBudget();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const { data: settings } = useMailSettings();
  const save = useUpdateMailSettings();
  const test = useSendTestEmail();

  const [advanced, setAdvanced] = useState(false);
  const [provider, setProvider] = useState<MailProviderName>('smtp');
  const [fromAddress, setFromAddress] = useState('');
  const [fromName, setFromName] = useState('');
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('465');
  const [smtpUser, setSmtpUser] = useState('');
  const [password, setPassword] = useState('');
  const [resendApiKey, setResendApiKey] = useState('');
  const [seeded, setSeeded] = useState(false);
  const [lastTest, setLastTest] = useState<{ ok: boolean; text: string } | null>(null);

  // Seed once; a background refetch must not overwrite what is being typed.
  useEffect(() => {
    if (seeded || !settings) return;
    setProvider(settings.provider);
    setFromAddress(settings.fromAddress);
    setFromName(settings.fromName);
    setSmtpHost(settings.smtpHost);
    setSmtpPort(String(settings.smtpPort || 465));
    setSmtpUser(settings.smtpUser);
    // Anything other than Gmail over SMTP opens the advanced section.
    setAdvanced(settings.provider !== 'smtp' || (settings.smtpHost !== '' && settings.smtpHost !== GMAIL_HOST));
    setSeeded(true);
  }, [settings, seeded]);

  const gmail = !advanced;

  const handleSave = async () => {
    const payload: MailSettingsInput = gmail
      ? { provider: 'smtp', fromAddress, fromName, smtpHost: GMAIL_HOST, smtpPort: 465, smtpUser: fromAddress.trim() }
      : provider === 'smtp'
        ? { provider, fromAddress, fromName, smtpHost, smtpPort: Number(smtpPort), smtpUser }
        : { provider, fromAddress, fromName };
    // Only send a secret that was typed: omitted means "keep the stored one".
    if (payload.provider === 'smtp' && password) payload.smtpPassword = password;
    if (payload.provider === 'resend' && resendApiKey) payload.resendApiKey = resendApiKey;
    try {
      await save.mutateAsync(payload);
      setPassword('');
      setResendApiKey('');
      setLastTest(null);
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

  const b = budget.data;
  return (
    // As drawn (Plan BF): the account in a card, the day's sending beside it.
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
    <section aria-labelledby="mail-out" className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm dark:border-navy-700 dark:bg-navy-800">
      <div className="border-b border-slate-100 px-5 py-4 dark:border-navy-700">
        <h3 id="mail-out" className="text-sm font-bold text-slate-800 dark:text-slate-100">Email gửi đi</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">Mail thông báo bill, nhắc nợ, đợt gửi và mời thành viên đều đi từ đây</p>
      </div>
      <div className="space-y-4 p-5">

      <div className="grid gap-3">
        <div>
          <label htmlFor="mail-from" className={LABEL}>{gmail ? 'Gmail gửi' : 'Địa chỉ gửi'}</label>
          <input id="mail-from" type="email" value={fromAddress} onChange={(e) => setFromAddress(e.target.value)} placeholder="ten-clb@gmail.com" className={FIELD} />
        </div>
        <div>
          <label htmlFor="mail-from-name" className={LABEL}>Tên người gửi</label>
          <input id="mail-from-name" value={fromName} onChange={(e) => setFromName(e.target.value)} placeholder="HBAC" className={FIELD} />
        </div>
      </div>

      {gmail && (
        <div>
          <label htmlFor="mail-app-password" className={LABEL}>App Password</label>
          <input
            id="mail-app-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={settings?.hasPassword && settings.smtpHost === GMAIL_HOST ? KEPT : 'abcd efgh ijkl mnop'}
            aria-describedby="mail-app-password-hint"
            className={`${FIELD} font-mono`}
          />
          <p id="mail-app-password-hint" className="mt-1 text-xs text-slate-500 dark:text-slate-400">Mật khẩu ứng dụng 16 ký tự của Google, không phải mật khẩu Gmail.</p>
          <details className="mt-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-navy-900 dark:text-slate-300">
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
              <li>Dán mã 16 ký tự vào ô trên (có dấu cách cũng được), bấm Lưu rồi Gửi thử.</li>
            </ol>
          </details>
        </div>
      )}

      <div className="border-t border-slate-100 pt-3 dark:border-navy-700">
        <button
          type="button"
          onClick={() => setAdvanced((a) => !a)}
          aria-expanded={advanced}
          className="-my-1 flex items-center gap-1.5 py-1 text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300"
        >
          <ChevronDown size={16} aria-hidden className={`transition-transform ${advanced ? '' : '-rotate-90'}`} />
          Nâng cao: máy chủ SMTP khác hoặc Resend
        </button>
        {advanced && (
          <div className="mt-3 space-y-3 rounded-xl border border-slate-200 p-3 dark:border-navy-700">
            <div>
              <label htmlFor="mail-provider" className={LABEL}>Kênh gửi</label>
              <select id="mail-provider" value={provider} onChange={(e) => setProvider(e.target.value as MailProviderName)} className={`${FIELD} pr-9`}>
                <option value="smtp">SMTP</option>
                <option value="resend">Resend (HTTP API)</option>
              </select>
            </div>
            {provider === 'smtp' ? (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label htmlFor="smtp-host" className={LABEL}>Máy chủ SMTP</label>
                    <input id="smtp-host" value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} placeholder="smtp.example.com" className={FIELD} />
                  </div>
                  <div>
                    <label htmlFor="smtp-port" className={LABEL}>Cổng</label>
                    <input id="smtp-port" type="number" value={smtpPort} onChange={(e) => setSmtpPort(e.target.value)} className={FIELD} />
                  </div>
                </div>
                {Number(smtpPort) === 587 && (
                  <p className="flex gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                    <AlertTriangle size={14} className="mt-0.5 shrink-0" /> Cổng 587 chưa ổn định trên Cloudflare Workers, nên dùng 465.
                  </p>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="smtp-user" className={LABEL}>Tài khoản</label>
                    <input id="smtp-user" value={smtpUser} onChange={(e) => setSmtpUser(e.target.value)} className={FIELD} />
                  </div>
                  <div>
                    <label htmlFor="smtp-pass" className={LABEL}>Mật khẩu</label>
                    <input
                      id="smtp-pass"
                      type="password"
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={settings?.hasPassword ? KEPT : ''}
                      className={FIELD}
                    />
                  </div>
                </div>
              </>
            ) : (
              <div>
                <label htmlFor="resend-key" className={LABEL}>Resend API key</label>
                <input
                  id="resend-key"
                  type="password"
                  autoComplete="new-password"
                  value={resendApiKey}
                  onChange={(e) => setResendApiKey(e.target.value)}
                  placeholder={settings?.hasApiKey ? KEPT : 're_...'}
                  className={FIELD}
                />
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={() => void handleSave()} disabled={save.isPending} className={ui.button.primary}>
          {save.isPending && <Loader2 size={16} className="animate-spin" aria-hidden />} Lưu
        </button>
        <button onClick={() => void handleTest()} disabled={test.isPending} title={member?.email ? `Gửi tới ${member.email}` : undefined} className={ui.button.secondary}>
          {test.isPending ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Send size={16} aria-hidden />} Gửi thử cho tôi
        </button>
      </div>
      {lastTest && (
        <p
          role="status"
          data-testid="mail-test-result"
          className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
            lastTest.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
              : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300'
          }`}
        >
          {lastTest.ok ? <CheckCircle2 size={14} className="mt-0.5 shrink-0" /> : <AlertTriangle size={14} className="mt-0.5 shrink-0" />}
          <span className="break-words">{lastTest.text}</span>
        </p>
      )}

      </div>
    </section>

    {b && (
      <section aria-label="Mail đã gửi hôm nay" className="space-y-2.5 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm dark:border-navy-700 dark:bg-navy-800">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Hôm nay</p>
        <p><b className="text-3xl font-extrabold tabular-nums text-slate-900 dark:text-white">{b.sent24h}</b><span className="text-slate-500 dark:text-slate-400"> / {b.budget} mail</span></p>
        <div aria-hidden className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-navy-700">
          <div className={`h-full rounded-full ${b.left === 0 ? 'bg-rose-500' : 'bg-brand-600'}`} style={{ width: `${Math.min(100, (b.sent24h / Math.max(1, b.budget)) * 100)}%` }} />
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">Hệ thống tự dừng ở {b.budget} mail trong 24 giờ để Gmail không khoá tài khoản.</p>
      </section>
    )}
    </div>
  );
}
