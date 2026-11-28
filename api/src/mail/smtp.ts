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
    throw new Error('Port 25 is blocked on Cloudflare Workers; use 465 (implicit TLS) or 587.');
  }

  return {
    host: env.SMTP_HOST!,
    port,
    user: env.SMTP_USER!,
    pass: env.SMTP_PASS!,
    from: env.MAIL_FROM!,
  };
}

type Mailer = { send(o: Record<string, unknown>): Promise<void>; close(e?: Error): Promise<void> };

/** A dropped or timed-out connection, worth one more try on a fresh one (not a refusal by the server). */
const connectionLost = (e: unknown) => /socket|timeout|closed|shutting down|connection|reset|broken pipe/i.test(e instanceof Error ? e.message : String(e));

export class SmtpProvider implements MailProvider {
  readonly name = 'smtp';

  /**
   * One connection for every mail of a batch (Plan AD). Opening one costs a TCP
   * and TLS handshake and a login, about a second each time; a campaign round
   * used to pay that for every recipient. listmonk keeps a pool for the same reason.
   */
  private mailer: Mailer | null = null;
  private used = 0;

  constructor(private readonly config: SmtpConfig) {}

  private async connect(): Promise<Mailer> {
    const { host, port, user, pass } = this.config;
    /**
     * Imported here, not at module scope: worker-mailer pulls in
     * `cloudflare:sockets` as soon as it loads, which only exists inside the
     * Workers runtime. A top-level import made every module that merely
     * *reaches* this file — including the route registry — unloadable in a
     * plain Node test. It also means a deployment using the HTTP provider
     * never evaluates the SMTP client at all.
     */
    const { WorkerMailer } = await import('worker-mailer');
    this.used = 0;
    return (await WorkerMailer.connect({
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
    })) as unknown as Mailer;
  }

  /** Drops the connection. After any failure the next mail gets a fresh one: worker-mailer can stop reading its queue once a reset fails. */
  private async drop(): Promise<void> {
    const m = this.mailer;
    this.mailer = null;
    // A Worker instance has a cap on concurrent TCP connections, and an unclosed
    // socket holds one until the isolate is evicted.
    if (m) await m.close().catch(() => undefined);
  }

  /** One mail at a time on the one connection, even if a caller sends several at once (Plan CV). */
  private turn: Promise<unknown> = Promise.resolve();

  send(message: MailMessage): Promise<void> {
    const mine = this.turn.then(() => this.sendNow(message));
    this.turn = mine.catch(() => undefined);
    return mine;
  }

  private async sendNow(message: MailMessage): Promise<void> {
    const mail = {
      from: message.fromName ? { name: message.fromName, email: this.config.from } : this.config.from,
      to: message.to,
      subject: message.subject,
      html: message.html,
      ...(message.text ? { text: message.text } : {}),
      ...(message.replyTo ? { reply: message.replyTo } : {}),
      ...(message.headers ? { headers: message.headers } : {}),
    };
    const reused = this.mailer !== null && this.used > 0;
    try {
      this.mailer ??= await this.connect();
      await this.mailer.send(mail);
      this.used++;
    } catch (e) {
      await this.drop();
      // A server may close an idle or long-used connection: one more try on a new one.
      if (!reused || !connectionLost(e)) throw e;
      try {
        this.mailer = await this.connect();
        await this.mailer.send(mail);
        this.used++;
      } catch (again) {
        await this.drop();
        throw again;
      }
    }
  }

  async close(): Promise<void> {
    await this.drop();
  }
}
