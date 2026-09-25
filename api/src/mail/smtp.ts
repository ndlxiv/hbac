import type { MailMessage, MailProvider } from './provider';

/**
 * SMTP straight from the Worker, over `cloudflare:sockets`.
 *
 * This is the piece that makes the whole Cloudflare move worthwhile: Apps
 * Script had no raw sockets, which is why the old design needed a separate
 * Node service just to reach an SMTP server. Workers can open TCP, so that
 * service is gone.
 *
 * Two hard constraints:
 *
 *   - **Port 25 is blocked** by Cloudflare. Only 587 and 465 are reachable.
 *   - **`startTls()` is unreliable** on workerd (cloudflare/workerd#2712), so
 *     prefer **465 (implicit TLS)** over 587 (STARTTLS). Cloudflare's own
 *     endpoint, smtp.mx.cloudflare.net:465, is implicit TLS for this reason.
 */
export interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
}

/**
 * Explicit socket and response timeouts.
 *
 * ediploma-v5 sets these on JavaMail for the same reason, and on Workers it
 * matters more: a hung socket burns the invocation's CPU/wall budget and the
 * connection stays counted against the instance's concurrent-socket cap.
 */
const SOCKET_TIMEOUT_MS = 10_000;
const RESPONSE_TIMEOUT_MS = 15_000;

export function readSmtpConfig(env: Record<string, string | undefined>): SmtpConfig {
  const missing = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM'].filter((k) => !env[k]);
  if (missing.length) throw new Error(`Missing SMTP configuration: ${missing.join(', ')}`);

  const port = Number(env.SMTP_PORT);
  if (port === 25) {
    throw new Error('Port 25 is blocked on Cloudflare Workers — use 465 (implicit TLS) or 587.');
  }

  return {
    host: env.SMTP_HOST!,
    port,
    user: env.SMTP_USER!,
    pass: env.SMTP_PASS!,
    from: env.MAIL_FROM!,
  };
}

export class SmtpProvider implements MailProvider {
  readonly name = 'smtp';

  constructor(private readonly config: SmtpConfig) {}

  async send(message: MailMessage): Promise<void> {
    const { host, port, user, pass, from } = this.config;

    /**
     * Imported here, not at module scope: worker-mailer pulls in
     * `cloudflare:sockets` as soon as it loads, which only exists inside the
     * Workers runtime. A top-level import made every module that merely
     * *reaches* this file — including the route registry — unloadable in a
     * plain Node test. It also means a deployment using the HTTP provider
     * never evaluates the SMTP client at all.
     */
    const { WorkerMailer } = await import('worker-mailer');

    const mailer = await WorkerMailer.connect({
      host,
      port,
      // 465 negotiates TLS immediately. On 587 worker-mailer has to STARTTLS,
      // which is the path with the known workerd bug.
      secure: port === 465,
      startTls: port !== 465,
      credentials: { username: user, password: pass },
      authType: ['plain', 'login'],
      socketTimeoutMs: SOCKET_TIMEOUT_MS,
      responseTimeoutMs: RESPONSE_TIMEOUT_MS,
    });

    try {
      await mailer.send({
        from: message.fromName ? { name: message.fromName, email: from } : from,
        to: message.to,
        subject: message.subject,
        html: message.html,
      });
    } finally {
      // A Worker instance has a cap on concurrent TCP connections, and an
      // unclosed socket holds one until the isolate is evicted. Closing in
      // `finally` means a send failure cannot leak the connection.
      await mailer.close();
    }
  }
}
