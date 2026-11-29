import { readFileSync } from 'node:fs';
import { ACTIONS, ACTION_NAMES, PERMISSION_NAMES, isPermission, pathParams } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { handlers } from '../src/routes/handlers';

/**
 * The contract is the single source of truth for the API, so these tests guard
 * the properties the routing code assumes but cannot express in types.
 */
describe('API contract', () => {
  it('has a handler for every declared action', () => {
    const missing = ACTION_NAMES.filter((n) => typeof handlers[n] !== 'function');
    expect(missing).toEqual([]);
  });

  it('declares no handler for an action that does not exist', () => {
    const extra = Object.keys(handlers).filter((n) => !ACTION_NAMES.includes(n as never));
    expect(extra).toEqual([]);
  });

  it('never registers the same method and path twice', () => {
    // Two actions on one route would silently shadow each other at startup.
    const seen = new Map<string, string>();
    for (const name of ACTION_NAMES) {
      const key = `${ACTIONS[name].method} ${ACTIONS[name].path}`;
      expect(seen.has(key), `${key} declared by both ${seen.get(key)} and ${name}`).toBe(false);
      seen.set(key, name);
    }
  });

  it('never lets a path parameter swallow a fixed path', () => {
    // GET /bills/:billId registered before GET /bills/tags would read "tags" as a
    // bill id (it did, 28/09/2026). A fixed path must not fit another action's
    // pattern for the same method.
    const segs = (p: string) => p.split('/').filter(Boolean);
    for (const a of ACTION_NAMES) {
      for (const b of ACTION_NAMES) {
        if (a === b || ACTIONS[a].method !== ACTIONS[b].method) continue;
        const pa = segs(ACTIONS[a].path);
        const pb = segs(ACTIONS[b].path);
        if (pa.length !== pb.length || !pa.some((s) => s.startsWith(':'))) continue;
        const swallows =
          pa.every((s, i) => s.startsWith(':') || s === pb[i]) && pa.some((s, i) => s.startsWith(':') && !pb[i]!.startsWith(':'));
        expect(swallows, `${ACTIONS[a].method} ${ACTIONS[a].path} (${a}) would also match ${ACTIONS[b].path} (${b})`).toBe(false);
      }
    }
  });

  it('names every path parameter in args, in leading order', () => {
    // The router fills :params from the FIRST arguments; a mismatch would
    // silently pass a body value as a path segment.
    for (const name of ACTION_NAMES) {
      const spec = ACTIONS[name];
      const params = pathParams(spec.path);
      expect(spec.args.slice(0, params.length), `${name}`).toEqual(params);
    }
  });

  it('keeps every path under /api rooted and slash-prefixed', () => {
    for (const name of ACTION_NAMES) {
      expect(ACTIONS[name].path.startsWith('/'), name).toBe(true);
    }
  });

  // The public surface is asserted in full by the 'public endpoints' suite below.

  it('gives GET actions no body parameters beyond the path', () => {
    for (const name of ACTION_NAMES) {
      const spec = ACTIONS[name];
      if (spec.method !== 'GET') continue;
      const extra = spec.args.slice(pathParams(spec.path).length);
      // GET carries extras in ?args=; more than one would be ambiguous to read.
      expect(extra.length, `${name} has ${extra.length} query args`).toBeLessThanOrEqual(1);
    }
  });
});

/**
 * Guards for the two rules the business stated explicitly.
 * They are enforced server-side; these pin the declarations that make that
 * enforcement reachable.
 */
describe('stated business rules', () => {
  it('keeps the audit log behind its own permission', () => {
    // The log contains member emails and every rejected attempt; an ordinary
    // member must not be able to read it.
    expect(ACTIONS.getLogs.auth).toBe('logs.view');
  });

  it('routes payment review through the bill, so the payer can be checked', () => {
    // The billId must be in the path: the handler looks up the bill's payer and
    // compares it to the caller. Without it there is nothing to check against.
    expect(pathParams(ACTIONS.reviewPayment.path)).toContain('billId');
  });

  it('keeps the club-wide payment list permission-gated and separate from the actionable one', () => {
    expect(ACTIONS.getAllPendingPayments.auth).toBe('bills.viewAll');
  });
});

/**
 * Role-based access. A typo in an auth level would otherwise be a permission
 * nobody can ever hold — or, worse, a string the router does not recognise.
 */
describe('permissions', () => {
  it('declares every auth level as public, session or a catalogued permission', () => {
    for (const name of ACTION_NAMES) {
      const { auth } = ACTIONS[name];
      expect(auth === 'public' || auth === 'session' || isPermission(auth), `${name}: ${auth}`).toBe(true);
    }
  });

  it('has no leftover admin level', () => {
    expect(ACTION_NAMES.filter((n) => (ACTIONS[n].auth as string) === 'admin')).toEqual([]);
  });

  it('gates role administration and role assignment', () => {
    expect(ACTIONS.createRole.auth).toBe('roles.manage');
    expect(ACTIONS.updateRole.auth).toBe('roles.manage');
    expect(ACTIONS.deleteRole.auth).toBe('roles.manage');
    expect(ACTIONS.setMemberRoles.auth).toBe('members.manage');
  });

  it('checks every catalogued permission somewhere', () => {
    // A permission nothing checks is a checkbox that does nothing. Most gate an
    // action; tasks.manage (a manager of every project, Plan AS) is checked by the
    // task handlers against the record, and only there.
    // mail.draft (Plan DG B) is checked by the mail handlers, on one's own campaigns.
    const used = new Set(ACTION_NAMES.map((n) => ACTIONS[n].auth));
    expect(PERMISSION_NAMES.filter((p) => !used.has(p))).toEqual(['tasks.manage', 'mail.draft', 'grants.post', 'grants.campaign']);
    const tasks = readFileSync(new URL('../src/domain/tasks.ts', import.meta.url), 'utf8');
    expect(tasks).toContain("can(me, 'tasks.manage')");
    const campaigns = readFileSync(new URL('../src/domain/campaigns.ts', import.meta.url), 'utf8');
    expect(campaigns).toContain("can(me, 'mail.draft')");
    // grants.post and grants.campaign (Plan DG C) are checked by the grant handlers, kind by kind.
    const grants = readFileSync(new URL('../src/domain/temp-grants.ts', import.meta.url), 'utf8');
    expect(grants).toContain('can(me, TEMP_GRANT_PERMISSION[kind])');
  });

  it('keeps every inbox action at session level and scoped to the caller', () => {
    // Inbox actions take no member id at all: the caller IS the inbox.
    for (const name of ['listMyNotifications', 'markNotificationsRead'] as const) {
      expect(ACTIONS[name].auth).toBe('session');
      expect(ACTIONS[name].path.startsWith('/me/'), name).toBe(true);
      expect(ACTIONS[name].args as readonly string[]).not.toContain('memberId');
    }
  });

  it('gives members no way to delete a notification (decided 27/09/2026)', () => {
    expect(ACTION_NAMES.filter((n) => ACTIONS[n].method === 'DELETE' && ACTIONS[n].path.startsWith('/me/notifications'))).toEqual([]);
  });

  it('gates hand-written announcements', () => {
    for (const name of ['listAnnouncements', 'sendAnnouncement', 'deleteAnnouncement', 'getAnnouncementReceipts'] as const) {
      expect(ACTIONS[name].auth).toBe('notifications.send');
    }
  });
});

/**
 * The public surface.
 *
 * Adding a public action is the single most dangerous edit in this codebase:
 * it is reachable by anyone on the internet with no credential at all. These
 * tests make that edit impossible to make by accident.
 */
describe('public endpoints', () => {
  const publicActions = () => ACTION_NAMES.filter((n) => ACTIONS[n].auth === 'public');

  it('has exactly the six actions we intend to expose', () => {
    // Four for authentication, two for reading published articles. The fourth
    // auth one, resetPasswordWithLink, was added 2026-09-29 (Plan AG). The
    // landing/HBAAC copy read (2026-09-25) went on 2026-11-27 (Plan CJ): the
    // pages' words are fixed in the code.
    // Anything else appearing here is either a deliberate decision or a
    // mistake — and this test forces someone to decide which.
    expect(publicActions().sort()).toEqual([
      'getPublishedPost',
      'listPublishedPosts',
      'login',
      'requestPasswordCode',
      'resetPasswordWithLink',
      'setPasswordWithCode',
    ]);
  });

  it('lets a reset link read only KV and the member it names', () => {
    // The public end of a password-reset link: the link's hash in KV, then
    // that one member by id. Never a list, never money.
    const src = readFileSync(new URL('../src/domain/password-reset.ts', import.meta.url), 'utf8');
    const pub = src.slice(src.indexOf('export async function resetPasswordWithLink'));
    expect(pub).not.toMatch(/bills|splits|listMembers|SELECT \*/);
    expect(pub.indexOf("env.CACHE.get(kLink(hash))")).toBeLessThan(pub.indexOf('getAuthRowById'));
    expect(src).toMatch(/TTL_SECONDS: 15 \* 60/);
  });

  it('keeps every public read under /public/', () => {
    // A shared prefix means the boundary is visible in a routing table, a log
    // line or a CDN rule — not only in this file.
    for (const name of publicActions()) {
      if (ACTIONS[name].method !== 'GET') continue;
      expect(ACTIONS[name].path.startsWith('/public/'), `${name}: ${ACTIONS[name].path}`).toBe(true);
    }
  });

  it('never lets a public handler touch members, bills or splits', async () => {
    // The public article queries join `members` for a display name, which is
    // fine; what must not happen is a public path reaching the financial
    // tables. posts.ts is the only module public handlers may call into.
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('../src/domain/posts.ts', import.meta.url), 'utf8');

    expect(src).not.toMatch(/FROM\s+bills/i);
    expect(src).not.toMatch(/FROM\s+splits/i);
    expect(src).not.toMatch(/JOIN\s+bills/i);
    expect(src).not.toMatch(/JOIN\s+splits/i);
  });

  it('has no editable copy of the public pages left (Plan CJ)', () => {
    // Their words are fixed in shared/contract/src/site-content-data.ts; nothing reads or writes a table for them.
    const files = ['../src/seo.ts', '../src/sitemap.ts', '../src/domain/media.ts', '../src/routes/handlers.ts', '../src/live/effects.ts'];
    for (const f of files) expect(readFileSync(new URL(f, import.meta.url), 'utf8'), f).not.toMatch(/site_content|site\.manage|getSiteContent/);
    expect(PERMISSION_NAMES as readonly string[]).not.toContain('site.manage');
  });

  it('never selects an email or bank column into a public response', () => {
    // The author is exposed by display name only.
    const src = readFileSync(new URL('../src/domain/posts.ts', import.meta.url), 'utf8');
    expect(src).not.toMatch(/m\.email|bank_number|bank_owner|password_hash/);
  });
});
