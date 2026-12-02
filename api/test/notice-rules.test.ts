import { describe, expect, it } from 'vitest';
import { instantMailKinds, MAILABLE_KINDS, SCHEDULED_RULES } from '@hbac/contract';
import { JOBS, MINUTE_JOBS } from '../src/domain/schedule';

describe('notice rules (one place per notification)', () => {
  it('every scheduled job has exactly one rule, and every rule is a job', () => {
    expect(SCHEDULED_RULES.map((r) => r.job).sort()).toEqual([...JOBS.map((j) => j.job), ...MINUTE_JOBS].sort());
  });
  it('a kind is in the sent-at-once list or owned by a schedule, never both, never twice', () => {
    const instant = instantMailKinds();
    expect(new Set(instant).size).toBe(instant.length);
    for (const r of SCHEDULED_RULES) if (r.kind) expect(instant).not.toContain(r.kind);
    const all = new Set([...instant, ...SCHEDULED_RULES.flatMap((r) => (r.kind ? [r.kind] : [])), 'ANNOUNCEMENT']);
    expect([...all].sort()).toEqual(Object.keys(MAILABLE_KINDS).sort());
  });
});
