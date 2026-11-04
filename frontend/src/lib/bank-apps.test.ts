import { describe, expect, it } from 'vitest';
import { appOfBank, appsInOrder, BANK_APPS, bankAppLink, preferredApp, qrImageForCanvas, vietQrCode } from './bank-apps';

const transfer = { bankCode: 'MB', bankNumber: '0123456789', bankOwner: 'NGUYEN VAN A', amount: 140000, content: 'HBAC 93' };

describe('opening a bank app with a transfer', () => {
  it('writes VietQR’s link with every field', () => {
    const u = new URL(bankAppLink('mb', transfer, 'https://hbac.io.vn/portal'));
    expect(`${u.origin}${u.pathname}`).toBe('https://dl.vietqr.io/pay');
    expect(Object.fromEntries(u.searchParams)).toEqual({
      app: 'mb',
      ba: '0123456789@mb',
      am: '140000',
      tn: 'HBAC 93',
      bn: 'NGUYEN VAN A',
      url: 'https://hbac.io.vn/portal',
    });
  });

  it('never sends a fraction of a dong or a negative amount', () => {
    expect(new URL(bankAppLink('mb', { ...transfer, amount: 99.6 }, 'x:')).searchParams.get('am')).toBe('100');
    expect(new URL(bankAppLink('mb', { ...transfer, amount: -5 }, 'x:')).searchParams.get('am')).toBe('0');
  });

  it('leaves the name out when there is none', () => {
    expect(new URL(bankAppLink('mb', { ...transfer, bankOwner: '' }, 'x:')).searchParams.has('bn')).toBe(false);
  });

  it('uses VietQR’s name where ours differs', () => {
    expect(vietQrCode('VTB')).toBe('icb');
    expect(vietQrCode('AGB')).toBe('vba');
    expect(vietQrCode('VCB')).toBe('vcb');
    expect(new URL(bankAppLink('icb', { ...transfer, bankCode: 'VTB' }, 'x:')).searchParams.get('ba')).toBe('0123456789@icb');
  });

  it('finds the app of the banks the club lists, MSB having none', () => {
    for (const code of ['ACB', 'AGB', 'BIDV', 'HDB', 'MB', 'OCB', 'SCB', 'SEAB', 'SHB', 'TCB', 'TPB', 'VCB', 'VIB', 'VPB', 'VTB']) {
      expect(appOfBank(code), code).toBeDefined();
    }
    expect(appOfBank('MSB')).toBeUndefined();
    expect(appOfBank(null)).toBeUndefined();
  });
});

describe('which app comes first', () => {
  it('is the one used last, then the member’s own bank', () => {
    expect(preferredApp('tcb', 'MB')?.id).toBe('tcb');
    expect(preferredApp(null, 'MB')?.id).toBe('mb');
    expect(preferredApp('gone', 'VTB')?.id).toBe('icb');
    expect(preferredApp(null, null)).toBeUndefined();
  });

  it('heads the list, each app once', () => {
    const list = appsInOrder(appOfBank('TCB'));
    expect(list[0]!.id).toBe('tcb');
    expect(list).toHaveLength(BANK_APPS.length);
    expect(new Set(list.map((a) => a.id)).size).toBe(BANK_APPS.length);
    expect(appsInOrder(undefined)).toBe(BANK_APPS);
  });
});

it('asks for the picture a canvas may read', () => {
  expect(qrImageForCanvas('https://img.vietqr.io/image/MB-1-compact2.png?amount=1')).toBe('https://img.vietqr.io/image/MB-1-compact2.svg?amount=1');
});
