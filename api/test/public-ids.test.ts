import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolvePublicLink, resolveRecordId } from '../src/db/public-ids';
import { historyRows, listTaskRows } from '../src/db/tasks';
import { sqliteD1 } from './support/sqlite-d1';

const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('public IDs', () => {
  it('backfills all existing linked records with valid IDs', () => {
    const { DatabaseSync } = (process as unknown as { getBuiltinModule(id: string): typeof import('node:sqlite') }).getBuiltinModule('node:sqlite');
    const db = new DatabaseSync(':memory:');
    db.exec('PRAGMA foreign_keys = OFF');
    const dir = join(__dirname, '..', 'migrations');
    for (const file of readdirSync(dir).filter((name) => name.endsWith('.sql') && name !== '0052_public_ids.sql').sort()) {
      db.exec(readFileSync(join(dir, file), 'utf8'));
    }
    db.exec("INSERT INTO members (id, full_name, email) VALUES (1, 'An', 'an@example.com')");
    db.exec("INSERT INTO projects (id, name, created_by) VALUES (1, 'Dự án', 1)");
    db.exec("INSERT INTO tasks (id, project_id, title, created_by) VALUES (1, 1, 'Việc', 1)");
    db.exec("INSERT INTO bills (id, description, total_amount, paid_by_member_id, split_type, bill_date, status, created_by, kind) VALUES (1, 'Khoản', 1000, 1, 1, '2026-11-27', 'OPEN', 1, 'split')");
    db.exec("INSERT INTO events (id, title, starts_at, audience, created_by) VALUES (1, 'Họp', '2026-11-27T09:00', '{\"kind\":\"all\"}', 1)");
    db.exec("INSERT INTO posts (id, slug, title, body, author_id) VALUES (1, 'tin', 'Tin', 'Nội dung', 1)");
    db.exec("INSERT INTO mail_campaigns (id, name, created_by) VALUES (1, 'Đợt', 1)");
    db.exec(readFileSync(join(dir, '0052_public_ids.sql'), 'utf8'));
    const ids = ['members', 'projects', 'tasks', 'bills', 'events', 'posts', 'mail_campaigns'].map(
      (table) => (db.prepare(`SELECT public_id FROM ${table} WHERE id = 1`).get() as { public_id: string }).public_id,
    );
    expect(ids.every((id) => uuidV4.test(id))).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('assigns unique UUIDv4 IDs on every insert path while keeping integer foreign keys', async () => {
    const db = sqliteD1();
    const member = db.raw.prepare('INSERT INTO members (full_name, email) VALUES (?, ?)');
    const first = member.run('An', 'an@example.com');
    member.run('Bình', 'binh@example.com');
    const memberIds = db.raw.prepare('SELECT id, public_id FROM members ORDER BY id').all() as Array<{ id: number; public_id: string }>;
    expect(Number(first.lastInsertRowid)).toBe(memberIds[0]!.id);
    const projectId = Number(db.raw.prepare("INSERT INTO projects (name, created_by) VALUES ('Dự án', ?)").run(memberIds[0]!.id).lastInsertRowid);
    db.raw.prepare("INSERT INTO tasks (project_id, title, created_by) VALUES (?, 'Việc', ?)").run(projectId, memberIds[0]!.id);
    db.raw.prepare("INSERT INTO bills (description, total_amount, paid_by_member_id, split_type, bill_date, status, created_by, kind) VALUES ('Khoản', 1000, ?, 1, '2026-11-27', 'OPEN', ?, 'split')").run(memberIds[0]!.id, memberIds[0]!.id);

    const ids = [...memberIds.map((r) => r.public_id)];
    for (const table of ['projects', 'tasks', 'bills'] as const) {
      const row = db.raw.prepare(`SELECT id, public_id FROM ${table}`).get() as { id: number; public_id: string };
      ids.push(row.public_id);
      expect(await resolveRecordId(db, table, row.public_id)).toBe(row.id);
      expect(await resolvePublicLink(db, table, String(row.id))).toEqual({ id: row.id, publicId: row.public_id });
      expect(await resolvePublicLink(db, table, row.public_id)).toEqual({ id: row.id, publicId: row.public_id });
    }
    expect(ids.every((id) => uuidV4.test(id))).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
    expect(await resolveRecordId(db, 'tasks', 'invalid')).toBeNull();
  });

  // Plan CK: the board's own read once left public_id out, so no card could be opened (its link had no UUID).
  it('every card and project the board and a project history read carries its UUID', async () => {
    const db = sqliteD1();
    const me = Number(db.raw.prepare("INSERT INTO members (full_name, email) VALUES ('An', 'an@example.com')").run().lastInsertRowid);
    const projectId = Number(db.raw.prepare("INSERT INTO projects (name, created_by) VALUES ('Dự án', ?)").run(me).lastInsertRowid);
    db.raw.prepare("INSERT INTO tasks (project_id, title, created_by) VALUES (?, 'Trên bảng', ?)").run(projectId, me);
    db.raw.prepare("INSERT INTO tasks (project_id, title, created_by, status, done_at) VALUES (?, 'Xong lâu rồi', ?, 'done', datetime('now', '+7 hours', '-400 days'))").run(projectId, me);

    const board = await listTaskRows(db);
    expect(board.tasks.map((t) => t.title)).toEqual(['Trên bảng']);
    expect(board.tasks.every((t) => uuidV4.test(t.public_id))).toBe(true);
    expect(board.projects.every((p) => uuidV4.test(p.public_id))).toBe(true);

    const history = await historyRows(db, projectId, null, 10);
    expect(history.tasks.map((t) => t.title)).toEqual(['Xong lâu rồi']);
    expect(history.tasks.every((t) => uuidV4.test(t.public_id))).toBe(true);
  });
});
