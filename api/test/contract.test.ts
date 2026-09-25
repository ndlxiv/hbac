import { ACTIONS, ACTION_NAMES, pathParams } from '@hbac/contract';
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

  it('exposes exactly three public actions', () => {
    // Anything accidentally marked public is unauthenticated on the internet.
    const publicOnes = ACTION_NAMES.filter((n) => ACTIONS[n].auth === 'public').sort();
    expect(publicOnes).toEqual(['login', 'requestPasswordCode', 'setPasswordWithCode']);
  });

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
  it('keeps the audit log admin-only', () => {
    // The log contains member emails and every rejected attempt; a member must
    // not be able to read it.
    expect(ACTIONS.getLogs.auth).toBe('admin');
  });

  it('routes payment review through the bill, so the payer can be checked', () => {
    // The billId must be in the path: the handler looks up the bill's payer and
    // compares it to the caller. Without it there is nothing to check against.
    expect(pathParams(ACTIONS.reviewPayment.path)).toContain('billId');
  });

  it('keeps the club-wide payment list admin-only and separate from the actionable one', () => {
    expect(ACTIONS.getAllPendingPayments.auth).toBe('admin');
    expect(ACTIONS.getPendingPaymentsForOwner.auth).toBe('session');
    expect(ACTIONS.getAllPendingPayments.path).not.toBe(ACTIONS.getPendingPaymentsForOwner.path);
  });
});
