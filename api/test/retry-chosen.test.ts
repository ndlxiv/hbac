import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Me } from '@hbac/contract';
import { retryCampaign } from '../src/domain/campaigns';
import type { Env } from '../src/env';

vi.mock('../src/mail/send', () => ({ mailProblem: async () => null, openMailSession: async () => { throw new Error('not in this test'); } }));

/** Plan BW: Chọn on the recipient table sends again to exactly the failed recipients named. */

interface Call { sql: string; args: unknown[] }

/** A stand-in D1: the campaign row, and what each write would change. */
function fake(campaign: { status: string; failed: number }, changes: number) {
  const calls: Call[] = [];
  const deferred: Promise<unknown>[] = [];
  const stmt = (sql: string) => {
    const s = {
      args: [] as unknown[],
      bind(...args: unknown[]) { s.args = args; return s; },
      async first() {
        return { id: 7, name: 'Đợt thử', subject: 'x', body: '', style: null, format: 'html', template_id: null, template_name: null, columns: '[]', email_column: 'Email', status: campaign.status, paused_reason: null, created_at: '2026-10-27 09:00:00', updated_at: '2026-10-27 09:00:00', created_by_name: 'An', total: 5, sent: 2, failed: campaign.failed, pending: 0, last_sent: null };
      },
      async run() { calls.push({ sql, args: s.args }); return { meta: { changes } }; },
    };
    return s;
  };
  const DB = {
    prepare: (sql: string) => stmt(sql),
    async batch(list: Array<ReturnType<typeof stmt>>) {
      list.forEach((q, i) => calls.push({ sql: (q as unknown as { sql: string }).sql ?? String(i), args: q.args }));
      return list.map((_, i) => ({ meta: { changes: i === 0 ? changes : 0 }, results: [] }));
    },
  };
  // The statements' SQL, kept for the assertions.
  const prepare = DB.prepare;
  DB.prepare = (sql: string) => Object.assign(prepare(sql), { sql });
  const env = { DB, defer: (p: Promise<unknown>) => { deferred.push(p); } } as unknown as Env;
  return { env, calls, deferred };
}

const actor = { memberId: '1', fullName: 'An' } as Me;

describe('retryCampaign with chosen recipients', () => {
  // The background round runs against the stand-in and fails quietly, as it does for real (inBackground).
  beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => {}); });

  it('puts only the chosen failed ones back, in one statement that names them', async () => {
    const { env, calls } = fake({ status: 'done', failed: 3 }, 2);
    await retryCampaign(env, actor, 7, [11, 12]);
    const update = calls.find((c) => c.sql.includes("UPDATE mail_recipients"));
    expect(update?.sql).toContain("status = 'failed' AND id IN (?,?)");
    expect(update?.sql).toContain("SET status = 'pending'");
    expect(update?.args).toEqual([7, 11, 12]);
    // The held ones are not released by naming a few people.
    expect(calls.some((c) => c.sql.includes("status = 'held'") && c.sql.includes("SET status = 'pending'"))).toBe(false);
  });

  it('keeps them held while the campaign is paused, until Gửi tiếp', async () => {
    const { env, calls } = fake({ status: 'paused', failed: 3 }, 1);
    await retryCampaign(env, actor, 7, [11]);
    expect(calls.find((c) => c.sql.includes('UPDATE mail_recipients'))?.sql).toContain("SET status = 'held'");
  });

  it('refuses nobody, too many, or something that is not an id', async () => {
    const { env } = fake({ status: 'done', failed: 3 }, 1);
    for (const bad of [[], Array.from({ length: 51 }, (_, i) => i + 1), [0], [-2], [1.5], ['x'], 'all', {}]) {
      await expect(retryCampaign(env, actor, 7, bad)).rejects.toThrow(/Chọn từ 1 đến 50/);
    }
  });

  it('says so when none of the chosen is in the failed state any more', async () => {
    const { env } = fake({ status: 'done', failed: 3 }, 0);
    await expect(retryCampaign(env, actor, 7, [11])).rejects.toThrow(/Không ai trong số đã chọn/);
  });

  it('still refuses when nobody failed, chosen or not', async () => {
    const { env } = fake({ status: 'done', failed: 0 }, 0);
    await expect(retryCampaign(env, actor, 7, [11])).rejects.toThrow(/Không có ai gửi lỗi/);
  });
});
