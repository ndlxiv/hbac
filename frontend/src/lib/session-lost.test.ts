import { afterEach, describe, expect, it } from 'vitest';
import { SESSION_LOST_QUIET_MS, onSessionLost, reportSessionLost, resetSessionLost, sessionLostCode } from './session-lost';

afterEach(() => resetSessionLost());

describe('session lost', () => {
  it('knows the three ways a session ends, and nothing else', () => {
    expect(sessionLostCode(new Error('AUTH_EXPIRED'))).toBe('AUTH_EXPIRED');
    expect(sessionLostCode(new Error('Error: AUTH_INVALID'))).toBe('AUTH_INVALID');
    expect(sessionLostCode(new Error('ACCOUNT_INACTIVE'))).toBe('ACCOUNT_INACTIVE');
    expect(sessionLostCode(new Error('AUTH_FORBIDDEN'))).toBeNull();
    expect(sessionLostCode(new Error('LOGIN_FAILED'))).toBeNull();
    expect(sessionLostCode(new Error('mất mạng'))).toBeNull();
  });

  it('tells its listeners once for a burst of failing requests', () => {
    const heard: string[] = [];
    const off = onSessionLost((c) => heard.push(c));
    expect(reportSessionLost(new Error('AUTH_EXPIRED'), 1_000)).toBe(true);
    expect(reportSessionLost(new Error('AUTH_EXPIRED'), 1_200)).toBe(true);
    expect(reportSessionLost(new Error('AUTH_INVALID'), 1_000 + SESSION_LOST_QUIET_MS - 1)).toBe(true);
    expect(heard).toEqual(['AUTH_EXPIRED']);
    // A later session that ends is heard again.
    reportSessionLost(new Error('ACCOUNT_INACTIVE'), 1_000 + SESSION_LOST_QUIET_MS + 10);
    expect(heard).toEqual(['AUTH_EXPIRED', 'ACCOUNT_INACTIVE']);
    off();
  });

  it('ignores other errors and stops telling a listener once it leaves', () => {
    const heard: string[] = [];
    const off = onSessionLost((c) => heard.push(c));
    expect(reportSessionLost(new Error('AUTH_FORBIDDEN'), 1)).toBe(false);
    off();
    reportSessionLost(new Error('AUTH_EXPIRED'), 2);
    expect(heard).toEqual([]);
  });
});
