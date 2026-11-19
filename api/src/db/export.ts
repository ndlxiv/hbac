/**
 * What the nightly export reads (Plan U, part 3): the only place its SQL lives. Every column is named; none is an
 * email, a phone number, a bank detail, a password or a token (api/test/export.test.ts reads this file for them).
 * One batch, so a build is one round trip whatever the club's size.
 */

export interface ExportSource {
  members: Array<{ member_id: number; full_name: string; gen_id: number | null; gen_name: string | null; status: string; locked: number; created_at: string; left_at: string | null; team_id: number | null; gen_ids: string | null }>;
  teams: Array<{ team_id: number; name: string; sort_order: number; archived_at: string | null }>;
  teamMembers: Array<{ member_id: number; team_id: number; joined_at: string; left_at: string | null }>;
  events: Array<{ event_id: number; title: string; kind: string; location: string; starts_at: string; ends_at: string | null; late_minutes: number; audience: string; team_id: number | null; partner_team_ids: string | null; invitees_taken_at: string | null; created_at: string }>;
  invitees: Array<{ event_id: number; member_id: number }>;
  checkins: Array<{ event_id: number; member_id: number; checked_in_at: string; method: string }>;
  projects: Array<{ project_id: number; name: string; kind: string; gen_id: number | null; team_id: number | null; partner_team_ids: string | null; starts_on: string | null; ends_on: string | null; archived_at: string | null; created_at: string }>;
  tasks: Array<{ task_id: number; project_id: number; title: string; status: string; priority: string; due_date: string | null; created_by: number; created_at: string; done_at: string | null; member_id: number | null; assigned_at: string | null }>;
  taskStatus: Array<{ task_id: number; member_id: number; from_status: string | null; to_status: string | null; at: string }>;
  money: Array<{ bill_id: number; kind: string; status: string; bill_date: string; opened_at: string | null; payer_id: number; event_id: number | null; project_id: number | null; member_id: number | null; amount: number; paid_status: string | null; paid_date: string | null; claimed_at: string | null }>;
  engagement: Array<{ member_id: number; action: string; object_id: number | null; at: string }>;
  periods: Array<{ period_id: number; name: string; kind: string; starts_on: string; ends_on: string }>;
  archived: Array<{ kind: string; record_id: number; data: string; archived_at: string }>;
  firstDay: Array<{ day: string | null }>;
}

const QUERIES: Record<keyof ExportSource, string> = {
  members: `SELECT m.id AS member_id, m.full_name, m.gen_id, g.name AS gen_name, m.status, CASE WHEN m.active = 1 THEN 0 ELSE 1 END AS locked,
                   m.created_at, m.left_at,
                   (SELECT tm.team_id FROM team_members tm WHERE tm.member_id = m.id AND tm.left_at IS NULL) AS team_id,
                   (SELECT group_concat(mg.gen_id) FROM member_gens mg WHERE mg.member_id = m.id) AS gen_ids
            FROM members m LEFT JOIN generations g ON g.id = m.gen_id ORDER BY m.id`,
  teams: 'SELECT id AS team_id, name, sort_order, archived_at FROM teams ORDER BY sort_order, id',
  teamMembers: 'SELECT member_id, team_id, joined_at, left_at FROM team_members ORDER BY id',
  events: `SELECT e.id AS event_id, e.title, e.kind, e.location, e.starts_at, e.ends_at, e.late_minutes, e.audience, e.team_id,
                  (SELECT group_concat(pt.team_id) FROM event_partner_teams pt WHERE pt.event_id = e.id) AS partner_team_ids,
                  e.invitees_taken_at, e.created_at
           FROM events e ORDER BY e.starts_at`,
  invitees: 'SELECT event_id, member_id FROM event_invitees',
  checkins: 'SELECT event_id, member_id, checked_in_at, method FROM event_checkins',
  projects: `SELECT p.id AS project_id, p.name, p.kind, p.gen_id, p.team_id,
                    (SELECT group_concat(pt.team_id) FROM project_partner_teams pt WHERE pt.project_id = p.id) AS partner_team_ids,
                    p.starts_on, p.ends_on, p.archived_at, p.created_at
             FROM projects p ORDER BY p.id`,
  tasks: `SELECT t.id AS task_id, t.project_id, t.title, t.status, t.priority, t.due_date, t.created_by, t.created_at, t.done_at,
                 ta.member_id, ta.assigned_at
          FROM tasks t LEFT JOIN task_assignees ta ON ta.task_id = t.id ORDER BY t.id`,
  taskStatus: `SELECT task_id, member_id, from_status, to_status, created_at AS at FROM task_activity
               WHERE kind != 'comment' AND to_status IS NOT NULL ORDER BY id`,
  money: `SELECT b.id AS bill_id, b.kind, b.status, b.bill_date, b.opened_at, b.paid_by_member_id AS payer_id, b.event_id, b.project_id,
                 s.member_id, COALESCE(s.amount, b.total_amount) AS amount, s.paid_status, s.paid_date, s.claimed_at
          FROM bills b LEFT JOIN splits s ON s.bill_id = b.id ORDER BY b.id`,
  engagement: 'SELECT member_id, action, object_id, at FROM activity_events ORDER BY id',
  periods: 'SELECT id AS period_id, name, kind, starts_on, ends_on FROM periods ORDER BY starts_on, id',
  archived: "SELECT kind, record_id, data, archived_at FROM archived_records WHERE kind IN ('event', 'task', 'project') ORDER BY id",
  firstDay: `SELECT MIN(d) AS day FROM (
               SELECT MIN(started_at) AS d FROM generations UNION ALL SELECT MIN(substr(starts_at, 1, 10)) FROM events
               UNION ALL SELECT MIN(bill_date) FROM bills UNION ALL SELECT MIN(starts_on) FROM periods)`,
};

export async function readExportSource(db: D1Database): Promise<ExportSource> {
  const names = Object.keys(QUERIES) as Array<keyof ExportSource>;
  const results = await db.batch(names.map((n) => db.prepare(QUERIES[n])));
  const out = {} as Record<keyof ExportSource, unknown[]>;
  names.forEach((n, i) => { out[n] = results[i]?.results ?? []; });
  return out as unknown as ExportSource;
}
