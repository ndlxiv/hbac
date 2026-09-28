/**
 * Reorders a `wrangler d1 export` so D1 can load it back.
 *
 * The export creates and fills one table at a time, alphabetically: `bills`
 * gets its rows while `members`, which it references, does not exist yet, and
 * D1 (foreign keys on) refuses the whole file. Here every table is created
 * first, rows go in parents before children, and indexes come last.
 */

/** Splits SQL into statements, respecting quoted strings and identifiers. */
export function splitStatements(sql) {
  const out = [];
  let start = 0;
  let quote = null;
  for (let i = 0; i < sql.length; i++) {
    const c = sql[i];
    if (quote) {
      if (c === quote) {
        if (sql[i + 1] === quote) i++; // '' or "" inside a quoted run
        else quote = null;
      }
    } else if (c === "'" || c === '"') {
      quote = c;
    } else if (c === ';') {
      const s = sql.slice(start, i + 1).trim();
      if (s !== ';') out.push(s);
      start = i + 1;
    }
  }
  const rest = sql.slice(start).trim();
  if (rest) out.push(rest);
  return out;
}

const tableOf = (s) => /^(?:CREATE TABLE(?: IF NOT EXISTS)?|INSERT INTO)\s+"?([\w]+)"?/i.exec(s)?.[1] ?? null;

/** Table names, each after every table it references (cycles fall back to the export's order). */
export function parentsFirst(creates) {
  const refs = new Map(creates.map((s) => {
    const name = tableOf(s);
    const parents = [...s.matchAll(/REFERENCES\s+"?(\w+)"?/gi)].map((m) => m[1]).filter((p) => p !== name);
    return [name, new Set(parents)];
  }));
  const order = [];
  const placed = new Set();
  while (order.length < refs.size) {
    const ready = [...refs.keys()].filter((t) => !placed.has(t) && [...refs.get(t)].every((p) => placed.has(p) || !refs.has(p)));
    const next = ready.length ? ready : [[...refs.keys()].find((t) => !placed.has(t))];
    for (const t of next) { order.push(t); placed.add(t); }
  }
  return order;
}

export function orderDump(sql) {
  const stmts = splitStatements(sql);
  const pragmas = stmts.filter((s) => /^PRAGMA/i.test(s));
  const creates = stmts.filter((s) => /^CREATE TABLE/i.test(s));
  const inserts = stmts.filter((s) => /^INSERT INTO/i.test(s) && tableOf(s) !== 'sqlite_sequence');
  const sequence = stmts.filter((s) => /^DELETE FROM sqlite_sequence/i.test(s) || tableOf(s) === 'sqlite_sequence');
  const rest = stmts.filter((s) => !pragmas.includes(s) && !creates.includes(s) && !inserts.includes(s) && !sequence.includes(s));
  const byTable = new Map();
  for (const s of inserts) {
    const t = tableOf(s);
    if (!byTable.has(t)) byTable.set(t, []);
    byTable.get(t).push(s);
  }
  const rows = parentsFirst(creates).flatMap((t) => byTable.get(t) ?? []);
  const known = new Set(creates.map(tableOf));
  const orphans = [...byTable.keys()].filter((t) => !known.has(t)).flatMap((t) => byTable.get(t));
  return [...pragmas, ...creates, ...rows, ...orphans, ...sequence, ...rest].join('\n') + '\n';
}
