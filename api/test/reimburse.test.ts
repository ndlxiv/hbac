import { readFileSync } from 'node:fs';
import { MEDIA_KEY_PATTERN, type Me } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { ownReimbursementProblem, sniffReceipt } from '../src/domain/reimburse';

const bytes = (...xs: Array<number | string>) =>
  new Uint8Array(xs.flatMap((x) => (typeof x === 'string' ? [...x].map((c) => c.charCodeAt(0)) : [x])).concat(new Array(16).fill(0)));

describe('receipts: what is accepted', () => {
  it('takes images and PDFs, decided from the bytes', () => {
    expect(sniffReceipt(bytes(0xff, 0xd8, 0xff))?.mime).toBe('image/jpeg');
    expect(sniffReceipt(bytes('%PDF-1.7'))?.mime).toBe('application/pdf');
  });
  it('refuses anything else, SVG and HTML included', () => {
    expect(sniffReceipt(bytes('<svg xmlns="http://www.w3.org/2000/svg">'))).toBeNull();
    expect(sniffReceipt(bytes('<!DOCTYPE html>'))).toBeNull();
    expect(sniffReceipt(bytes('PK', 3, 4))).toBeNull(); // .docx / .zip
  });
});

describe('receipts are private', () => {
  it('the public media route can never serve a receipt key', () => {
    expect(MEDIA_KEY_PATTERN.test('receipt/0123456789abcdef0123456789abcdef.jpg')).toBe(false);
    expect(MEDIA_KEY_PATTERN.test('receipt/0123456789abcdef0123456789abcdef.pdf')).toBe(false);
  });
  it('are stored under receipt/ with no public caching, and read only after the per-bill check', () => {
    const src = readFileSync(new URL('../src/domain/reimburse.ts', import.meta.url), 'utf8');
    expect(src).toContain('`receipt/${');
    expect(src).toContain("cacheControl: 'private, no-store'");
    const get = src.slice(src.indexOf('export async function getBillAttachment'), src.indexOf('export async function deleteBillAttachment'));
    expect(get.indexOf('maySee(env, me, bill)')).toBeLessThan(get.indexOf('env.MEDIA.get'));
  });
});

describe('nobody approves or pays back their own reimbursement', () => {
  const me = (id: string, system = false) => ({ memberId: id, roles: system ? [{ id: 1, name: 'Quản trị viên', isSystem: true }] : [] }) as unknown as Me;
  const own = { kind: 'reimburse' as const, created_by: 5, paid_by_member_id: 5 };

  it('refuses the requester, lets anyone else through', () => {
    expect(ownReimbursementProblem(me('5'), own)).toContain('người khác');
    expect(ownReimbursementProblem(me('7'), own)).toBeNull();
    expect(ownReimbursementProblem(me('5'), { ...own, created_by: 7 })).not.toBeNull(); // the payer, created by someone else
  });
  it('lets the system role through (a club whose only approver spent the money)', () => {
    expect(ownReimbursementProblem(me('5', true), own)).toBeNull();
  });
  it('does not apply to ordinary bills', () => {
    expect(ownReimbursementProblem(me('5'), { ...own, kind: 'split' })).toBeNull();
  });
  it('is checked when approving and when paying back, and a reimbursement never skips the queue', () => {
    const approvals = readFileSync(new URL('../src/domain/approvals.ts', import.meta.url), 'utf8');
    const approve = approvals.slice(approvals.indexOf('export async function approveBill'), approvals.indexOf('export async function rejectBill'));
    expect(approve).toContain('ownReimbursementProblem(actor, bill)');
    const reimburse = readFileSync(new URL('../src/domain/reimburse.ts', import.meta.url), 'utf8');
    expect(reimburse.slice(reimburse.indexOf('export async function markReimbursed'))).toContain('ownReimbursementProblem(me, bill)');
    const bills = readFileSync(new URL('../src/domain/bills.ts', import.meta.url), 'utf8');
    expect(bills).toContain("const status = kind === 'split' && can(actor, 'bills.approve') ? 'OPEN' : 'PENDING_APPROVAL';");
  });
});
