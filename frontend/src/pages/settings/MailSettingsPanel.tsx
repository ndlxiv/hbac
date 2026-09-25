import { friendlyError, type MailProviderName, type MailSettingsInput } from '@hbac/contract';
import { AlertTriangle, CheckCircle2, Loader2, Mail, Save, Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useToast } from '../../contexts/toast';
import { useAuth } from '../../contexts/auth';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useMailSettings, useSendTestEmail, useUpdateMailSettings } from '../../services/queries';

const FIELD =
  'w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none transition-shadow focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-100';
const LABEL = 'mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400';

/** A stored secret shows as a placeholder; leaving the box empty keeps it. */
const KEPT = '•••••••• (đã lưu)';

export function MailSettingsPanel() {
  const { member } = useAuth();
  const toast = useToast();
  const handleAuthError = useAuthGuard();

  const { data: settings } = useMailSettings();
  const save = useUpdateMailSettings();
  const test = useSendTestEmail();

  const [provider, setProvider] = useState<MailProviderName>('smtp');
  const [fromAddress, setFromAddress] = useState('');
  const [fromName, setFromName] = useState('');
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('465');
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPassword, setSmtpPassword] = useState('');
  const [resendApiKey, setResendApiKey] = useState('');

  const [seeded, setSeeded] = useState(false);
  const [lastTest, setLastTest] = useState<{ ok: boolean; text: string } | null>(null);

  // Seed once, then leave the form alone: a background refetch must not
  // overwrite what someone is typing.
  useEffect(() => {
    if (seeded || !settings) return;
    setProvider(settings.provider);
    setFromAddress(settings.fromAddress);
    setFromName(settings.fromName);
    setSmtpHost(settings.smtpHost);
    setSmtpPort(String(settings.smtpPort || 465));
    setSmtpUser(settings.smtpUser);
    setSeeded(true);
  }, [settings, seeded]);

  const handleSave = async () => {
    const payload: MailSettingsInput = { provider, fromAddress, fromName };
    if (provider === 'smtp') {
      payload.smtpHost = smtpHost;
      payload.smtpPort = Number(smtpPort);
      payload.smtpUser = smtpUser;
      // Only send the secret when it was actually typed — omitting it means
      // "keep the stored one", so editing the sender name cannot wipe it.
      if (smtpPassword) payload.smtpPassword = smtpPassword;
    } else if (resendApiKey) {
      payload.resendApiKey = resendApiKey;
    }

    try {
      await save.mutateAsync(payload);
      setSmtpPassword('');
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
      if (res.ok) {
        setLastTest({ ok: true, text: `Đã gửi tới ${res.to} qua ${res.provider}. Kiểm tra hộp thư (cả mục Spam).` });
      } else {
        setLastTest({
          ok: false,
          text: res.quotaExceeded ? `Hết quota gửi: ${res.error}` : (res.error ?? 'Gửi thất bại'),
        });
      }
    } catch (e) {
      if (!handleAuthError(e)) setLastTest({ ok: false, text: friendlyError(e) });
    }
  };

  const port = Number(smtpPort);

  return (
    <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm dark:border-navy-700 dark:bg-navy-800">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200">
        <Mail size={16} className="text-brand-600 dark:text-brand-400" /> Cấu hình email
      </h3>

      {settings?.usingEnvFallback && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
          Đang dùng cấu hình từ biến môi trường lúc deploy. Lưu form này để chuyển sang quản lý tại đây.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="mail-provider" className={LABEL}>Kênh gửi</label>
          <select
            id="mail-provider"
            value={provider}
            onChange={(e) => setProvider(e.target.value as MailProviderName)}
            className={`${FIELD} pr-9`}
          >
            <option value="smtp">SMTP</option>
            <option value="resend">Resend (HTTP API)</option>
          </select>
        </div>
        <div>
          <label htmlFor="mail-from-name" className={LABEL}>Tên người gửi</label>
          <input
            id="mail-from-name"
            value={fromName}
            onChange={(e) => setFromName(e.target.value)}
            placeholder="HBAC Finance"
            className={FIELD}
          />
        </div>
      </div>

      <div>
        <label htmlFor="mail-from" className={LABEL}>Địa chỉ gửi</label>
        <input
          id="mail-from"
          type="email"
          value={fromAddress}
          onChange={(e) => setFromAddress(e.target.value)}
          placeholder="no-reply@ten-mien-cua-ban.vn"
          className={FIELD}
        />
        <p className="mt-1 text-[11px] text-slate-400">
          Nên dùng domain riêng đã cấu hình SPF/DKIM, nếu không thư dễ vào Spam.
        </p>
      </div>

      {provider === 'smtp' ? (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="smtp-host" className={LABEL}>Máy chủ SMTP</label>
              <input
                id="smtp-host"
                value={smtpHost}
                onChange={(e) => setSmtpHost(e.target.value)}
                placeholder="smtp.mx.cloudflare.net"
                className={FIELD}
              />
            </div>
            <div>
              <label htmlFor="smtp-port" className={LABEL}>Cổng</label>
              <input
                id="smtp-port"
                type="number"
                value={smtpPort}
                onChange={(e) => setSmtpPort(e.target.value)}
                className={FIELD}
              />
            </div>
          </div>

          {port === 25 && (
            <p className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" />
              Cloudflare chặn cổng 25. Dùng 465 hoặc 587.
            </p>
          )}
          {port === 587 && (
            <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" />
              Cổng 587 dùng STARTTLS, vốn chưa ổn định trên Cloudflare Workers. Khuyến nghị 465.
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
                value={smtpPassword}
                onChange={(e) => setSmtpPassword(e.target.value)}
                placeholder={settings?.hasPassword ? KEPT : 'Nhập mật khẩu SMTP'}
                className={FIELD}
              />
              <p className="mt-1 text-[11px] text-slate-400">Để trống nếu không muốn đổi. Lưu dạng mã hoá.</p>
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
          <p className="mt-1 text-[11px] text-slate-400">Để trống nếu không muốn đổi. Lưu dạng mã hoá.</p>
        </div>
      )}

      {lastTest && (
        <p
          className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
            lastTest.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
              : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300'
          }`}
        >
          {lastTest.ok ? (
            <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
          ) : (
            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          )}
          <span className="break-words">{lastTest.text}</span>
        </p>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          onClick={() => void handleSave()}
          disabled={save.isPending}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-brand-600 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-60"
        >
          {save.isPending ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Lưu cấu hình
        </button>
        <button
          onClick={() => void handleTest()}
          disabled={test.isPending}
          title={member?.email ? `Gửi tới ${member.email}` : undefined}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-100 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-60 dark:bg-navy-700 dark:text-slate-200 dark:hover:bg-navy-600"
        >
          {test.isPending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Gửi thử cho tôi
        </button>
      </div>
    </div>
  );
}
