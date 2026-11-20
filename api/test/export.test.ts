import { readFileSync } from 'node:fs';
import type { Me } from '@hbac/contract';
import { AVATAR_KEY_PATTERN, EXPORT_TABLES, MEDIA_KEY_PATTERN } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import {
  buildExportNow, createExportKey, createPeriod, deletePeriod, listPeriods, revokeExportKey, serveExport, updatePeriod,
} from '../src/domain/analytics';
import { createEvent, deleteEvent, setAttendance } from '../src/domain/club-events';
import { COLUMNS, EXPORT_PREFIX, exportObjectKey } from '../src/domain/export';
import type { Env } from '../src/env';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';

/** Plan U, parts 2 and 3: periods, export keys and the CSV tables, on a real SQLite and a stand-in R2. */

function memoryR2() {
  const store = new Map<string, Uint8Array>();
  return {
    store,
    async put(key: string, value: Uint8Array) { store.set(key, value); },
    async get(key: string) {
      const v = store.get(key);
      return v ? { body: new Blob([v]).stream(), text: async () => new TextDecoder().decode(v) } : null;
    },
  };
}

function setup() {
  const db = sqliteD1();
  const r2 = memoryR2();
  const env = { DB: db, CACHE: memoryKv(), MEDIA: r2 } as unknown as Env;
  const sql = (q: string) => db.raw.exec(q);
  const rows = <T>(q: string) => db.raw.prepare(q).all() as T[];
  sql(`INSERT INTO members (id, full_name, email, active, status, bank_code, bank_number, bank_owner, password_hash) VALUES
    (1, 'Phân tích', 'pt@x.vn', 1, 'active', 'VCB', '99887766', 'PHAN TICH', 'hash-secret'),
    (2, 'An', 'an@x.vn', 1, 'active', '', '', '', NULL)`);
  sql(`INSERT INTO roles (id, name, is_system) VALUES (60, 'Dữ liệu', 0); INSERT INTO role_permissions (role_id, permission) VALUES (60, 'analytics.manage');
    INSERT INTO member_roles (member_id, role_id) VALUES (1, 60)`);
  return { env, sql, rows, r2 };
}
const me = { memberId: '1', fullName: 'Phân tích', status: 'active', active: true, permissions: ['analytics.manage'], roles: [], teamId: null } as unknown as Me;
const read = (env: Env, table: string, key: string | null, header = false) =>
  serveExport(env, new Request(`https://hbac.io.vn/api/export/${table}.csv${key && !header ? `?key=${key}` : ''}`, header && key ? { headers: { Authorization: `Bearer ${key}` } } : {}), `${table}.csv`);

describe('periods (part 2)', () => {
  it('are kept, changed and removed; a bad one is refused with the reason', async () => {
    const { env } = setup();
    const p = await createPeriod(env, me, { name: ' Học kỳ 1 ', kind: 'term', startsOn: '2026-09-01', endsOn: '2027-01-15' });
    expect(p).toMatchObject({ name: 'Học kỳ 1', kind: 'term' });
    await expect(createPeriod(env, me, { name: 'Sai', kind: 'term', startsOn: '2026-09-10', endsOn: '2026-09-01' })).rejects.toThrow('từ ngày bắt đầu');
    await expect(createPeriod(env, me, { name: 'Sai', kind: 'party', startsOn: '2026-09-10', endsOn: '2026-09-11' })).rejects.toThrow('loại kỳ');
    const q = await updatePeriod(env, me, p.id, { name: 'Học kỳ I', kind: 'term', startsOn: '2026-09-01', endsOn: '2027-01-10' });
    expect(q.endsOn).toBe('2027-01-10');
    await deletePeriod(env, me, p.id);
    expect(await listPeriods(env)).toEqual([]);
  });
});

describe('the exported tables (part 3)', () => {
  it('never carry an email, a phone, a bank detail, a password or a token', () => {
    const src = readFileSync(new URL('../src/db/export.ts', import.meta.url), 'utf8').replace(/\/\*\*[\s\S]*?\*\//g, '');
    expect(src).not.toMatch(/email|phone|bank_|password|token|SELECT \*|m\.\*/i);
    for (const cols of Object.values(COLUMNS)) for (const c of cols) expect(c).not.toMatch(/email|phone|bank|password|token|audience/i);
    expect(Object.keys(COLUMNS).sort()).toEqual([...EXPORT_TABLES].sort());
  });

  it('live in R2 where neither public route serves', () => {
    for (const t of EXPORT_TABLES) {
      expect(exportObjectKey(t).startsWith(EXPORT_PREFIX)).toBe(true);
      expect(MEDIA_KEY_PATTERN.test(exportObjectKey(t))).toBe(false);
      expect(AVATAR_KEY_PATTERN.test(exportObjectKey(t))).toBe(false);
    }
  });

  it('are built with a header each, and a deleted event stays with its attendance', async () => {
    const { env, r2 } = setup();
    // Started an hour ago: a check-in now is late.
    const startsAt = new Date(Date.now() + 7 * 3_600_000 - 3_600_000).toISOString().slice(0, 16);
    const e = await createEvent(env, me, { title: 'Họp', kind: 'meeting', location: '', startsAt, lateMinutes: 15, audience: { kind: 'all' } });
    await setAttendance(env, me, e.id, 2, true);
    await deleteEvent(env, me, e.id);
    await createPeriod(env, me, { name: 'Đợt tuyển', kind: 'recruitment', startsOn: '2026-10-01', endsOn: '2026-10-03' });
    const status = await buildExportNow(env, me);
    expect(status.tables.map((t) => t.table)).toEqual([...EXPORT_TABLES]);
    const text = (t: string) => new TextDecoder().decode(r2.store.get(exportObjectKey(t as never))!).replace(/^\uFEFF/, '');
    expect(text('fact_engagement').split('\r\n')[0]).toBe('member_id,action,object_id,at');
    expect(text('dim_event')).toMatch(new RegExp(`^${e.id},Họp,meeting,.*,1,\\d{4}-`, 'm'));
    const att = text('fact_attendance').trim().split('\r\n').slice(1);
    expect(att).toContain(`${e.id},2,1,late,${att.find((l) => l.startsWith(`${e.id},2,`))!.split(',')[4]},manual,1`);
    expect(text('bridge_date_period').trim().split('\r\n')).toHaveLength(4);
    expect(text('dim_member')).not.toMatch(/pt@x\.vn|99887766|hash-secret/);
  });
});

describe('a key reads a table (part 3)', () => {
  it('nothing without one, or with a wrong one', async () => {
    const { env } = setup();
    expect((await read(env, 'dim_team', null)).status).toBe(401);
    expect((await read(env, 'dim_team', `hbx_${'0'.repeat(64)}`)).status).toBe(401);
  });

  it('a key made in Cài đặt reads, by address or header; its use is logged; revoked, it stops', async () => {
    const { env, rows } = setup();
    const { secret, key } = await createExportKey(env, me, 'Power BI');
    expect(secret).toMatch(/^hbx_[0-9a-f]{64}$/);
    expect(rows<{ key_hash: string }>('SELECT key_hash FROM export_keys')[0]!.key_hash).not.toBe(secret);
    const r = await read(env, 'dim_team', secret);
    expect(r.status).toBe(200);
    expect(r.headers.get('Content-Type')).toContain('text/csv');
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    expect((await read(env, 'dim_team', secret, true)).status).toBe(200);
    expect((await read(env, 'nope', secret)).status).toBe(404);
    expect(rows<{ n: number }>("SELECT COUNT(*) AS n FROM system_log WHERE action = 'EXPORT_READ'")[0]!.n).toBe(2);
    expect(rows<{ last_used_at: string | null }>('SELECT last_used_at FROM export_keys')[0]!.last_used_at).not.toBeNull();
    await revokeExportKey(env, me, key.id);
    expect((await read(env, 'dim_team', secret)).status).toBe(401);
  });

  it('stops when its holder loses analytics.manage, is locked, or the key is past its year', async () => {
    const { env, sql } = setup();
    const { secret } = await createExportKey(env, me, 'Looker');
    sql('DELETE FROM member_roles WHERE member_id = 1');
    expect((await read(env, 'dim_team', secret)).status).toBe(401);
    sql('INSERT INTO member_roles (member_id, role_id) VALUES (1, 60); UPDATE members SET active = 0 WHERE id = 1');
    expect((await read(env, 'dim_team', secret)).status).toBe(401);
    sql("UPDATE members SET active = 1 WHERE id = 1; UPDATE export_keys SET expires_at = '2020-01-01 00:00:00'");
    expect((await read(env, 'dim_team', secret)).status).toBe(401);
  });

  it('is a hand-registered route under /api/export, not a public action', () => {
    const index = readFileSync(new URL('../src/index.ts', import.meta.url), 'utf8');
    expect(index).toMatch(/app\.get\('\/api\/export\/:table', \(c\) => serveExport\(/);
    expect(index).not.toMatch(/edgeCached\([^)]*serveExport/);
  });
});
