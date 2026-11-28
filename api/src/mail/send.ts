import { vnStamp, type MailAccountNo, type MailTestResult, type Member } from '@hbac/contract';
import { explainMailError } from '../domain/settings';
import { getConfigValue } from '../db/config';
import { accountNo, accountPauseKey, dayStart, resolveMailConfig, sendingAccounts, type ResolvedMailConfig } from '../db/mail-config';
import { logEvent } from '../db/log';
import type { Env } from '../env';
import type { MailMessage, MailProvider, SendOutcome } from './provider';
import { isQuotaExceeded } from './quota';
import { CloudflareEmailProvider } from './cloudflare';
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
function providerFor(cfg: Awaited<ReturnType<typeof resolveMailConfig>>, env: Env): MailProvider {
  if (!cfg.fromAddress) throw new Error('Chưa cấu hình địa chỉ gửi (Cài đặt → Email).');

  // Plan CV: the Worker's own binding, no secret to keep.
  if (cfg.provider === 'cloudflare') {
    // Said before anything is sent (mailProblem asks this too): an account of this kind on a Worker without the binding.
    if (!env.EMAIL) throw new Error('Cloudflare Email Service chưa sẵn sàng: Worker chưa có binding EMAIL.');
    return new CloudflareEmailProvider(env.EMAIL, cfg.fromAddress);
  }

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


/** Adds to this hour's count for an account (its rolling day's budget reads it). Never fails a send. */
async function countSent(env: Env, account: MailAccountNo, n: number): Promise<void> {
  if (n <= 0) return;
  try {
    await env.DB.prepare('INSERT INTO mail_account_hours (hour, account, n) VALUES (?, ?, ?) ON CONFLICT(hour, account) DO UPDATE SET n = n + excluded.n')
      .bind(`${vnStamp().slice(0, 13)}:00:00`, account, n).run();
  } catch (e) {
    console.warn('mail count failed:', e);
  }
}


/** Each account's mails in the last 24 hours. */
export async function sentPerAccount(env: Env): Promise<Record<MailAccountNo, number>> {
  const { results } = await env.DB.prepare('SELECT account, SUM(n) AS n FROM mail_account_hours WHERE hour >= ? GROUP BY account')
    .bind(dayStart()).all<{ account: number; n: number }>();
  const out: Record<MailAccountNo, number> = {};
  for (const r of results) out[accountNo(r.account)] = (out[accountNo(r.account)] ?? 0) + Number(r.n ?? 0);
  return out;
}

/** How a message is to go: from one account, or (null) the first with room. */
export interface SendChoice {
  account?: MailAccountNo | null;
  /**
   * The system's own mail (notifications, a khoản's mail, codes; Plan CL 2): it goes first from the account chosen for
   * it (MAIL_SYSTEM_ACCOUNT) with its name (MAIL_SYSTEM_FROM_NAME), and on from the others if that one is out, so it is
   * never stopped by one account's limit.
   */
  system?: boolean;
}

/** The keys of the system's own sender (Plan CL 2), set in Cài đặt → Email. */
export const SYSTEM_ACCOUNT_KEY = 'MAIL_SYSTEM_ACCOUNT';
export const SYSTEM_NAME_KEY = 'MAIL_SYSTEM_FROM_NAME';

/** Several mails over the accounts: configuration read once, one SMTP connection per account used (Plan AD). */
export interface MailSession {
  send(message: MailMessage, choice?: SendChoice): Promise<SendOutcome>;
  /**
   * How many sends may run at once for this choice (Plan CV): 5 when the account it would go from first is Cloudflare
   * Email Service (each send its own call), 1 otherwise (an SMTP account shares one connection).
   */
  parallel(choice?: SendChoice): Promise<number>;
  close(): Promise<void>;
}

/** Sends at once from a Cloudflare account (Plan CV): enough to stop waiting on each, few enough to keep its rate. */
export const CLOUDFLARE_PARALLEL = 5;

/**
 * Opens a session for a batch. Everything a single send used to repeat per mail (reading the settings,
 * decrypting the password, the TLS handshake and login) happens once per account. Always `close()` it.
 *
 * Two accounts (Plan CG 3): a message names one, or goes from the first with room in its own rolling 24
 * hours. An account whose provider answers with a limit is held an hour and the same message goes from the
 * next, so nobody is mailed twice and the queue stops only when every account is out. `queue: true` (the mail
 * queue) never sends past an account's budget; codes, a khoản's mail and invites are never stopped by a budget
 * and go from any account not held, the main one at the last.
 */
export async function openMailSession(env: Env, opts: { queue?: boolean } = {}): Promise<MailSession> {
  const providerName = await getConfigValue(env.DB, 'MAIL_PROVIDER', 'smtp');
  type Ready = { accounts: ResolvedMailConfig[]; sent: Record<MailAccountNo, number>; held: Set<MailAccountNo>; systemAccount: MailAccountNo | null; systemName: string } | { error: string };
  let ready: Promise<Ready> | null = null;
  const providers = new Map<MailAccountNo, MailProvider>();
  const uncounted = new Map<MailAccountNo, number>();
  const counted = async (account: MailAccountNo) => {
    const n = (uncounted.get(account) ?? 0) + 1;
    uncounted.set(account, n);
    if (n >= COUNT_EVERY) {
      await countSent(env, account, n);
      uncounted.set(account, 0);
    }
  };
  const setup = () =>
    (ready ??= (async (): Promise<Ready> => {
      try {
        const [accounts, sent, systemRaw, systemName] = await Promise.all([
          sendingAccounts(env, true),
          sentPerAccount(env),
          getConfigValue(env.DB, SYSTEM_ACCOUNT_KEY, ''),
          getConfigValue(env.DB, SYSTEM_NAME_KEY, ''),
        ]);
        const systemAccount = accounts.some((a) => a.account === Number(systemRaw)) ? Number(systemRaw) : null;
        // Each account set up may be resting an hour after its provider answered with a limit.
        const pauses = await Promise.all(accounts.map((a) => env.CACHE.get(accountPauseKey(a.account))));
        const held = new Set<MailAccountNo>(accounts.filter((_, i) => Number(pauses[i] ?? 0) > Date.now()).map((a) => a.account));
        return { accounts, sent, held, systemAccount, systemName: systemName.trim() };
      } catch (e) {
        const error = e instanceof Error ? e.message : String(e);
        await logEvent(env.DB, 'ERROR', 'MAIL_CONFIG', error);
        return { error };
      }
    })());
  const providerOf = (cfg: ResolvedMailConfig): MailProvider => {
    let p = providers.get(cfg.account);
    if (!p) {
      p = providerFor(cfg, env);
      providers.set(cfg.account, p);
    }
    return p;
  };
  const room = (r: Exclude<Ready, { error: string }>, cfg: ResolvedMailConfig) => (r.sent[cfg.account] ?? 0) + (uncounted.get(cfg.account) ?? 0) < cfg.dailyBudget;

  /** The accounts to try, in order: the one named, or those with room, then (outside the queue) any not held, then the main one. */
  const order = (r: Exclude<Ready, { error: string }>, choice?: SendChoice): ResolvedMailConfig[] => {
    const named = choice?.account ? r.accounts.find((a) => a.account === choice.account) : undefined;
    if (choice?.account) return named && named.enabled && !r.held.has(named.account) && (!opts.queue || room(r, named)) ? [named] : [];
    // The system's own mail tries its chosen account first, then the club's order.
    const ordered = choice?.system && r.systemAccount ? [...r.accounts.filter((a) => a.account === r.systemAccount), ...r.accounts.filter((a) => a.account !== r.systemAccount)] : r.accounts;
    const enabled = ordered.filter((a) => a.enabled);
    const free = enabled.filter((a) => !r.held.has(a.account) && room(r, a));
    if (opts.queue) return free;
    const rest = enabled.filter((a) => !r.held.has(a.account) && !free.includes(a));
    const out = [...free, ...rest];
    return out.length ? out : enabled.slice(0, 1);
  };

  return {
    async parallel(choice?: SendChoice): Promise<number> {
      const r = await setup();
      if ('error' in r) return 1;
      return order(r, choice)[0]?.provider === 'cloudflare' ? CLOUDFLARE_PARALLEL : 1;
    },
    async send(original: MailMessage, choice?: SendChoice): Promise<SendOutcome> {
      // The development transport logs instead of delivering, after the same account selection.
      const simulation = env.ENVIRONMENT === 'development' && providerName === 'log';
      const message = simulation ? original : routeMail(env, original);
      if (!message) {
        const error = 'Staging chưa đặt MAIL_REDIRECT_TO: không gửi mail.';
        await logEvent(env.DB, 'WARN', 'MAIL_BLOCKED', `${original.to}: ${original.subject}`);
        return { ok: false, provider: providerName, error, quotaExceeded: false };
      }
      const r = await setup();
      if ('error' in r) return { ok: false, provider: providerName, error: r.error, quotaExceeded: false };
      const tries = order(r, choice);
      if (tries.length === 0) {
        const named = choice?.account ?? null;
        // A named account that is not set up is no limit (Plan CN 7): said as such, and it holds no queue.
        if (named && !r.accounts.some((a) => a.account === named)) {
          return { ok: false, provider: providerName, error: `${accountName(named)} chưa được cài (Cài đặt → Email). Chọn Tự động hoặc tài khoản khác ở mục "Gửi từ".`, quotaExceeded: false };
        }
        if (named && r.accounts.some((a) => a.account === named && !a.enabled)) {
          return { ok: false, provider: providerName, error: `${accountName(named)} đang tắt. Bật lại ở Cài đặt → Email hoặc chọn tài khoản khác.`, quotaExceeded: false };
        }
        if (!named && !r.accounts.some((a) => a.enabled)) {
          return { ok: false, provider: providerName, error: 'Mọi tài khoản gửi đang tắt. Bật một tài khoản ở Cài đặt → Email.', quotaExceeded: false };
        }
        if (named && r.held.has(named)) {
          return { ok: false, provider: providerName, error: `${accountName(named)} đang tạm nghỉ một giờ vì Gmail báo chạm hạn mức. Chọn Tự động để gửi từ tài khoản kia.`, quotaExceeded: true };
        }
        // Every account (or the one named) has used its day.
        return { ok: false, provider: providerName, error: named ? `${accountName(named)} đã dùng hết lượt gửi trong 24 giờ.` : 'Tài khoản gửi đã hết hạn mức hôm nay.', quotaExceeded: true };
      }
      if (simulation) {
        const simulated = simulatedAnswer(original.to);
        if (simulated) return simulated;
        const account = tries[0]!.account;
        await logEvent(env.DB, 'INFO', 'MAIL_LOG', `${original.to}: ${original.subject}`);
        await counted(account);
        return { ok: true, provider: 'log', account };
      }
      let last: SendOutcome = { ok: false, provider: providerName, error: '', quotaExceeded: true };
      for (const cfg of tries) {
        let provider: MailProvider;
        try {
          provider = providerOf(cfg);
        } catch (e) {
          const error = e instanceof Error ? e.message : String(e);
          await logEvent(env.DB, 'ERROR', 'MAIL_CONFIG', `Tài khoản ${cfg.account}: ${error}`);
          last = { ok: false, provider: providerName, error, quotaExceeded: false };
          continue;
        }
        try {
          await provider.send({ ...message, fromName: message.fromName || (choice?.system && r.systemName) || cfg.fromName });
          await counted(cfg.account);
          return { ok: true, provider: provider.name, account: cfg.account };
        } catch (e) {
          const error = e instanceof Error ? e.message : String(e);
          const quotaExceeded = isQuotaExceeded(e);
          // Quota exhaustion is logged at ERROR: it stops this account, and the run once every account is out.
          await logEvent(
            env.DB,
            quotaExceeded ? 'ERROR' : 'WARN',
            quotaExceeded ? 'MAIL_QUOTA_EXCEEDED' : 'MAIL_SEND_FAILED',
            `${original.to} (tài khoản ${cfg.account}): ${error}`,
          );
          last = { ok: false, provider: provider.name, error, quotaExceeded };
          if (!quotaExceeded) return last;
          // Held an hour; the same message goes from the next account, if any.
          r.held.add(cfg.account);
          await env.CACHE.put(accountPauseKey(cfg.account), String(Date.now() + 3600_000), { expirationTtl: 7200 });
        }
      }
      return last;
    },
    async close() {
      for (const [a, n] of uncounted) await countSent(env, a, n);
      uncounted.clear();
      for (const p of providers.values()) await p.close?.().catch(() => undefined);
      providers.clear();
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
    // One mail at a time is the system's own (a code, an invite, a reset link): its sender and name.
    return await session.send(message, { system: true });
  } finally {
    await session.close();
  }
}

/** How an account is named to a person: the main one, the backup. */
export const accountName = (account: MailAccountNo): string =>
  account === 1 ? 'Tài khoản gửi chính' : account === 2 ? 'Tài khoản gửi dự phòng' : `Tài khoản gửi dự phòng số ${account}`;

/**
 * Null when email can be sent, else why not, said so a person knows what to do (shown as is).
 * `chosen`: the account a campaign or a template names (null: either, as the main one must be set). A named account
 * that is not set up is told apart (Plan CN 7): it used to be answered as "hết hạn mức", which it is not.
 */
export async function mailProblem(env: Env, chosen: MailAccountNo | null = null): Promise<string | null> {
  const simulation = env.ENVIRONMENT === 'development' && (await getConfigValue(env.DB, 'MAIL_PROVIDER', 'smtp')) === 'log';
  const candidates = chosen === null ? await sendingAccounts(env) : [await resolveMailConfig(env, chosen)];
  if (candidates.length === 0) return 'Mọi tài khoản gửi đang tắt. Bật một tài khoản ở Cài đặt → Email.';
  if (chosen !== null && !candidates[0]?.enabled) return `${accountName(chosen)} đang tắt. Bật lại ở Cài đặt → Email hoặc chọn tài khoản khác.`;
  if (simulation) return null;
  let message = 'Chưa cấu hình đủ email gửi đi (Cài đặt → Email).';
  for (const account of candidates) {
    try {
      providerFor(account, env);
      return null;
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      if (!reason.startsWith('Missing SMTP configuration')) message = reason;
    }
  }
  if (chosen !== null && chosen !== 1) return `${accountName(chosen)} chưa được cài. Cài ở Cài đặt → Email, hoặc ở mục "Gửi từ" chọn Tự động hay tài khoản chính.`;
  return message;
}

/** Who mail comes from, as a reader sees it, for the screens; '' when no account is set. A name given replaces the account's. */
export async function mailSender(env: Env, account: MailAccountNo = 1, name = ''): Promise<string> {
  try {
    const cfg = await resolveMailConfig(env, account);
    if (!cfg.fromAddress) return '';
    const shown = name || cfg.fromName;
    return shown ? `${shown} <${cfg.fromAddress}>` : cfg.fromAddress;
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
export async function sendTestEmail(env: Env, admin: Member, accountArg: unknown = 1): Promise<MailTestResult> {
  const account = accountNo(accountArg);
  const club = await clubName(env);

  if (!admin.email) {
    return { ok: false, provider: '-', to: '', error: 'Tài khoản của bạn chưa có email.' };
  }

  const cfg = await resolveMailConfig(env, account);
  const when = new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

  const session = await openMailSession(env);
  const outcome = await session.send({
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
  }, { account }).finally(() => session.close());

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
