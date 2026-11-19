import type { Generation, MemberStanding } from '@hbac/contract';

/** D1 access for generations and money standing. Decisions live in domain/membership.ts. */

interface GenerationRow {
  id: number;
  name: string;
  term: string;
  started_at: string;
  ended_at: string | null;
  status: 'current' | 'archived';
  member_count: number;
  in_count?: number;
}

const toGeneration = (r: GenerationRow): Generation => ({
  id: r.id,
  name: r.name,
  term: r.term,
  startedAt: r.started_at,
  endedAt: r.ended_at,
  status: r.status,
  memberCount: r.member_count,
  inCount: r.in_count ?? r.member_count,
});

/** Newest first. */
export async function listGenerations(db: D1Database): Promise<Generation[]> {
  const { results } = await db
    .prepare(
      `SELECT g.id, g.name, g.term, g.started_at, g.ended_at, g.status,
              (SELECT COUNT(*) FROM members m WHERE m.gen_id = g.id) AS member_count,
              (SELECT COUNT(*) FROM member_gens mg WHERE mg.gen_id = g.id) AS in_count
       FROM generations g ORDER BY g.id DESC`,
    )
    .all<GenerationRow>();
  return results.map(toGeneration);
}

export async function currentGeneration(db: D1Database): Promise<Generation> {
  const all = await listGenerations(db);
  const current = all.find((g) => g.status === 'current');
  if (!current) throw new Error('no current generation: migration 0010 not applied?');
  return current;
}

/**
 * Open money around each member, both directions, on live bills only.
 *
 * `owes`: what they still have to pay (their own share on a bill they fronted
 * is excluded, it is written PAID). `owed`: what others still have to pay them.
 */
export async function standings(db: D1Database): Promise<Map<string, MemberStanding>> {
  const [owes, owed] = (await db.batch([
    db.prepare(
      `SELECT s.member_id AS id, SUM(s.amount) AS total, COUNT(*) AS n
       FROM splits s JOIN bills b ON b.id = s.bill_id
       WHERE s.paid_status != 'PAID' AND b.status IN ('OPEN', 'DONE')
       GROUP BY s.member_id`,
    ),
    db.prepare(
      `SELECT b.paid_by_member_id AS id, SUM(s.amount) AS total, COUNT(*) AS n
       FROM splits s JOIN bills b ON b.id = s.bill_id
       WHERE s.paid_status != 'PAID' AND b.status IN ('OPEN', 'DONE') AND s.member_id != b.paid_by_member_id
       GROUP BY b.paid_by_member_id`,
    ),
  ])) as [D1Result<{ id: number; total: number; n: number }>, D1Result<{ id: number; total: number; n: number }>];

  const out = new Map<string, MemberStanding>();
  const get = (id: number) => {
    const key = String(id);
    const s = out.get(key) ?? { memberId: key, owes: 0, owesBills: 0, owed: 0, owedBills: 0 };
    out.set(key, s);
    return s;
  };
  for (const r of owes.results) Object.assign(get(r.id), { owes: Number(r.total), owesBills: Number(r.n) });
  for (const r of owed.results) Object.assign(get(r.id), { owed: Number(r.total), owedBills: Number(r.n) });
  return out;
}

export function standingOf(all: Map<string, MemberStanding>, memberId: string): MemberStanding {
  return all.get(memberId) ?? { memberId, owes: 0, owesBills: 0, owed: 0, owedBills: 0 };
}
