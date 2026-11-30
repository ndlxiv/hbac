/**
 * A Ban (team), Plan AL (decided 30/09/2026): a way to group members so that
 * features acting on many people pick them quickly (recipients, adding to a
 * project, filters). It grants no permission and narrows none: permissions come
 * from roles alone. A member is in one team at most.
 */
/** Which Ban leads an event or a project, and which others take part (Plan U). A label for the reports only. */
export interface TeamLead {
  teamId: number | null;
  partnerTeamIds: number[];
}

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
  /** Plan DI C: false for a Ban left out of attendance (the advisors). Mail and notices still reach it. */
  countsAttendance: boolean;
}

/** Who moved, and who was left out and why (alumni, unknown ids). */
export interface TeamMoveResult {
  moved: number;
  skipped: string[];
}

export interface TeamInput {
  name: string;
  description: string;
  sortOrder: number;
  /** Omitted: unchanged on an update, true on a new Ban. */
  countsAttendance?: boolean;
}
