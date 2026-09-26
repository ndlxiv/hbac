import { ACTIONS } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { sanitizeBank } from '../src/domain/banks';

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

describe('bank admin actions', () => {
  it('are all behind settings.manage, and keyed by code in the path', () => {
    for (const a of ['listBanksAdmin', 'createBank', 'updateBank', 'deleteBank'] as const) expect(ACTIONS[a].auth).toBe('settings.manage');
    expect(ACTIONS.updateBank.path).toBe('/banks/:code');
    expect(ACTIONS.deleteBank.method).toBe('DELETE');
  });
});
