import { readFileSync } from 'node:fs';
import { ACTIONS, LIVE_TOPICS } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { LIVE_EFFECTS, TOPIC_READERS } from '../src/live/effects';
import { pushStale, readersSql } from '../src/live/stale-push';
import type { Env } from '../src/env';
import { sqliteD1 } from './support/sqlite-d1';

/** Plan LIVE: every write says what it does to other people's open screens, and only readers are told. */

describe('the table of live effects', () => {
  const writes = Object.entries(ACTIONS).filter(([, s]) => s.method !== 'GET').map(([n]) => n);

  it('lists every write of the contract, and nothing else', () => {
    expect(Object.keys(LIVE_EFFECTS).sort()).toEqual([...writes].sort());
  });

  it('sends every write under /bills through the bill push, and nothing else there', () => {
    for (const [name, spec] of Object.entries(ACTIONS)) {
      if (spec.method === 'GET') continue;
      const effect = (LIVE_EFFECTS as Record<string, object>)[name]!;
      expect([name, 'via' in effect && (effect as { via: string }).via === 'bill']).toEqual([name, spec.path.startsWith('/bills')]);
    }
  });

  it('says why when a write tells nobody', () => {
    for (const effect of Object.values(LIVE_EFFECTS) as object[]) if ('none' in effect) expect((effect as { none: string }).none.length).toBeGreaterThan(10);
  });

  it('knows who reads every topic', () => {
    expect(Object.keys(TOPIC_READERS).sort()).toEqual([...LIVE_TOPICS].sort());
  });

  it('is pushed by the router after a write, never on a read', () => {
    const index = readFileSync(new URL('../src/index.ts', import.meta.url), 'utf8');
    expect(index).toMatch(/const effect = spec\.method !== 'GET' \? liveEffectOf\(name\) : undefined;/);
    expect(index).toMatch(/if \(effect && 'topics' in effect\) deferOn\(c, pushStale\(env, effect\.topics\)\)/);
  });
});

describe('who is told', () => {
  function setup() {
    const db = sqliteD1();
    db.raw.exec(`INSERT INTO members (id, full_name, email, active, status) VALUES
      (1, 'Gửi mail', 'a@x.vn', 1, 'active'), (2, 'Thành viên', 'b@x.vn', 1, 'active'),
      (3, 'Cựu', 'c@x.vn', 1, 'alumni'), (4, 'Bị khoá', 'd@x.vn', 0, 'active'), (5, 'Quản trị', 'e@x.vn', 1, 'active');
      INSERT INTO roles (id, name, is_system) VALUES (70, 'Mail', 0);
      INSERT INTO role_permissions (role_id, permission) VALUES (70, 'mail.campaigns');
      INSERT INTO member_roles (member_id, role_id) VALUES (1, 70), (3, 70), (4, 70), (5, (SELECT id FROM roles WHERE is_system = 1));`);
    const who = (topics: Parameters<typeof readersSql>[0]) =>
      (db.raw.prepare(readersSql(topics)).all() as Array<{ id: number }>).map((r) => r.id).sort();
    return { db, who };
  }

  it('the members list: everyone who can sign in, alumni too, never the locked', () => {
    expect(setup().who(['members'])).toEqual([1, 2, 3, 5]);
  });

  it('events and documents: current members only', () => {
    expect(setup().who(['events'])).toEqual([1, 2, 5]);
    expect(setup().who(['docs'])).toEqual([1, 2, 5]);
  });

  it('a permission topic: its current holders and the system role, not a former or locked holder', () => {
    expect(setup().who(['mail'])).toEqual([1, 5]);
    expect(setup().who(['analytics'])).toEqual([5]);
  });

  it('several topics: each person once', () => {
    expect(setup().who(['mail', 'events'])).toEqual([1, 2, 5]);
  });

  it('sends the topics alone to the club hub, and nothing when the channel is off', async () => {
    const { db } = setup();
    const sent: string[] = [];
    const hub = { fetch: async (_u: string, init: { body: string }) => void sent.push(init.body) };
    const env = { DB: db, TASK_HUB: { idFromName: () => 'club', get: () => hub } } as unknown as Env;
    await pushStale(env, ['mail']);
    expect(JSON.parse(sent[0]!)).toEqual([[1, '{"kind":"stale","topics":["mail"]}'], [5, '{"kind":"stale","topics":["mail"]}']]);
    db.raw.exec("INSERT INTO system_config (key, value) VALUES ('TASKS_LIVE_ENABLED', 'false')");
    await pushStale(env, ['mail']);
    expect(sent).toHaveLength(1);
  });
});
