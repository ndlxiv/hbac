import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { buildGeneric } from '../src/webhooks/generic';
import type { WebhookMessage } from '../src/webhooks/types';

/** Plan DX: what the Webhook guide tells a receiver to do is run against what the adapter really sends. */

const source = readFileSync(new URL('../../frontend/src/pages/settings/connect-samples.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const sample = (name: string): string => new RegExp(`export const ${name} = \`([\\s\\S]*?)\`;`).exec(source)![1]!;
const msg: WebhookMessage = { id: 'a:12', kind: 'ANNOUNCEMENT', title: 'Họp CLB', body: 'Tối thứ Bảy', url: 'https://hbac.io.vn/notifications', occurredAt: '2026-12-05T19:00:00+07:00', club: 'HBAC' };
const channel = { provider: 'generic' as const, target: { url: 'https://hooks.example.com/in' }, secret: 'khoa-ky' };

describe('the Webhook guide', () => {
  it('shows the payload the adapter sends', async () => {
    expect(JSON.parse(sample('PAYLOAD_SAMPLE'))).toEqual(JSON.parse((await buildGeneric(channel, msg)).init.body));
  });

  it('names the headers a request carries', async () => {
    const sent = Object.keys((await buildGeneric(channel, msg)).init.headers);
    const shown = sample('HEADERS_SAMPLE').split('\n').map((line) => line.split(':')[0]);
    // send.ts adds the User-Agent to every request.
    expect(shown.sort()).toEqual([...sent, 'user-agent'].sort());
  });

  it('has code that accepts a real request and refuses a changed or an old one', async () => {
    const load = new Function('require', `${sample('VERIFY_SAMPLE')}\nreturn fromHbac;`);
    const fromHbac = load(createRequire(import.meta.url)) as (headers: Record<string, string>, raw: string, key: string) => boolean;
    const now = Math.floor(Date.now() / 1000);
    const { init } = await buildGeneric(channel, msg, now);
    expect(fromHbac(init.headers, init.body, 'khoa-ky')).toBe(true);
    expect(fromHbac(init.headers, `${init.body} `, 'khoa-ky')).toBe(false);
    expect(fromHbac(init.headers, init.body, 'khoa-khac')).toBe(false);
    const old = await buildGeneric(channel, msg, now - 3600);
    expect(fromHbac(old.init.headers, old.init.body, 'khoa-ky')).toBe(false);
    expect(fromHbac({}, init.body, 'khoa-ky')).toBe(false);
  });
});
