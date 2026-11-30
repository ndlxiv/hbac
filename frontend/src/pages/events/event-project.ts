import { canManageProject, type ClubEvent, type Project } from '@hbac/contract';

/**
 * The projects an event may be tied to (Plan DI D): of the kind "event", not archived, with no other event, and ones the
 * member manages (or every one with tasks.manage). The event's own project stays in the list so it can be seen chosen.
 */
export function linkableProjects(projects: Project[], meId: string, manageAll: boolean, eventId: number | null): Project[] {
  return projects.filter((p) => {
    if (p.kind !== 'event' || p.archivedAt) return false;
    if (p.eventId !== null && p.eventId !== eventId) return false;
    return canManageProject(p.members.find((m) => m.memberId === meId)?.role ?? null, manageAll);
  });
}

/** The events a project may take (Plan DI D): those with no project, and the project's own. */
export function linkableEvents(events: ClubEvent[], ownEventId: number | null): ClubEvent[] {
  return events.filter((e) => e.projectId === null || e.id === ownEventId);
}
