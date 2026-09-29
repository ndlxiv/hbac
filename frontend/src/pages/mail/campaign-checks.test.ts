import { describe, expect, it } from 'vitest';
import { campaignChecks, canSend } from './campaign-checks';

const base = { subject: 'Mời', body: 'Chào {{Tên}}', total: 3, used: ['Tên'], missing: [], tested: false, budgetLeft: 450 };

describe('campaignChecks', () => {
  it('lets a complete draft go, with the test only advised', () => {
    const checks = campaignChecks(base);
    expect(canSend(checks)).toBe(true);
    expect(checks.find((c) => c.key === 'test')).toMatchObject({ ok: false, blocking: false });
  });
  it('blocks on a missing subject, body, list or column', () => {
    expect(canSend(campaignChecks({ ...base, subject: ' ' }))).toBe(false);
    expect(canSend(campaignChecks({ ...base, body: '' }))).toBe(false);
    expect(canSend(campaignChecks({ ...base, total: 0 }))).toBe(false);
    const missing = campaignChecks({ ...base, missing: ['Tên'] });
    expect(canSend(missing)).toBe(false);
    expect(missing.find((c) => c.key === 'variables')?.label).toContain('{{Tên}}');
  });
  it('warns, without blocking, when the list is larger than the day allows', () => {
    const checks = campaignChecks({ ...base, total: 500, budgetLeft: 120 });
    expect(canSend(checks)).toBe(true);
    expect(checks.find((c) => c.key === 'budget')?.label).toContain('380 người');
  });
  it('has no variable check when the mail uses none', () => {
    expect(campaignChecks({ ...base, used: [] }).some((c) => c.key === 'variables')).toBe(false);
  });
});
