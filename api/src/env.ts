export interface Env {
  DB: D1Database;
  CACHE: KVNamespace;
  ASSETS: Fetcher;
  /**
   * One Durable Object per event holding the presentation screens' WebSockets
   * (Plan T): a check-in is pushed to the projector at once. Optional so unit
   * tests and a Worker without the binding still run; the screen then falls
   * back to its keep-alive.
   */
  EVENT_LIVE?: DurableObjectNamespace;
  /** Cloudflare Email Service (Plan CV): `[[send_email]] name = "EMAIL"`; absent, an account of that kind says so. */
  EMAIL?: SendEmailBinding;

  /**
   * The task board's live channel (Plan AJ): one Durable Object for the club
   * holding every open board's WebSocket. Optional like EVENT_LIVE; without it
   * boards poll every 15 s.
   */
  TASK_HUB?: DurableObjectNamespace;

  /**
   * Work to finish after the response is sent (ctx.waitUntil), set per request
   * by the router. Absent outside a request (tests, cron): the caller awaits.
   */
  defer?: (work: Promise<unknown>) => void;

  /** Uploaded images (bucket hbac-media). Served by media-serve.ts, written by domain/media.ts. */
  MEDIA: R2Bucket;

  ENVIRONMENT: string;

  /** The site's one public address, e.g. https://hbac.io.vn. Set, other hosts redirect to it (host.ts). */
  CANONICAL_ORIGIN?: string;

  /**
   * The address search engines should index (sitemap, canonical links). Unlike
   * CANONICAL_ORIGIN it redirects nothing: other hosts keep working and are
   * sent with `noindex`. Unset (local development), the address asked is used.
   */
  PUBLIC_ORIGIN?: string;

  /**
   * Cloudflare Turnstile secret (`wrangler secret put TURNSTILE_SECRET`). Unset,
   * the bot check is off, so deploying before the widget exists locks nobody out.
   */
  TURNSTILE_SECRET?: string;

  /** Signing key for session tokens. `wrangler secret put AUTH_SECRET`. */
  AUTH_SECRET: string;

  /**
   * Encrypts secrets stored in system_config (SMTP password, Resend key), so
   * the Settings screen can manage them without putting them in the clear.
   * Separate from AUTH_SECRET on purpose: one key, one job.
   */
  CONFIG_ENCRYPTION_KEY?: string;

  /**
   * Staging only (`wrangler secret put MAIL_REDIRECT_TO --env staging`): every
   * email goes to this one address instead of its recipient. Unset on
   * production. A staging Worker without it sends nothing (mail/send.ts).
   */
  MAIL_REDIRECT_TO?: string;

  /**
   * The Google service account that reads forms' response Sheets (Plan AB):
   * its client_email and private_key, both `wrangler secret put` (see
   * docs/google-sheets.md). Unset, the Sheet features say so and stay off.
   */
  GOOGLE_SA_EMAIL?: string;
  GOOGLE_SA_KEY?: string;
  /** Local development only: a stand-in for Google's APIs (honoured when ENVIRONMENT is development). */
  GOOGLE_API_BASE?: string;
  /** Local development only (Plan DV): the one http address webhooks may be sent to, a stand-in (honoured when ENVIRONMENT is development). */
  WEBHOOK_TEST_ORIGIN?: string;
  /** Scheduled deliveries share the drain budget at the end of the tick. */
  queueWebhooksOnly?: boolean;

  // Mail. Which of these matter depends on the MAIL_PROVIDER config value.
  SMTP_HOST?: string;
  SMTP_PORT?: string;
  SMTP_USER?: string;
  SMTP_PASS?: string;
  MAIL_FROM?: string;
  RESEND_API_KEY?: string;
}

/** The send_email binding of Cloudflare Email Service (docs, 28/11/2026): one message, its id back, or a coded Error. */
export interface SendEmailBinding {
  send(message: {
    to: string | string[];
    from: string | { email: string; name: string };
    subject: string;
    html?: string;
    text?: string;
    replyTo?: string;
    headers?: Record<string, string>;
  }): Promise<{ messageId: string }>;
}
