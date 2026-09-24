import nodemailer, { type Transporter } from 'nodemailer';

/**
 * A pooled SMTP transport.
 *
 * Pooled and module-scoped so a warm serverless instance reuses the connection
 * instead of paying a TLS handshake per email — a reminder run sends dozens in
 * a burst.
 */
let cached: Transporter | null = null;

export interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
}

export function readSmtpConfig(env: NodeJS.ProcessEnv = process.env): SmtpConfig {
  const missing = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS'].filter((k) => !env[k]);
  if (missing.length) throw new Error(`Missing SMTP env: ${missing.join(', ')}`);
  return {
    host: env.SMTP_HOST!,
    port: Number(env.SMTP_PORT),
    user: env.SMTP_USER!,
    pass: env.SMTP_PASS!,
  };
}

export function getTransport(cfg = readSmtpConfig()): Transporter {
  if (cached) return cached;
  cached = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    // 465 is implicit TLS; 587 starts plaintext and upgrades via STARTTLS.
    secure: cfg.port === 465,
    auth: { user: cfg.user, pass: cfg.pass },
    pool: true,
    maxConnections: 3,
    maxMessages: 50,
  });
  return cached;
}

/** Test seam — lets a test install a stub transport without touching the network. */
export function __setTransportForTest(t: Transporter | null): void {
  cached = t;
}
