export interface Env {
  DB: D1Database;
  CACHE: KVNamespace;
  ASSETS: Fetcher;

  ENVIRONMENT: string;

  /** Signing key for session tokens. `wrangler secret put AUTH_SECRET`. */
  AUTH_SECRET: string;

  // Mail. Which of these matter depends on the MAIL_PROVIDER config value.
  SMTP_HOST?: string;
  SMTP_PORT?: string;
  SMTP_USER?: string;
  SMTP_PASS?: string;
  MAIL_FROM?: string;
  RESEND_API_KEY?: string;
}
