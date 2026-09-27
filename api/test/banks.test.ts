import { ACTIONS } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { sanitizeBank, sanitizeMemberBank } from '../src/domain/banks';

describe('sanitizeBank', () => {
  it('upper-cases the code, tidies the name, keeps an optional 6-digit BIN', () => {
    expect(sanitizeBank({ code: ' vcb ', name: '  Vietcombank   (Ngoại thương) ', vietqrId: '970436' })).toEqual({
      code: 'VCB', name: 'Vietcombank (Ngoại thương)', vietqrId: '970436',
    });
    expect(sanitizeBank({ code: 'MB', name: 'MB Bank' }).vietqrId).toBe('');
  });

  it.each([
    [{ code: 'V', name: 'x' }, 'Mã ngân hàng'],
    [{ code: 'VC B', name: 'x' }, 'Mã ngân hàng'],
    [{ code: 'VCB-1', name: 'x' }, 'Mã ngân hàng'],
    [{ code: 'A'.repeat(21), name: 'x' }, 'Mã ngân hàng'],
    [{ code: 'VCB', name: ' ' }, 'Thiếu tên'],
    [{ code: 'VCB', name: 'x'.repeat(101) }, 'tối đa 100'],
    [{ code: 'VCB', name: 'x', vietqrId: '97043' }, 'BIN'],
    [{ code: 'VCB', name: 'x', vietqrId: 'abcdef' }, 'BIN'],
  ])('refuses %j', (input, message) => {
    expect(() => sanitizeBank(input)).toThrow(message);
  });
});

describe('sanitizeMemberBank: the account every transfer QR is built from', () => {
  it('drops spaces and dashes, upper-cases, and lets all-empty clear the account', () => {
    expect(sanitizeMemberBank({ bankCode: 'vcb', bankNumber: ' 0123 456-789 ', bankOwner: ' NGUYEN  VAN AN ' })).toEqual({
      bankCode: 'VCB', bankNumber: '0123456789', bankOwner: 'NGUYEN VAN AN',
    });
    expect(sanitizeMemberBank({ bankCode: 'MB', bankNumber: 'hbacclub', bankOwner: 'HBAC' }).bankNumber).toBe('HBACCLUB');
    expect(sanitizeMemberBank({ bankCode: '', bankNumber: '', bankOwner: '' })).toEqual({ bankCode: '', bankNumber: '', bankOwner: '' });
  });

  it.each([
    [{ bankCode: 'VCB', bankNumber: '12ab<script>', bankOwner: 'X' }, 'Số tài khoản'],
    [{ bankCode: 'VCB', bankNumber: '123', bankOwner: 'X' }, 'Số tài khoản'],
    [{ bankCode: 'VCB', bankNumber: '0123456789/', bankOwner: 'X' }, 'Số tài khoản'],
    [{ bankCode: '', bankNumber: '0123456789', bankOwner: 'X' }, 'Chọn ngân hàng'],
    [{ bankCode: 'VCB', bankNumber: '0123456789', bankOwner: ' ' }, 'chủ tài khoản'],
    [{ bankCode: 'VCB', bankNumber: '0123456789', bankOwner: '<b>X</b>' }, 'chủ tài khoản'],
  ])('refuses %j', (input, message) => {
    expect(() => sanitizeMemberBank(input)).toThrow(message);
  });
});

describe('bank admin actions', () => {
  it('are all behind settings.manage, and keyed by code in the path', () => {
    for (const a of ['listBanksAdmin', 'createBank', 'updateBank', 'deleteBank'] as const) expect(ACTIONS[a].auth).toBe('settings.manage');
    expect(ACTIONS.updateBank.path).toBe('/banks/:code');
    expect(ACTIONS.deleteBank.method).toBe('DELETE');
  });
});
