/**
 * Mail provider strategy.
 *
 * Modelled on ediploma-v5's `SendingEmailService` + `SendingEmailCoordinator`:
 * one interface, several implementations, chosen by a configuration value
 * rather than by a compile-time import. That is what keeps the choice of email
 * vendor a configuration decision instead of an architectural one.
 */

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  /** Plain-text alternative, sent next to the HTML when given. */
  text?: string;
  fromName?: string;
  /** Where a reply goes, when it is not the sender (Plan CG 5). */
  replyTo?: string;
  /** Extra headers (a Message-ID, Plan CG 7). */
  headers?: Record<string, string>;
}

export type SendOutcome =
  | { ok: true; provider: string; account?: number }
  | { ok: false; provider: string; error: string; quotaExceeded: boolean };

export interface MailProvider {
  readonly name: string;
  send(message: MailMessage): Promise<void>;
  /** Releases what several sends shared (an SMTP connection). */
  close?(): Promise<void>;
}
