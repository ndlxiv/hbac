import { getConfigValue } from '../db/config';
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
export function resolveProvider(env: Env, providerName: string): MailProvider {
  switch (providerName) {
    case 'resend': {
      if (!env.RESEND_API_KEY || !env.MAIL_FROM) throw new Error('RESEND_API_KEY/MAIL_FROM not configured');
      return new ResendProvider(env.RESEND_API_KEY, env.MAIL_FROM);
    }
    case 'smtp':
    default:
      return new SmtpProvider(readSmtpConfig(env as unknown as Record<string, string | undefined>));
  }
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
  const providerName = await getConfigValue(env.DB, 'MAIL_PROVIDER', 'smtp');

  let provider: MailProvider;
  try {
    provider = resolveProvider(env, providerName);
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    await logEvent(env.DB, 'ERROR', 'MAIL_CONFIG', error);
    return { ok: false, provider: providerName, error, quotaExceeded: false };
  }

  try {
    await provider.send(message);
    return { ok: true, provider: provider.name };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    const quotaExceeded = isQuotaExceeded(e);
    // Quota exhaustion is logged at ERROR because it stops the whole run, not
    // just this address — an admin needs to see it.
    await logEvent(
      env.DB,
      quotaExceeded ? 'ERROR' : 'WARN',
      quotaExceeded ? 'MAIL_QUOTA_EXCEEDED' : 'MAIL_SEND_FAILED',
      `${message.to}: ${error}`,
    );
    return { ok: false, provider: provider.name, error, quotaExceeded };
  }
}

export async function clubName(env: Env): Promise<string> {
  return getConfigValue(env.DB, 'CLUB_NAME', 'HBAC');
}

export async function sendOtpEmail(env: Env, to: string, code: string): Promise<SendOutcome> {
  const club = await clubName(env);
  const { subject, html } = templates.otp(code, club);
  return sendMail(env, { to, subject, html, fromName: `${club} Finance` });
}

/**
 * Sends a batch, stopping early if a provider reports a quota limit.
 *
 * Continuing past a quota error just burns time producing failures, and the
 * remaining recipients are better served by an admin noticing and switching
 * provider than by dozens more rejected sends.
 */
export async function sendBatch(
  env: Env,
  messages: MailMessage[],
): Promise<{ sent: number; failed: number; stoppedOnQuota: boolean }> {
  let sent = 0;
  let failed = 0;

  for (const message of messages) {
    const outcome = await sendMail(env, message);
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

  return { sent, failed, stoppedOnQuota: false };
}
