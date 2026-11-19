import { describe, expect, it } from 'vitest';
import { CAMPAIGN_STEPS, currentStep, reachable, stepFromParam, stepProblem, type StepInput } from './campaign-steps';

const empty: StepInput = { name: 'Đợt mới', total: 0, subject: '', body: '<p>x</p>', missing: [] };
const ready: StepInput = { name: 'Đợt mới', total: 12, subject: 'Chào {{Họ tên}}', body: '<p>x</p>', missing: [] };

describe('a campaign one step at a time (Plan CE C)', () => {
  it('has five steps, in the order one works', () => {
    expect(CAMPAIGN_STEPS.map((s) => s.label)).toEqual(['Mẫu', 'Người nhận', 'Nội dung', 'Xem lại', 'Gửi']);
  });

  it('says why one cannot go on from a step', () => {
    expect(stepProblem(1, { ...empty, name: ' ' })).toBe('Đặt tên cho đợt gửi để đi tiếp');
    expect(stepProblem(2, empty)).toBe('Nạp danh sách người nhận để đi tiếp');
    expect(stepProblem(3, { ...ready, subject: '' })).toBe('Viết tiêu đề mail để đi tiếp');
    expect(stepProblem(3, { ...ready, body: ' ' })).toBe('Viết nội dung mail để đi tiếp');
    expect(stepProblem(3, { ...ready, missing: ['Lớp'] })).toContain('{{Lớp}}');
    for (const n of [1, 2, 3, 4, 5]) expect(stepProblem(n, ready)).toBeNull();
  });

  it('never shows a step whose earlier ones are not done', () => {
    expect(reachable(2, empty)).toBe(true);
    expect(reachable(3, empty)).toBe(false);
    expect(reachable(5, { ...ready, subject: '' })).toBe(false);
    expect(reachable(5, ready)).toBe(true);
    expect(reachable(0, ready)).toBe(false);
    expect(reachable(6, ready)).toBe(false);
  });

  it('opens where the work is: the step asked if it may be shown, else the first not done, else Xem lại', () => {
    expect(currentStep(null, empty)).toBe(2);
    expect(currentStep(5, empty)).toBe(2);
    expect(currentStep(null, { ...ready, subject: '' })).toBe(3);
    expect(currentStep(null, ready)).toBe(4);
    expect(currentStep(1, ready)).toBe(1);
    expect(currentStep(5, ready)).toBe(5);
  });

  it('reads the step from the address and nothing else', () => {
    expect(stepFromParam('3')).toBe(3);
    expect(stepFromParam(null)).toBeNull();
    expect(stepFromParam('9')).toBeNull();
    expect(stepFromParam('2x')).toBeNull();
  });
});
