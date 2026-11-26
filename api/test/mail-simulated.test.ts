import { describe, expect, it } from 'vitest';
import { openMailSession, simulatedAnswer } from '../src/mail/send';
import type { Env } from '../src/env';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';

/** Plan CA: the addresses that make the local provider fail, for the end-to-end tests. They must mean nothing anywhere else. */

function envAs(ENVIRONMENT: string): Env {
  const db = sqliteD1();
  db.raw.exec("INSERT INTO system_config (key, value) VALUES ('MAIL_PROVIDER', 'log') ON CONFLICT(key) DO UPDATE SET value = 'log'");
  return { DB: db, CACHE: memoryKv(), ENVIRONMENT } as unknown as Env;
}
const message = (to: string) => ({ to, subject: 's', html: '<p>h</p>', text: 'h' });

describe('simulated answers', () => {
  it('fail on fail+ and stop the queue on quota+, locally', async () => {
    const session = await openMailSession(envAs('development'));
    expect(await session.send(message('fail+a@x.vn'))).toMatchObject({ ok: false, quotaExceeded: false });
    expect(await session.send(message('quota+a@x.vn'))).toMatchObject({ ok: false, quotaExceeded: true });
    expect(await session.send(message('a@x.vn'))).toMatchObject({ ok: true, provider: 'log' });
  });

  it('leave an ordinary address alone', () => {
    expect(simulatedAnswer('an@x.vn')).toBeNull();
    expect(simulatedAnswer('an+fail@x.vn')).toBeNull();
  });

  it.each(['production', 'staging'])('never answer on %s, whatever the provider says', async (where) => {
    const session = await openMailSession(envAs(where));
    for (const to of ['fail+a@x.vn', 'quota+a@x.vn']) {
      const out = await session.send(message(to));
      // No account in this test, so it fails for that reason: never with the simulated answer.
      expect(out.ok).toBe(false);
      expect(out.ok ? '' : out.error).not.toContain('giả lập');
      expect(out.ok ? false : out.quotaExceeded).toBe(false);
    }
  });
});

describe('every mail is counted at the door (Plan CA)', () => {
  const total = async (env: Env) => (await env.DB.prepare('SELECT COALESCE(SUM(n), 0) AS n FROM mail_account_hours').first<{ n: number }>())!.n;

  it('counts what went, not what failed, whatever is sending it', async () => {
    const env = envAs('development');
    const session = await openMailSession(env);
    await session.send(message('a@x.vn'));
    await session.send(message('fail+a@x.vn'));
    await session.send(message('b@x.vn'));
    await session.close();
    expect(await total(env)).toBe(2);
  });

  it('writes down as it goes, so a run cut short loses little', async () => {
    const env = envAs('development');
    const session = await openMailSession(env);
    for (let i = 0; i < 12; i++) await session.send(message(`u${i}@x.vn`));
    expect(await total(env)).toBe(10);
    await session.close();
    expect(await total(env)).toBe(12);
  });
});
