import type { LiveTopic, StaleLiveMessage } from '@hbac/contract';
import type { Env } from '../env';
import { TOPIC_READERS } from './effects';

/**
 * The SQL choosing who is told a topic moved (Plan LIVE): only those who may read it. Locked members never; alumni
 * only for what they still read (the members list). Exported for the test.
 */
export function readersSql(topics: readonly LiveTopic[]): string {
  const parts = new Set<string>();
  for (const topic of topics) {
    const who = TOPIC_READERS[topic];
    if (who === 'signin') parts.add('SELECT id FROM members WHERE active = 1');
    else if (who === 'current') parts.add("SELECT id FROM members WHERE active = 1 AND status = 'active'");
    else {
      const list = who.map((p) => `'${p}'`).join(', ');
      parts.add(`SELECT DISTINCT m.id FROM members m
        JOIN member_roles mr ON mr.member_id = m.id
        JOIN roles r ON r.id = mr.role_id
        LEFT JOIN role_permissions rp ON rp.role_id = r.id AND rp.permission IN (${list})
        WHERE m.active = 1 AND m.status = 'active' AND (r.is_system = 1 OR rp.permission IS NOT NULL)`);
    }
  }
  return [...parts].join(' UNION ');
}

/**
 * Tells the open screens of everyone who may read these topics that they moved, the person acting included (their
 * other tabs). Only the topic names travel; each screen reads again what it shows. Off with TASKS_LIVE_ENABLED =
 * 'false' (screens keep their polls). Never throws, never delays the answer.
 */
export async function pushStale(env: Env, topics: readonly LiveTopic[]): Promise<void> {
  if (!env.TASK_HUB || topics.length === 0) return;
  const work = (async () => {
    const [config, readers] = await env.DB.batch([
      env.DB.prepare("SELECT value FROM system_config WHERE key = 'TASKS_LIVE_ENABLED'"),
      env.DB.prepare(readersSql(topics)),
    ]);
    if ((config?.results[0] as { value?: string } | undefined)?.value === 'false') return;
    const msg = JSON.stringify({ kind: 'stale', topics: [...topics] } satisfies StaleLiveMessage);
    const pairs = [...new Set((readers?.results ?? []).map((r) => Number((r as { id: number }).id)))].map((id) => [id, msg]);
    if (pairs.length === 0) return;
    const hub = env.TASK_HUB!.get(env.TASK_HUB!.idFromName('club'));
    await hub.fetch('https://hub/notify', { method: 'POST', body: JSON.stringify(pairs) });
  })().catch((e) => console.warn('stale push failed:', e instanceof Error ? e.message : e));
  if (env.defer) env.defer(work);
  else await work;
}
