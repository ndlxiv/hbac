import type { MailMessage, MailProvider } from './provider';

/**
 * HTTP fallback provider.
 *
 * Exists because SMTP-over-TCP from Workers is the newer, less-proven path:
 * port restrictions and the STARTTLS bug are real. Switching to this is a
 * change to the MAIL_PROVIDER config value, with no redeploy.
 */
export class ResendProvider implements MailProvider {
  readonly name = 'resend';

  constructor(
    private readonly apiKey: string,
    private readonly from: string,
  ) {}

  async send(message: MailMessage): Promise<void> {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: message.fromName ? `${message.fromName} <${this.from}>` : this.from,
        to: [message.to],
        subject: message.subject,
        html: message.html,
        ...(message.text ? { text: message.text } : {}),
        ...(message.replyTo ? { reply_to: message.replyTo } : {}),
        ...(message.headers ? { headers: message.headers } : {}),
      }),
    });

    if (!res.ok) {
      // Carry the body through: quota detection reads the provider's wording.
      throw new Error(`resend HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    }
  }
}
