import { vnIso, type HomeActivity, type HomeActivityPage, type HomeProject } from '@hbac/contract';

export async function homeProjects(db: D1Database, memberId: number): Promise<HomeProject[]> {
  const { results } = await db.prepare(`
    SELECT p.public_id AS publicId, p.name,
           COUNT(CASE WHEN t.status = 'done' THEN 1 END) AS done,
           COUNT(t.id) AS total,
           COUNT(CASE WHEN t.status != 'done' AND a.member_id IS NOT NULL THEN 1 END) AS remaining
      FROM project_members pm
      JOIN projects p ON p.id = pm.project_id
      LEFT JOIN tasks t ON t.project_id = p.id
      LEFT JOIN task_assignees a ON a.task_id = t.id AND a.member_id = pm.member_id
     WHERE pm.member_id = ? AND p.archived_at IS NULL
     GROUP BY p.id ORDER BY remaining DESC, p.name COLLATE NOCASE, p.id
  `).bind(memberId).all<HomeProject>();
  return results;
}

const PAGE_SIZE = 30;
type ActivityRow = Omit<HomeActivity, 'link' | 'id'> & { id: number; ref: string; day: string | null };

export async function homeActivity(
  db: D1Database,
  viewer: { id: number; roles: number[]; manageDocs: boolean; team: number | null },
  before?: string,
): Promise<HomeActivityPage> {
  const [at, kind, id] = before?.split('|') ?? [];
  // Each source returns only the next page's candidates. All use the same seek tuple so entries
  // created in the same second are stable. Document visibility mirrors docAccess.
  const { results } = await db.prepare(`
    WITH viewer AS (SELECT ?1 AS member_id, ?2 AS roles, ?3 AS manage_docs, ?4 AS team_id),
    task_feed AS (
      SELECT a.id, a.kind, t.title, m.full_name AS actor, a.created_at AS at, t.public_id AS ref, NULL AS day
        FROM task_activity a CROSS JOIN viewer v
        JOIN tasks t ON t.id = a.task_id
        JOIN project_members pm ON pm.project_id = t.project_id AND pm.member_id = v.member_id
        JOIN members m ON m.id = a.member_id
       WHERE a.kind IN ('comment', 'status') AND (a.created_at, a.kind, a.id) < (?5, ?6, ?7)
       ORDER BY a.created_at DESC, a.kind DESC, a.id DESC LIMIT ?8
    ),
    announcement_feed AS (
      SELECT a.id, 'announcement' AS kind, a.title, m.full_name AS actor, a.created_at AS at, CAST(n.id AS TEXT) AS ref, NULL AS day
        FROM announcements a CROSS JOIN viewer v
        JOIN notifications n ON n.announcement_id = a.id AND n.member_id = v.member_id
        JOIN members m ON m.id = a.created_by
       WHERE json_extract(a.audience, '$.kind') = 'all'
         AND a.created_at <= ?5 AND (a.created_at, 'announcement', a.id) < (?5, ?6, ?7)
       ORDER BY a.created_at DESC, a.id DESC LIMIT ?8
    ),
    event_feed AS (
      SELECT e.id, 'event' AS kind, e.title, m.full_name AS actor, e.created_at AS at, CAST(e.id AS TEXT) AS ref, substr(e.starts_at, 1, 10) AS day
        FROM events e CROSS JOIN viewer v JOIN members m ON m.id = e.created_by
       WHERE e.created_at <= ?5 AND (e.created_at, 'event', e.id) < (?5, ?6, ?7)
         AND CASE json_extract(e.audience, '$.kind')
           WHEN 'all' THEN 1
           WHEN 'members' THEN EXISTS (SELECT 1 FROM json_each(e.audience, '$.memberIds') WHERE CAST(value AS INTEGER) = v.member_id)
           WHEN 'teams' THEN EXISTS (SELECT 1 FROM json_each(e.audience, '$.teamIds') WHERE value = v.team_id)
           WHEN 'roles' THEN EXISTS (SELECT 1 FROM json_each(e.audience, '$.roleIds') a JOIN json_each(v.roles) r ON r.value = a.value)
           ELSE 0 END
       ORDER BY e.created_at DESC, e.id DESC LIMIT ?8
    ),
    doc_feed AS (
      SELECT d.id, 'document' AS kind, d.title, m.full_name AS actor, d.updated_at AS at, d.slug AS ref, NULL AS day
        FROM docs d CROSS JOIN viewer v JOIN members m ON m.id = d.updated_by
       WHERE d.updated_at <= ?5 AND (d.updated_at, 'document', d.id) < (?5, ?6, ?7)
         AND (v.manage_docs = 1
          OR NOT EXISTS (SELECT 1 FROM doc_reader_roles WHERE doc_id = d.id)
          OR EXISTS (SELECT 1 FROM doc_reader_roles dr JOIN json_each(v.roles) r ON r.value = dr.role_id WHERE dr.doc_id = d.id)
          OR EXISTS (SELECT 1 FROM doc_editor_roles de JOIN json_each(v.roles) r ON r.value = de.role_id WHERE de.doc_id = d.id))
       ORDER BY d.updated_at DESC, d.id DESC LIMIT ?8
    )
    SELECT * FROM task_feed
    UNION ALL SELECT * FROM announcement_feed
    UNION ALL SELECT * FROM event_feed
    UNION ALL SELECT * FROM doc_feed
    ORDER BY at DESC, kind DESC, id DESC LIMIT ?8
  `).bind(viewer.id, JSON.stringify(viewer.roles), Number(viewer.manageDocs), viewer.team, at ?? '9999-12-31 23:59:59', kind ?? 'z', Number(id ?? 0), PAGE_SIZE + 1).all<ActivityRow>();
  const page = results.slice(0, PAGE_SIZE);
  const last = page.at(-1);
  return {
    next: last && results.length > PAGE_SIZE ? [last.at, last.kind, last.id].join('|') : null,
    items: page.map(({ id, kind, title, actor, at, ref, day }) => ({
      id: `${kind}-${id}`, kind, title, actor, at: vnIso(at),
      link: kind === 'document' ? `/docs/${ref}`
        : kind === 'event' ? `/portal?cal=${day?.slice(0, 7)}&day=${day}&event=${ref}#portal-cal`
        : kind === 'announcement' ? `/notifications?notice=${ref}`
        : `/tasks?task=${ref}`,
    })),
  };
}
