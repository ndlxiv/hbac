export interface Env {
  DB: D1Database;
  CACHE: KVNamespace;
  ASSETS: Fetcher;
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

  // Mail. Which of these matter depends on the MAIL_PROVIDER config value.
  SMTP_HOST?: string;
  SMTP_PORT?: string;
  SMTP_USER?: string;
  SMTP_PASS?: string;
  MAIL_FROM?: string;
  RESEND_API_KEY?: string;
}
