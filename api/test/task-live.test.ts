import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  LIVE_TICKET_TTL_SECONDS, signLiveTicket, signTasksTicket, signToken, verifyLiveTicket, verifyTasksTicket, verifyToken,
} from '../src/lib/crypto';

const SECRET = 'x'.repeat(40);
const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');

/** The body of one exported function in a source file, up to the next top-level function. */
function body(file: string, name: string): string {
  const s = src(file);
  const start = s.indexOf(`export async function ${name}(`);
  if (start < 0) throw new Error(`${name} not found`);
  const next = s.slice(start + 1).search(/\n(export )?(async )?function /);
  return next < 0 ? s.slice(start) : s.slice(start, start + 1 + next);
}

describe('task board tickets (Plan AJ)', () => {
  it('names the member it was given to', async () => {
    expect(await verifyTasksTicket(SECRET, await signTasksTicket(SECRET, 12))).toBe(12);
  });

  it('expires after its short life', async () => {
    const now = Date.now();
    const t = await signTasksTicket(SECRET, 12, now);
    expect(await verifyTasksTicket(SECRET, t, now + (LIVE_TICKET_TTL_SECONDS - 1) * 1000)).toBe(12);
    expect(await verifyTasksTicket(SECRET, t, now + (LIVE_TICKET_TTL_SECONDS + 1) * 1000)).toBeNull();
  });

  it('refuses a forged, altered or malformed ticket without throwing', async () => {
    const t = await signTasksTicket(SECRET, 12);
    expect(await verifyTasksTicket('y'.repeat(40), t)).toBeNull();
    const [b, sig] = t.split('.');
    const other = Buffer.from(JSON.stringify({ tasks: 1, exp: 9_999_999_999 })).toString('base64url');
    expect(await verifyTasksTicket(SECRET, `${other}.${sig}`)).toBeNull();
    for (const bad of ['', 'abc', 'a.b.c', `${b}.`, '%%%.***']) expect(await verifyTasksTicket(SECRET, bad)).toBeNull();
  });

  it('is never interchangeable with a session token or an event ticket, either way', async () => {
    const session = await signToken(SECRET, { memberId: 12, v: 1 });
    const event = await signLiveTicket(SECRET, 12);
    const tasks = await signTasksTicket(SECRET, 12);
    expect(await verifyTasksTicket(SECRET, session)).toBeNull();
    expect(await verifyTasksTicket(SECRET, event)).toBeNull();
    expect(await verifyLiveTicket(SECRET, tasks, 12)).toBe(false);
    await expect(verifyToken(SECRET, tasks)).rejects.toThrow('AUTH_INVALID');
  });
});

describe('the task channel boundary', () => {
  const index = src('../src/index.ts');
  const route = index.slice(index.indexOf('const openLive'), index.indexOf("app.all('/api/*'"));

  it('checks the ticket, then that the member can still sign in, before handing a socket over', () => {
    const open = route.indexOf('openTaskSocket(');
    expect(route.indexOf('verifyTasksTicket')).toBeGreaterThan(-1);
    expect(route.indexOf('verifyTasksTicket')).toBeLessThan(open);
    // Locked out: no socket. Alumni: a socket, told they are not current (no board, Plan AM).
    expect(route.indexOf('active = 1')).toBeGreaterThan(-1);
    expect(route.indexOf('active = 1')).toBeLessThan(open);
    expect(route).toContain("openTaskSocket(c.env, c.req.raw, memberId, row.status === 'active')");
    expect(route.indexOf('tasksLiveOn(')).toBeLessThan(open);
  });

  it('sends board changes to current members only, notifications to their one recipient', () => {
    const hub = src('../src/live/task-hub.ts');
    expect(hub).toContain("this.ctx.getWebSockets('cur')");
    expect(hub).toContain('this.ctx.getWebSockets(`m${member}`)');
    expect(hub).toContain("[`m${member}`, current ? 'cur' : 'alumni']");
  });

  it('pushes every in-app notification to its recipients as it is written (deliver, deliverEach, announcements)', () => {
    const inbox = src('../src/domain/inbox.ts');
    expect(inbox.match(/await notifyLive\(env, /g)).toHaveLength(3);
  });

  it('hands out tickets from listTasks and getLiveTicket only, to signed-in members', () => {
    expect(src('../src/domain/tasks.ts').match(/signTasksTicket\(/g)).toHaveLength(1);
    expect(body('../src/domain/tasks.ts', 'listTasks')).toMatch(/mustBeCurrent\(me\)/);
    expect(src('../src/domain/live.ts').match(/signTasksTicket\(/g)).toHaveLength(1);
    for (const f of ['club-events.ts', 'members.ts', 'posts.ts']) expect(src(`../src/domain/${f}`)).not.toMatch(/signTasksTicket/);
  });

  it('pushes every task write to the open boards', () => {
    for (const name of ['createTask', 'updateTask', 'deleteTask', 'moveTask', 'commentTask']) {
      expect(body('../src/domain/tasks.ts', name), name).toMatch(/pushTasks\(env, (out|gone)\)/);
    }
  });

  it('asks boards to read again after a project change', () => {
    for (const name of ['createProject', 'updateProject', 'deleteProject', 'archiveProject']) {
      expect(body('../src/domain/tasks.ts', name), name).toMatch(/refreshBoards\(env\)/);
    }
  });

  it('closes the sockets of members who are locked or leave', () => {
    expect(body('../src/domain/members.ts', 'setMemberActive')).toMatch(/kickFromTasks\(/);
    expect(body('../src/domain/generations.ts', 'startNewGeneration')).toMatch(/kickFromTasks\(/);
    expect(body('../src/domain/generations.ts', 'setMemberStatus')).toMatch(/kickFromTasks\(/);
  });

  it('carries tasks only: nothing about contact details, money or passwords', () => {
    expect(src('../src/live/task-push.ts') + src('../src/live/task-hub.ts')).not.toMatch(/email|bank_|password/);
  });
});
