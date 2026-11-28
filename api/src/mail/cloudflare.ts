import type { SendEmailBinding } from '../env';
import type { MailMessage, MailProvider } from './provider';

/**
 * Cloudflare Email Service (Plan CV, 28/11/2026): the Worker sends through its own `send_email` binding, with no key
 * or password. Each send is one HTTP-like call, so several may run at once (the session says how many). An error
 * carries the service's code in its message (E_DAILY_LIMIT_EXCEEDED, E_RATE_LIMIT_EXCEEDED, E_RECIPIENT_SUPPRESSED…),
 * which is what quota detection reads.
 */
export class CloudflareEmailProvider implements MailProvider {
  readonly name = 'cloudflare';

  constructor(
    private readonly binding: SendEmailBinding | undefined,
    private readonly from: string,
  ) {}

  async send(message: MailMessage): Promise<void> {
    if (!this.binding) throw new Error('Cloudflare Email Service chưa sẵn sàng: Worker chưa có binding EMAIL (wrangler.toml).');
    try {
      await this.binding.send({
        to: message.to,
        from: message.fromName ? { email: this.from, name: message.fromName } : this.from,
        subject: message.subject,
        html: message.html,
        ...(message.text ? { text: message.text } : {}),
        ...(message.replyTo ? { replyTo: message.replyTo } : {}),
        ...(message.headers ? { headers: message.headers } : {}),
      });
    } catch (e) {
      const code = (e as { code?: unknown } | null)?.code;
      const text = e instanceof Error ? e.message : String(e);
      throw new Error(`cloudflare ${typeof code === 'string' ? code : 'error'}: ${text}`.slice(0, 300), { cause: e });
    }
  }
}
