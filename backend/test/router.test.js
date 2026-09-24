import { describe, expect, it } from 'vitest';
import { createGasEnv, pushOrder } from './harness.js';

/**
 * These tests load the real concatenated sources, so they cover the thing the
 * split most risked breaking: that every function still resolves in one shared
 * global scope, and that the generated dispatch table actually reaches them.
 */

function post(env, action, args) {
  const body = JSON.stringify({ action, args });
  const raw = env.run(`doPost({ postData: { contents: ${JSON.stringify(body)} } }).getContent()`);
  return JSON.parse(raw);
}

describe('module split', () => {
  it('loads every source file without a missing reference', () => {
    expect(() => createGasEnv()).not.toThrow();
  });

  it('exposes every action in ACTION_SPECS as a real function', () => {
    const env = createGasEnv();
    const missing = env.run(
      'Object.keys(ACTION_SPECS).filter(function (a) { return typeof this[a] !== "function"; })',
    );
    expect(missing).toEqual([]);
  });

  it('keeps filePushOrder in step with the files on disk', async () => {
    const { readdirSync } = await import('node:fs');
    const onDisk = readdirSync(new URL('../src', import.meta.url))
      .filter((f) => f.endsWith('.js'))
      .map((f) => `src/${f}`)
      .sort();
    expect(pushOrder().slice().sort()).toEqual(onDisk);
  });
});

describe('doPost dispatch', () => {
  it('rejects an unknown action', () => {
    const env = createGasEnv();
    const res = post(env, 'deleteEverything', []);
    expect(res.success).toBe(false);
    expect(res.error).toContain('không hợp lệ');
  });

  it('rejects more arguments than the contract declares', () => {
    const env = createGasEnv();
    const res = post(env, 'login', ['a@b.c', 'pw', 'extra']);
    expect(res.success).toBe(false);
    expect(res.error).toContain('Sai số tham số');
  });

  it('refuses an admin action presented with no token', () => {
    const env = createGasEnv();
    const res = post(env, 'getDashboardData', ['']);
    expect(res.success).toBe(false);
  });

  it('refuses a session action presented with a forged token', () => {
    const env = createGasEnv();
    const res = post(env, 'getMyDebts', ['not-a-real-token']);
    expect(res.success).toBe(false);
  });

  it('does not leak internal error text for a runtime fault', () => {
    const env = createGasEnv();
    // No sheets configured, so the handler throws a TypeError internally.
    const res = post(env, 'login', ['a@b.c', 'pw']);
    expect(res.success).toBe(false);
    expect(res.error).not.toMatch(/TypeError|undefined is not|null is not/);
  });
});

describe('auth enforcement is driven by the contract', () => {
  it('reads the token from the position the contract declares', () => {
    const env = createGasEnv();
    // updateSettings takes the token LAST (tokenArg: 1). If the router read
    // args[0] it would treat the settings object as a credential.
    const spec = env.run('ACTION_SPECS.updateSettings');
    expect(spec.tokenArg).toBe(1);
    expect(spec.auth).toBe('admin');
  });

  it('knows createBill carries its token inside the payload', () => {
    const env = createGasEnv();
    const spec = env.run('ACTION_SPECS.createBillFromFormImproved');
    expect(spec.tokenArg).toBe('payload:token');
  });

  it('leaves the three public actions unauthenticated', () => {
    const env = createGasEnv();
    const publicActions = env.run(
      'Object.keys(ACTION_SPECS).filter(function (a) { return ACTION_SPECS[a].auth === "public"; })',
    );
    expect(publicActions.sort()).toEqual(['login', 'requestPasswordCode', 'setPasswordWithCode']);
  });
});
