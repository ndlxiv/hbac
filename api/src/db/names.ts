/**
 * Name clashes the schema cannot see. `UNIQUE ... COLLATE NOCASE` folds ASCII
 * only, so "Đội hậu cần" and "đội hậu cần", or "Ban Truyền thông" and
 * "BAN TRUYỀN THÔNG", both pass it. Checked here in Vietnamese lower case.
 */
export const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase('vi') === b.trim().toLocaleLowerCase('vi');

export async function nameTaken(db: D1Database, table: 'roles' | 'projects' | 'teams' | 'mail_templates', name: string, exceptId: number | null): Promise<boolean> {
  const { results } = await db.prepare(`SELECT id, name FROM ${table}`).all<{ id: number; name: string }>();
  return results.some((r) => r.id !== exceptId && sameName(r.name, name));
}
