/**
 * A Ban (team), Plan AL (decided 30/09/2026): a way to group members so that
 * features acting on many people pick them quickly (recipients, adding to a
 * project, filters). It grants no permission and narrows none: permissions come
 * from roles alone. A member is in one team at most.
 */
export interface Team {
  id: number;
  name: string;
  description: string;
  /** Lower first. */
  sortOrder: number;
  /** ISO instant, or null while in use. An archived team keeps its history and takes no one new. */
  archivedAt: string | null;
  /** Current members. */
  memberCount: number;
}

export interface TeamInput {
  name: string;
  description: string;
  sortOrder: number;
}
