import { describe, expect, it } from 'vitest';
import { fillRemainder, teamPicks, toggleTeam } from './bill-form';
import { clearDraft, pickDraft, readDraft, readDraftAt, writeDraft, type BillDraft } from './bill-draft';
import { nextStep, prevStep, reachableStep, stepProblem, stepsFor } from './bill-steps';
import type { CreateBillForm } from './schema';

const people = [
  { memberId: '1', fullName: 'Nguyễn Văn An', teamId: 1 },
  { memberId: '2', fullName: 'Lê Minh Cường', teamId: 1 },
  { memberId: '3', fullName: 'Phạm Thu Dung', teamId: 2 },
  { memberId: '4', fullName: 'Hoàng Văn Em', teamId: null },
];
const teams = [
  { id: 2, name: 'Truyền thông', archivedAt: null, sortOrder: 2 },
  { id: 1, name: 'Chuyên môn', archivedAt: null, sortOrder: 1 },
  { id: 3, name: 'Cũ', archivedAt: '2026-01-01T00:00:00+07:00', sortOrder: 0 },
  { id: 4, name: 'Trống', archivedAt: null, sortOrder: 3 },
];

describe('Cả ban', () => {
  it('lists Ban in use that have someone to pick, in their order, their people by given name', () => {
    expect(teamPicks(people, teams, [])).toEqual([
      { id: 1, name: 'Chuyên môn', ids: ['1', '2'], all: false },
      { id: 2, name: 'Truyền thông', ids: ['3'], all: false },
    ]);
  });

  it('adds a Ban after those on the bill, never twice, and takes it off when all were on', () => {
    const cm = teamPicks(people, teams, ['1'])[0]!;
    const added = toggleTeam(['4', '1'], cm);
    expect(added).toEqual(['4', '1', '2']);
    const full = teamPicks(people, teams, added)[0]!;
    expect(full.all).toBe(true);
    expect(toggleTeam(added, full)).toEqual(['4']);
  });
});

describe('Chia nốt', () => {
  it('shares what is left among those without an amount, to the đồng', () => {
    expect(fillRemainder(100_000, ['1', '2', '3'], { 1: 40_000 })).toEqual({ 1: 40_000, 2: 30_000, 3: 30_000 });
    expect(fillRemainder(100_001, ['1', '2', '3'], { 1: 1 })).toEqual({ 1: 1, 2: 50_000, 3: 50_000 });
    expect(fillRemainder(10, ['1', '2', '3'], {})).toEqual({ 1: 4, 2: 3, 3: 3 });
  });

  it('changes nothing when nothing is left or everyone has an amount', () => {
    const full = { 1: 50_000, 2: 50_000 };
    expect(fillRemainder(100_000, ['1', '2'], full)).toBe(full);
    const over = { 1: 80_000, 2: 0 };
    expect(fillRemainder(50_000, ['1', '2'], over)).toBe(over);
  });
});

const form = (over: Partial<CreateBillForm> = {}): CreateBillForm => ({
  kind: 'split', description: 'Tiền sân', totalAmount: '90000', date: '2026-10-02', paidByMemberId: '1',
  selectedMembers: ['1', '2'], splitType: 1, sendEmail: true, customAmounts: {}, ...over,
});

describe('steps (Plan BD: every screen)', () => {
  it('has six steps for a shared bill, five for a reimbursement (no one shares it)', () => {
    expect(stepsFor('split')).toEqual([1, 2, 3, 4, 5, 6]);
    expect(stepsFor('reimburse')).toEqual([1, 2, 3, 5, 6]);
    expect(nextStep(3, 'reimburse')).toBe(5);
    expect(nextStep(3, 'split')).toBe(4);
    expect(prevStep(5, 'reimburse')).toBe(3);
    expect(prevStep(1, 'split')).toBeNull();
    expect(nextStep(6, 'split')).toBeNull();
  });

  it('checks only what each step holds', () => {
    expect(stepProblem(1, form({ totalAmount: '' }))).toBeNull();
    expect(stepProblem(2, form({ description: ' ' }))).toBe('Nhập nội dung chi');
    expect(stepProblem(2, form({ totalAmount: '0' }))).toBe('Nhập số tiền');
    expect(stepProblem(2, form({ selectedMembers: [] }))).toBeNull();
    expect(stepProblem(3, form({ paidByMemberId: '' }))).toBe('Chọn người ứng tiền');
    expect(stepProblem(4, form({ selectedMembers: [] }))).toBe('Chọn người chia');
    expect(stepProblem(4, form({ splitType: 2, customAmounts: { 1: '10000' } }))).toMatch(/^Tổng chia/);
    expect(stepProblem(5, form({ selectedMembers: [] }))).toBeNull();
    expect(stepProblem(6, form())).toBeNull();
  });

  it('never opens a step whose earlier ones are not ready', () => {
    expect(reachableStep(6, form())).toBe(6);
    expect(reachableStep(6, form({ selectedMembers: [] }))).toBe(4);
    expect(reachableStep(4, form({ paidByMemberId: '' }))).toBe(3);
    expect(reachableStep(3, form({ totalAmount: '' }))).toBe(2);
    expect(reachableStep(5, form({ kind: 'reimburse', selectedMembers: [] }))).toBe(5);
    expect(reachableStep(4, form({ kind: 'reimburse' }))).toBe(3);
    expect(reachableStep(9, form())).toBe(6);
    expect(reachableStep(0, form())).toBe(1);
  });
});

describe('the bill being written', () => {
  const memory = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
  };
  const draft: BillDraft = { kind: 'split', desc: 'Tiền sân', amount: 90_000, date: '2026-10-02', payer: '1', selected: ['1', '2'], mode: 2, custom: { 1: 40_000 }, tag: '', sendEmail: true, step: 4 };

  it('comes back as it was, per member', () => {
    const s = memory();
    writeDraft(s, '7', draft);
    expect(readDraft(s, '7')).toEqual(draft);
    expect(readDraft(s, '8')).toBeNull();
    clearDraft(s, '7');
    expect(readDraft(s, '7')).toBeNull();
  });

  it('remembers the step it was on, and an old copy without one opens on step 1', () => {
    const s = memory();
    writeDraft(s, '7', { ...draft, step: 5 });
    expect(readDraft(s, '7')?.step).toBe(5);
    s.setItem('hbac:bill-draft:7', JSON.stringify({ ...draft, step: undefined }));
    expect(readDraft(s, '7')?.step).toBe(1);
    s.setItem('hbac:bill-draft:7', JSON.stringify({ ...draft, step: 9 }));
    expect(readDraft(s, '7')).toBeNull();
  });

  it('keeps a draft that has only the people picked', () => {
    const s = memory();
    const onlyPeople = { ...draft, desc: '', amount: 0, selected: ['3', '1'], custom: {}, step: 2 };
    writeDraft(s, '7', onlyPeople);
    expect(readDraft(s, '7')).toEqual(onlyPeople);
  });

  it('continues from the later of the tab\x27s copy and the account\x27s', () => {
    const server = (savedAt: string, d: BillDraft = draft) => ({ data: d, savedAt });
    const empty: BillDraft = { ...draft, desc: '', amount: 0, selected: [] };
    expect(pickDraft({ draft: null, at: 0 }, null)).toBe('none');
    expect(pickDraft({ draft: null, at: 0 }, server('2026-10-27T10:00:00+07:00'))).toBe('server');
    expect(pickDraft({ draft: draft, at: 1 }, null)).toBe('local');
    const at = Date.parse('2026-10-27T10:00:00+07:00');
    expect(pickDraft({ draft, at: at + 1000 }, server('2026-10-27T10:00:00+07:00'))).toBe('local');
    expect(pickDraft({ draft, at: at - 1000 }, server('2026-10-27T10:00:00+07:00'))).toBe('server');
    expect(pickDraft({ draft, at }, server('2026-10-27T10:00:00+07:00'))).toBe('server');
    // An emptied copy is nothing: the other one wins.
    expect(pickDraft({ draft: empty, at: at + 5000 }, server('2026-10-27T10:00:00+07:00'))).toBe('server');
    expect(pickDraft({ draft: empty, at: 1 }, server('2026-10-27T10:00:00+07:00', empty))).toBe('none');
  });

  it('reads when the tab wrote its copy', () => {
    const s = memory();
    expect(readDraftAt(s, '7')).toBe(0);
    writeDraft(s, '7', draft);
    expect(readDraftAt(s, '7')).toBeGreaterThan(0);
    expect(readDraftAt(null, '7')).toBe(0);
  });

  it('keeps nothing for an empty form, and refuses what is not a draft', () => {
    const s = memory();
    writeDraft(s, '7', { ...draft, amount: 0, desc: '', selected: [] });
    expect(s.m.size).toBe(0);
    s.setItem('hbac:bill-draft:7', JSON.stringify({ ...draft, amount: -5 }));
    expect(readDraft(s, '7')).toBeNull();
    s.setItem('hbac:bill-draft:7', '{oops');
    expect(readDraft(s, '7')).toBeNull();
    expect(readDraft(null, '7')).toBeNull();
  });
});
