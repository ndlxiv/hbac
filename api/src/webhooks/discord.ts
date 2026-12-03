import { discordWebhook } from './safety';
import { cut, type ChannelConfig, type Prepared, type WebhookEnv, type WebhookMessage } from './types';

/**
 * One embed whose title links to the page. `allowed_mentions: { parse: [] }` makes @everyone, @here and any role or
 * user mention in a khoản's or an announcement's text plain words: the message can ping nobody.
 */
export function buildDiscord(env: WebhookEnv, cfg: ChannelConfig, msg: WebhookMessage): Prepared | null {
  const hook = discordWebhook(env, cfg.secret);
  if (!hook) return null;
  const url = new URL(hook.toString());
  url.searchParams.set('wait', 'true');
  if (cfg.target.threadId) url.searchParams.set('thread_id', cfg.target.threadId);
  return {
    url: url.toString(),
    init: {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        allowed_mentions: { parse: [] },
        embeds: [
          {
            title: cut(msg.title, 256),
            url: msg.url,
            ...(msg.body ? { description: cut(msg.body, 4000) } : {}),
            footer: { text: cut(msg.club, 100) },
            timestamp: new Date(msg.occurredAt).toISOString(),
          },
        ],
      }),
    },
  };
}
