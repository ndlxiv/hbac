import type { WebhookProvider, WebhookTarget } from '@hbac/contract';

/** What a channel needs to send: where to, and the decrypted secret (a webhook URL, a bot token, a token, a signing key). */
export interface ChannelConfig {
  provider: WebhookProvider;
  target: WebhookTarget;
  secret: string;
}

/** One message as the adapters shape it. `url` is absolute: the page of the app the reader opens. */
export interface WebhookMessage {
  /** The outbox event key, a stable id for the receiver to deduplicate on. */
  id: string;
  kind: string;
  title: string;
  body: string;
  url: string;
  /** ISO, with the Vietnam offset */
  occurredAt: string;
  club: string;
}

/** A request an adapter built, ready for fetch. */
export interface Prepared {
  url: string;
  init: { method: 'POST'; headers: Record<string, string>; body: string };
}

/**
 * How a send ended: sent, worth trying again (`afterSeconds` when the receiver said how long), or not worth trying
 * again (`disable` when the channel itself is broken: its address was revoked, its token refused).
 */
export type SendOutcome =
  | { status: 'ok' }
  | { status: 'retry'; error: string; afterSeconds?: number; rateLimited?: boolean }
  | { status: 'dead'; error: string; disable: boolean; malformed?: boolean };

/** The part of the Worker's environment the adapters read. */
export interface WebhookEnv {
  ENVIRONMENT: string;
  WEBHOOK_TEST_ORIGIN?: string;
}

export const cut = (text: string, max: number): string => (text.length > max ? `${text.slice(0, Math.max(0, max - 1))}…` : text);
