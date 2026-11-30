import type { ClubEvent, Project } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { linkableEvents, linkableProjects } from './event-project';

const project = (over: Partial<Project>): Project => ({
  id: 1, publicId: 'p', name: 'P', description: '', kind: 'event', genName: null, genCurrent: true, startsOn: null, endsOn: null, archivedAt: null,
  members: [{ memberId: '1', fullName: 'An', role: 'manager' }], createdBy: { memberId: '1', fullName: 'An' }, teamId: null, partnerTeamIds: [],
  eventId: null, eventPublicId: null, eventTitle: null, ...over,
});

describe('linkableProjects', () => {
  it('keeps open event projects the member manages, with no other event', () => {
    const list = [
      project({ id: 1 }),
      project({ id: 2, kind: 'team' }),
      project({ id: 3, archivedAt: '2026-01-01T00:00:00+07:00' }),
      project({ id: 4, eventId: 9 }),
      project({ id: 5, eventId: 7 }),
      project({ id: 6, members: [{ memberId: '1', fullName: 'An', role: 'member' }] }),
    ];
    expect(linkableProjects(list, '1', false, 7).map((p) => p.id)).toEqual([1, 5]);
  });

  it('lets tasks.manage see projects it is not in', () => {
    expect(linkableProjects([project({ id: 6, members: [] })], '1', true, null).map((p) => p.id)).toEqual([6]);
  });
});

describe('linkableEvents', () => {
  it('keeps events with no project and the project own', () => {
    const e = (id: number, projectId: number | null) => ({ id, projectId }) as ClubEvent;
    expect(linkableEvents([e(1, null), e(2, 5), e(3, 6)], 3).map((x) => x.id)).toEqual([1, 3]);
  });
});
