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
  fromName?: string;
}

export type SendOutcome =
  | { ok: true; provider: string }
  | { ok: false; provider: string; error: string; quotaExceeded: boolean };

export interface MailProvider {
  readonly name: string;
  send(message: MailMessage): Promise<void>;
}
