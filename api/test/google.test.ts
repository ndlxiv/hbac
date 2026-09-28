import { afterEach, describe, expect, it, vi } from 'vitest';
import { importServiceKey, parseSheetUrl, readSheet, signAssertion } from '../src/lib/google';
import type { Env } from '../src/env';

async function keyPair() {
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  const b64 = btoa(String.fromCharCode(...der)).replace(/(.{64})/g, '$1\n');
  // As in the downloaded JSON: newlines escaped.
  return { pem: `-----BEGIN PRIVATE KEY-----\\n${b64.replace(/\n/g, '\\n')}\\n-----END PRIVATE KEY-----\\n`, publicKey: pair.publicKey };
}

describe('parseSheetUrl', () => {
  it('reads the id and the tab of a Sheets link', () => {
    expect(parseSheetUrl('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789/edit#gid=42')).toEqual({ id: '1AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789', gid: '42' });
    expect(parseSheetUrl('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789/edit')?.gid).toBeNull();
    expect(parseSheetUrl('https://forms.gle/abc')).toBeNull();
  });
});

describe('service account assertion', () => {
  it('is a JWT signed RS256 with the key from the JSON', async () => {
    const { pem, publicKey } = await keyPair();
    const jwt = await signAssertion('hbac@proj.iam.gserviceaccount.com', await importServiceKey(pem), 'https://oauth2.googleapis.com/token', 1_000_000);
    const [h, c, s] = jwt.split('.');
    const dec = (x: string) => JSON.parse(atob(x.replace(/-/g, '+').replace(/_/g, '/')));
    expect(dec(h!)).toEqual({ alg: 'RS256', typ: 'JWT' });
    expect(dec(c!)).toMatchObject({ iss: 'hbac@proj.iam.gserviceaccount.com', scope: 'https://www.googleapis.com/auth/spreadsheets.readonly', exp: 1_003_600 });
    const sig = Uint8Array.from(atob(s!.replace(/-/g, '+').replace(/_/g, '/')), (ch) => ch.charCodeAt(0));
    expect(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', publicKey, sig, new TextEncoder().encode(`${h}.${c}`))).toBe(true);
  });
});

describe('readSheet', () => {
  afterEach(() => vi.unstubAllGlobals());
  const env = async (): Promise<Env> => {
    const kv = new Map<string, string>();
    return {
      ENVIRONMENT: 'production',
      GOOGLE_SA_EMAIL: 'hbac@proj.iam.gserviceaccount.com',
      GOOGLE_SA_KEY: (await keyPair()).pem,
      // No key saved on the web (Plan AF): the Worker secrets are used.
      DB: { prepare: () => ({ bind: () => ({ all: async () => ({ results: [] }) }) }) },
      CACHE: { get: async (k: string) => kv.get(k) ?? null, put: async (k: string, v: string) => void kv.set(k, v), delete: async (k: string) => void kv.delete(k) },
    } as unknown as Env;
  };
  const URL_ = 'https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789/edit#gid=7';

  it('signs in once, finds the tab by gid, and returns its rows', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(url);
      if (url.startsWith('https://oauth2.googleapis.com/token')) return new Response(JSON.stringify({ access_token: 't1' }));
      if (url.includes('?fields=sheets')) return new Response(JSON.stringify({ sheets: [{ properties: { sheetId: 0, title: 'Trang 1' } }, { properties: { sheetId: 7, title: "Câu trả lời 'mẫu'" } }] }));
      return new Response(JSON.stringify({ values: [['Dấu thời gian', 'Email'], ['29/09/2026', 'an@x.vn', 3]] }));
    });
    const e = await env();
    const r = await readSheet(e, URL_);
    expect(r).toEqual({ title: "Câu trả lời 'mẫu'", rows: [['Dấu thời gian', 'Email'], ['29/09/2026', 'an@x.vn', '3']] });
    expect(calls[2]).toContain(encodeURIComponent("'Câu trả lời ''mẫu'''"));
    await readSheet(e, URL_);
    expect(calls.filter((c) => c.includes('oauth2')).length).toBe(1); // the token is kept
  });

  it('says what to do when the Sheet is not shared', async () => {
    vi.stubGlobal('fetch', async (url: string) =>
      url.includes('oauth2') ? new Response(JSON.stringify({ access_token: 't' })) : new Response('{}', { status: 403 }));
    await expect(readSheet(await env(), URL_)).rejects.toThrow(/chưa được chia sẻ cho hbac@proj\.iam\.gserviceaccount\.com/);
  });

  it('never follows GOOGLE_API_BASE outside development', async () => {
    const seen: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      seen.push(url);
      return url.includes('oauth2') ? new Response(JSON.stringify({ access_token: 't' })) : new Response(JSON.stringify({ sheets: [{ properties: { sheetId: 7, title: 'A' } }], values: [] }));
    });
    const e = { ...(await env()), GOOGLE_API_BASE: 'http://evil.example' } as Env;
    await readSheet(e, URL_);
    expect(seen.every((u) => u.startsWith('https://oauth2.googleapis.com') || u.startsWith('https://sheets.googleapis.com'))).toBe(true);
  });
});
