import { type ChannelConfig, type Prepared, type WebhookMessage } from './types';

const hex = (bytes: ArrayBuffer): string => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** HMAC-SHA256 of `<timestamp>.<body>` as lowercase hex: the receiver checks it and the timestamp to refuse a replay. */
export async function signGeneric(secret: string, timestamp: string, body: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(`${timestamp}.${body}`)));
}

export async function buildGeneric(cfg: ChannelConfig, msg: WebhookMessage, nowSeconds = Math.floor(Date.now() / 1000)): Promise<Prepared> {
  const body = JSON.stringify({ id: msg.id, kind: msg.kind, title: msg.title, body: msg.body, url: msg.url, occurredAt: msg.occurredAt, club: msg.club });
  const timestamp = String(nowSeconds);
  const headers: Record<string, string> = { 'content-type': 'application/json', 'x-hbac-event': msg.kind, 'x-hbac-timestamp': timestamp };
  if (cfg.secret) headers['x-hbac-signature'] = `sha256=${await signGeneric(cfg.secret, timestamp, body)}`;
  return { url: cfg.target.url ?? '', init: { method: 'POST', headers, body } };
}
