import { describe, expect, it } from 'vitest';
import { campaignChecks, canSend, htmlAdvice } from './campaign-checks';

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
  it('blocks, first of all, when no mail can go (Plan CA)', () => {
    const checks = campaignChecks({ ...base, mailProblem: 'Chưa cấu hình địa chỉ gửi' });
    expect(canSend(checks)).toBe(false);
    expect(checks[0]).toMatchObject({ key: 'mail', label: 'Chưa cấu hình địa chỉ gửi' });
    expect(campaignChecks({ ...base, mailProblem: null }).some((c) => c.key === 'mail')).toBe(false);
  });
  it('warns of empty cells only for the columns the mail uses, without blocking', () => {
    const checks = campaignChecks({ ...base, blankCounts: { Tên: 3, Đội: 9 } });
    expect(canSend(checks)).toBe(true);
    const blanks = checks.filter((c) => c.key === 'blanks');
    expect(blanks).toHaveLength(1);
    expect(blanks[0]!.label).toContain('3 người');
    expect(blanks[0]!.label).toContain('{{Tên}}');
  });
  it('has no variable check when the mail uses none', () => {
    expect(campaignChecks({ ...base, used: [] }).some((c) => c.key === 'variables')).toBe(false);
  });
});

describe('advice on an HTML mail (Plan AY)', () => {
  it('warns of size, a style block and http pictures, never blocking', () => {
    const big = `<p>${'x'.repeat(103_000)}</p><style>p{}</style><img src="http://a.test/x.png">`;
    const checks = campaignChecks({ ...base, body: big, format: 'html' });
    expect(checks.filter((c) => ['size', 'style', 'images'].includes(c.key)).map((c) => c.key)).toEqual(['size', 'style', 'images']);
    expect(canSend(checks)).toBe(true);
  });
  it('says nothing of a tidy one, nor of a Markdown mail', () => {
    expect(htmlAdvice('<table><tr><td style="color:red"><img src="https://a.test/x.png"></td></tr></table>')).toEqual([]);
    expect(campaignChecks({ ...base, body: '<style>p{}</style>' }).some((c) => c.key === 'style')).toBe(false);
  });
});
