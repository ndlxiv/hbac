import { vnStamp, type MailTestResult, type Member } from '@hbac/contract';
import { explainMailError } from '../domain/settings';
import { getConfigValue } from '../db/config';
import { resolveMailConfig } from '../db/mail-config';
import { logEvent } from '../db/log';
import type { Env } from '../env';
import type { MailMessage, MailProvider, SendOutcome } from './provider';
import { isQuotaExceeded } from './quota';
import { ResendProvider } from './resend';
import { readSmtpConfig, SmtpProvider } from './smtp';
import { templates } from './templates';

/**
 * The single seam every outgoing email passes through.
 *
 * Plays the role SendingEmailCoordinator does in ediploma-v5: pick the
 * implementation from configuration, then delegate. Nothing else in the
 * codebase constructs a provider.
 */
function providerFor(cfg: Awaited<ReturnType<typeof resolveMailConfig>>): MailProvider {
  if (!cfg.fromAddress) throw new Error('Chưa cấu hình địa chỉ gửi (Cài đặt → Email).');

  if (cfg.provider === 'resend') {
    if (!cfg.resendApiKey) throw new Error('Chưa cấu hình Resend API key (Cài đặt → Email).');
    return new ResendProvider(cfg.resendApiKey, cfg.fromAddress);
  }

  return new SmtpProvider(
    readSmtpConfig({
      SMTP_HOST: cfg.smtpHost,
      SMTP_PORT: String(cfg.smtpPort),
      SMTP_USER: cfg.smtpUser,
      SMTP_PASS: cfg.smtpPassword,
      MAIL_FROM: cfg.fromAddress,
    }),
  );
}

/**
 * Where a message really goes. On production: its recipient, unchanged. On
 * staging every message goes to MAIL_REDIRECT_TO, the subject naming who it was
 * for; a staging Worker without that address sends nothing, so a half-configured
 * copy of the club cannot mail the whole club.
 */
export function routeMail(env: Pick<Env, 'ENVIRONMENT' | 'MAIL_REDIRECT_TO'>, message: MailMessage): MailMessage | null {
  const redirect = env.MAIL_REDIRECT_TO?.trim();
  if (redirect) return { ...message, to: redirect, subject: `[Staging → ${message.to}] ${message.subject}` };
  if (env.ENVIRONMENT === 'staging') return null;
  return message;
}

/**
 * What the local 'log' provider answers for the addresses the end-to-end tests use: `fail+…@` an
 * ordinary refusal, `quota+…@` the account's limit. Only ever asked from the development branch in
 * openMailSession, so an address written like this means nothing on staging or production.
 */
export function simulatedAnswer(to: string): SendOutcome | null {
  if (/^fail\+/i.test(to)) return { ok: false, provider: 'log', error: '550 Địa chỉ không tồn tại (giả lập)', quotaExceeded: false };
  if (/^quota\+/i.test(to)) return { ok: false, provider: 'log', error: '550 5.4.5 Daily user sending limit exceeded (giả lập)', quotaExceeded: true };
  return null;
}

/** Mails in memory before they are written down, so a run cut short loses few from the count. */
const COUNT_EVERY = 10;

/** Adds to this hour's count of mails sent (the rolling day's budget reads it). Never fails a send. */
async function countSent(env: Env, n: number): Promise<void> {
  if (n <= 0) return;
  try {
    await env.DB.prepare('INSERT INTO mail_sent_hours (hour, n) VALUES (?, ?) ON CONFLICT(hour) DO UPDATE SET n = n + excluded.n')
      .bind(`${vnStamp().slice(0, 13)}:00:00`, n).run();
  } catch (e) {
    console.warn('mail count failed:', e);
  }
}

/** Several mails over one provider: configuration read once, one SMTP connection (Plan AD). */
export interface MailSession {
  send(message: MailMessage): Promise<SendOutcome>;
  close(): Promise<void>;
}

/**
 * Opens a session for a batch. Everything a single send used to repeat per
 * mail (reading the provider and the settings, decrypting the password, the
 * TLS handshake and login) happens once. Always `close()` it.
 */
export async function openMailSession(env: Env): Promise<MailSession> {
  const providerName = await getConfigValue(env.DB, 'MAIL_PROVIDER', 'smtp');
  let ready: Promise<{ provider: MailProvider; fromName: string } | { error: string }> | null = null;
  let uncounted = 0;
  const counted = async () => {
    uncounted += 1;
    if (uncounted >= COUNT_EVERY) {
      await countSent(env, uncounted);
      uncounted = 0;
    }
  };
  const setup = () =>
    (ready ??= (async () => {
      try {
        const cfg = await resolveMailConfig(env);
        // "Tên người gửi" from Cài đặt → Email, unless the caller set one.
        return { provider: providerFor(cfg), fromName: cfg.fromName };
      } catch (e) {
        const error = e instanceof Error ? e.message : String(e);
        await logEvent(env.DB, 'ERROR', 'MAIL_CONFIG', error);
        return { error };
      }
    })());

  return {
    async send(original: MailMessage): Promise<SendOutcome> {
      // Local development only: MAIL_PROVIDER = 'log' writes the mail to the log instead of sending it, so
      // the queue and its screens can be tried without a mail account. Ignored everywhere else.
      if (env.ENVIRONMENT === 'development' && providerName === 'log') {
        const simulated = simulatedAnswer(original.to);
        if (simulated) return simulated;
        await logEvent(env.DB, 'INFO', 'MAIL_LOG', `${original.to}: ${original.subject}`);
        await counted();
        return { ok: true, provider: 'log' };
      }
      const message = routeMail(env, original);
      if (!message) {
        const error = 'Staging chưa đặt MAIL_REDIRECT_TO: không gửi mail.';
        await logEvent(env.DB, 'WARN', 'MAIL_BLOCKED', `${original.to}: ${original.subject}`);
        return { ok: false, provider: providerName, error, quotaExceeded: false };
      }
      const s = await setup();
      if ('error' in s) return { ok: false, provider: providerName, error: s.error, quotaExceeded: false };
      try {
        await s.provider.send({ ...message, fromName: message.fromName ?? s.fromName });
        await counted();
        return { ok: true, provider: s.provider.name };
      } catch (e) {
        const error = e instanceof Error ? e.message : String(e);
        const quotaExceeded = isQuotaExceeded(e);
        // Quota exhaustion is logged at ERROR because it stops the whole run, not
        // just this address — an admin needs to see it.
        await logEvent(
          env.DB,
          quotaExceeded ? 'ERROR' : 'WARN',
          quotaExceeded ? 'MAIL_QUOTA_EXCEEDED' : 'MAIL_SEND_FAILED',
          `${original.to}: ${error}`,
        );
        return { ok: false, provider: s.provider.name, error, quotaExceeded };
      }
    },
    async close() {
      await countSent(env, uncounted);
      uncounted = 0;
      if (!ready) return;
      const s = await ready;
      if ('provider' in s) await s.provider.close?.().catch(() => undefined);
    },
  };
}

/**
 * Sends one message.
 *
 * Returns an outcome instead of throwing, because every caller is looping over
 * members: one bad address must not abort the notifications still owed to the
 * rest. The old code logged INFO "processed" whether or not sends had failed,
 * which is the behaviour this return value exists to replace.
 */
export async function sendMail(env: Env, message: MailMessage): Promise<SendOutcome> {
  const session = await openMailSession(env);
  try {
    return await session.send(message);
  } finally {
    await session.close();
  }
}

/** Null when email can be sent, else why not (shown to the admin as is). */
export async function mailProblem(env: Env): Promise<string | null> {
  // Local development with MAIL_PROVIDER = 'log' sends nothing, so nothing is missing.
  if (env.ENVIRONMENT === 'development' && (await getConfigValue(env.DB, 'MAIL_PROVIDER', 'smtp')) === 'log') return null;
  try {
    providerFor(await resolveMailConfig(env));
    return null;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return msg.startsWith('Missing SMTP configuration') ? 'Chưa cấu hình đủ email gửi đi (Cài đặt → Email).' : msg;
  }
}

/** Who mail comes from, as a reader sees it, for the screens; '' when no account is set. */
export async function mailSender(env: Env): Promise<string> {
  try {
    const cfg = await resolveMailConfig(env);
    if (!cfg.fromAddress) return '';
    return cfg.fromName ? `${cfg.fromName} <${cfg.fromAddress}>` : cfg.fromAddress;
  } catch {
    return '';
  }
}

export async function clubName(env: Env): Promise<string> {
  return getConfigValue(env.DB, 'CLUB_NAME', 'HBAC');
}

export async function sendOtpEmail(env: Env, to: string, code: string): Promise<SendOutcome> {
  const club = await clubName(env);
  const { subject, html } = templates.otp(code, club);
  return sendMail(env, { to, subject, html });
}

/**
 * Sends a batch, stopping early if a provider reports a quota limit.
 *
 * Continuing past a quota error just burns time producing failures, and the
 * remaining recipients are better served by an admin noticing and switching
 * provider than by dozens more rejected sends.
 */
/**
 * Welcome emails for a gen change: one batch, no OTP (see templates.invite),
 * so nothing in it expires before the newcomer opens it.
 */
export async function sendInviteEmails(
  env: Env,
  people: Array<{ fullName: string; email: string }>,
  genName: string,
): Promise<{ sent: number; failed: number }> {
  if (people.length === 0) return { sent: 0, failed: 0 };
  const [club, appUrl] = await Promise.all([clubName(env), getConfigValue(env.DB, 'PUBLIC_APP_URL', '')]);
  const r = await sendBatch(
    env,
    people.map((p) => {
      const { subject, html } = templates.invite({ ...p, genName, appUrl }, club);
      return { to: p.email, subject, html };
    }),
  );
  return { sent: r.sent, failed: people.length - r.sent };
}

export async function sendBatch(
  env: Env,
  messages: MailMessage[],
): Promise<{ sent: number; failed: number; stoppedOnQuota: boolean }> {
  let sent = 0;
  let failed = 0;
  // One connection for the whole batch (Plan AD).
  const session = await openMailSession(env);
  try {
    for (const message of messages) {
      const outcome = await session.send(message);
      if (outcome.ok) {
        sent += 1;
        continue;
      }
      failed += 1;
      if (!outcome.ok && outcome.quotaExceeded) {
        await logEvent(env.DB, 'ERROR', 'MAIL_BATCH_STOPPED', `sent=${sent} failed=${failed} remaining=${messages.length - sent - failed}`);
        return { sent, failed, stoppedOnQuota: true };
      }
    }
  } finally {
    await session.close();
  }

  return { sent, failed, stoppedOnQuota: false };
}

/**
 * Sends a real email to the admin who asked for it, and reports what happened.
 *
 * The point is the failure path: before this, a misconfigured mailer only
 * showed up as a WARN buried in the log after somebody noticed a reminder had
 * not arrived. Here the provider's own error text comes straight back to the
 * screen.
 */
export async function sendTestEmail(env: Env, admin: Member): Promise<MailTestResult> {
  const club = await clubName(env);

  if (!admin.email) {
    return { ok: false, provider: '-', to: '', error: 'Tài khoản của bạn chưa có email.' };
  }

  const cfg = await resolveMailConfig(env);
  const when = new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

  const outcome = await sendMail(env, {
    to: admin.email,
    subject: `[${club}] Email kiểm tra cấu hình`,
    fromName: cfg.fromName,
    html: `
<div style="font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;max-width:560px;margin:0 auto;color:#333;line-height:1.6;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
  <div style="background-color:#0ea5e9;padding:20px;text-align:center;">
    <h2 style="color:white;margin:0;font-size:20px;">KIỂM TRA CẤU HÌNH EMAIL</h2>
  </div>
  <div style="padding:28px;">
    <p>Cấu hình email hoạt động bình thường.</p>
    <table style="width:100%;border-collapse:collapse;margin-top:12px;font-size:14px;">
      <tr><td style="padding:6px 0;color:#64748b;">Kênh gửi</td><td style="padding:6px 0;text-align:right;font-weight:600;">${cfg.provider}</td></tr>
      <tr><td style="padding:6px 0;color:#64748b;">Địa chỉ gửi</td><td style="padding:6px 0;text-align:right;font-weight:600;">${cfg.fromAddress}</td></tr>
      <tr><td style="padding:6px 0;color:#64748b;">Thời điểm</td><td style="padding:6px 0;text-align:right;">${when}</td></tr>
    </table>
  </div>
</div>`.trim(),
  });

  await logEvent(
    env.DB,
    outcome.ok ? 'INFO' : 'ERROR',
    'MAIL_TEST',
    outcome.ok ? `Đã gửi qua ${outcome.provider} tới ${admin.email}` : `Không gửi được mail thử: ${outcome.error}`,
    admin.fullName,
  );

  return outcome.ok
    ? { ok: true, provider: outcome.provider, to: admin.email }
    : {
        ok: false,
        provider: outcome.provider,
        to: admin.email,
        error: explainMailError(outcome.error ?? '', cfg.provider === 'smtp' ? cfg.smtpHost : ''),
        quotaExceeded: outcome.quotaExceeded,
      };
}
