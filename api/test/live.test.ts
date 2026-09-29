import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LIVE_TICKET_TTL_SECONDS, signLiveTicket, signToken, verifyLiveTicket, verifyToken } from '../src/lib/crypto';

const SECRET = 'x'.repeat(40);
const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');

describe('live tickets (Plan T)', () => {
  it('opens the channel of its own event only', async () => {
    const t = await signLiveTicket(SECRET, 12);
    expect(await verifyLiveTicket(SECRET, t, 12)).toBe(true);
    expect(await verifyLiveTicket(SECRET, t, 13)).toBe(false);
  });

  it('expires after its short life', async () => {
    const now = Date.now();
    const t = await signLiveTicket(SECRET, 12, now);
    expect(await verifyLiveTicket(SECRET, t, 12, now + (LIVE_TICKET_TTL_SECONDS - 1) * 1000)).toBe(true);
    expect(await verifyLiveTicket(SECRET, t, 12, now + (LIVE_TICKET_TTL_SECONDS + 1) * 1000)).toBe(false);
  });

  it('refuses a forged, altered or malformed ticket without throwing', async () => {
    const t = await signLiveTicket(SECRET, 12);
    expect(await verifyLiveTicket('y'.repeat(40), t, 12)).toBe(false);
    const [body, sig] = t.split('.');
    const other = Buffer.from(JSON.stringify({ live: 12, exp: 9_999_999_999 })).toString('base64url');
    expect(await verifyLiveTicket(SECRET, `${other}.${sig}`, 12)).toBe(false);
    for (const bad of ['', 'abc', 'a.b.c', `${body}.`, '%%%.***']) expect(await verifyLiveTicket(SECRET, bad, 12)).toBe(false);
  });

  it('is never interchangeable with a session token', async () => {
    const session = await signToken(SECRET, { memberId: 12, v: 1 });
    expect(await verifyLiveTicket(SECRET, session, 12)).toBe(false);
    const ticket = await signLiveTicket(SECRET, 12);
    await expect(verifyToken(SECRET, ticket)).rejects.toThrow('AUTH_INVALID');
  });
});

describe('the live channel boundary', () => {
  it('checks the ticket before handing a socket to the Durable Object', () => {
    const index = src('../src/index.ts');
    const route = index.slice(index.indexOf("app.get('/api/live/events/:eventId'"));
    expect(route.indexOf('verifyLiveTicket')).toBeGreaterThan(-1);
    expect(route.indexOf('verifyLiveTicket')).toBeLessThan(route.indexOf('liveStub('));
  });

  it('only hands out tickets from presentEvent and getEvent (Plan AE 4.2), both events.manage', () => {
    expect(src('../src/domain/club-events.ts').match(/signLiveTicket\(/g)).toHaveLength(2);
    expect(src('../../shared/contract/src/actions.ts')).toMatch(/presentEvent:.*auth: 'events\.manage'/);
    expect(src('../../shared/contract/src/actions.ts')).toMatch(/getEvent:.*auth: 'events\.manage'/);
  });

  it('pushes names and times only, never contact or money details', () => {
    const pushed = src('../src/domain/club-events.ts') + src('../src/live/push.ts');
    expect(pushed).not.toMatch(/email|bank_|password/);
  });
});
