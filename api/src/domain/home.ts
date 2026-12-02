import { homeActivity, homeProjects } from '../db/home';
import type { Me } from '@hbac/contract';
import type { Env } from '../env';
import { badRequest } from '../lib/errors';
import { can } from './rbac';

export async function getMyProjects(env: Env, member: Me) {
  return member.status === 'active' ? homeProjects(env.DB, Number(member.memberId)) : [];
}

export async function getHomeActivity(env: Env, member: Me, cursor?: unknown) {
  if (member.status !== 'active') return { items: [], next: null };
  if (cursor != null && (typeof cursor !== 'string' || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\|(comment|status|announcement|event|document)\|\d+$/.test(cursor))) {
    throw badRequest('Trang hoạt động không hợp lệ.');
  }
  return homeActivity(env.DB, {
    id: Number(member.memberId),
    roles: member.roles.map((role) => role.id),
    manageDocs: can(member, 'docs.manage'),
    team: member.teamId,
  }, cursor ?? undefined);
}
