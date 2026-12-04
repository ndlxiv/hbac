import { cut, type ChannelConfig, type Prepared, type WebhookMessage } from './types';

/** ntfy's JSON publish: accents in the title travel in the body, not in a header. A token, when the channel has one. */
export function buildNtfy(cfg: ChannelConfig, msg: WebhookMessage, work = false): Prepared {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (cfg.secret) headers.authorization = `Bearer ${cfg.secret}`;
  return {
    url: `${cfg.target.origin}/`,
    init: {
      method: 'POST',
      headers,
      body: JSON.stringify({
        topic: cfg.target.topic,
        title: cut(msg.title, 250),
        message: cut(msg.body || 'Mở trên HBAC', 1000),
        click: msg.url,
        tags: [work ? 'memo' : 'loudspeaker'],
        actions: [{ action: 'view', label: 'Mở trên HBAC', url: msg.url }],
      }),
    },
  };
}
