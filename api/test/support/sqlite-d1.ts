import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync as Db } from 'node:sqlite';

// Through the runtime, not an import: this Vite does not know node:sqlite and would look for a package.
const { DatabaseSync } = (process as unknown as { getBuiltinModule(id: string): typeof import('node:sqlite') }).getBuiltinModule('node:sqlite');

/**
 * A D1 stand-in over Node's own SQLite, every migration applied: enough of the binding (prepare,
 * bind, first, all, run, batch) to run the SQL of a domain module for real in a unit test.
 */
export function sqliteD1(): D1Database & { raw: Db } {
  const db = new DatabaseSync(':memory:');
  // The migrations rebuild tables as D1 runs them, foreign keys unchecked; on again for the test.
  db.exec('PRAGMA foreign_keys = OFF');
  const dir = join(__dirname, '..', '..', 'migrations');
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) db.exec(readFileSync(join(dir, f), 'utf8'));
  db.exec('PRAGMA foreign_keys = ON');

  const statement = (sql: string, params: unknown[] = []) => {
    const values = () => params.map((v) => (typeof v === 'boolean' ? Number(v) : v ?? null)) as never[];
    const self = {
      bind: (...p: unknown[]) => {
        // As D1 does: more than 100 bound parameters in one statement is "too many SQL variables" (seen on
        // production 27/11/2026, an event's invitees bound 180). Node's SQLite allows thousands, so it is held here.
        if (p.length > 100) throw new Error(`D1_ERROR: too many SQL variables (${p.length} bound, D1 allows 100)`);
        return statement(sql, p);
      },
      async first<T>(col?: string) {
        const row = db.prepare(sql).get(...values()) as Record<string, unknown> | undefined;
        if (!row) return null;
        return (col ? row[col] : { ...row }) as T;
      },
      async all<T>() {
        const st = db.prepare(sql);
        if (/^\s*(select|with)|returning/i.test(sql)) {
          const rows = st.all(...values()) as T[];
          return { results: rows.map((r) => ({ ...r })) as T[], success: true, meta: { changes: rows.length } };
        }
        // As D1 answers a write, in a batch too: how many rows it changed.
        const r = st.run(...values());
        return { results: [] as T[], success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
      },
      async run() {
        if (/returning/i.test(sql)) {
          const rows = db.prepare(sql).all(...values());
          return { results: rows, success: true, meta: { changes: rows.length, last_row_id: 0 } };
        }
        const r = db.prepare(sql).run(...values());
        return { results: [], success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
      },
      async raw() {
        return db.prepare(sql).all(...values()).map((r) => Object.values(r as object));
      },
    };
    return self;
  };
  let batchQueue: Promise<void> = Promise.resolve();
  return {
    raw: db,
    prepare: (sql: string) => statement(sql),
    // D1 runs one batch at a time, each as a transaction; a queue keeps two batches started together
    // from interleaving their BEGIN and COMMIT on the one connection.
    batch(list: Array<ReturnType<typeof statement>>) {
      const run = batchQueue.then(async () => {
        db.exec('BEGIN');
        try {
          const out = [];
          for (const s of list) out.push(await s.all());
          db.exec('COMMIT');
          return out;
        } catch (e) {
          db.exec('ROLLBACK');
          throw e;
        }
      });
      batchQueue = run.then(() => undefined, () => undefined);
      return run;
    },
    async exec(sql: string) {
      db.exec(sql);
      return { count: 0, duration: 0 };
    },
    dump: async () => new ArrayBuffer(0),
    withSession: () => {
      throw new Error('not in tests');
    },
  } as unknown as D1Database & { raw: Db };
}

/** A KV stand-in: get, put, delete. */
export function memoryKv(): KVNamespace {
  const m = new Map<string, string>();
  return {
    get: async (k: string) => m.get(k) ?? null,
    put: async (k: string, v: string) => void m.set(k, v),
    delete: async (k: string) => void m.delete(k),
  } as unknown as KVNamespace;
}
