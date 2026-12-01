import { MAILABLE_KINDS } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { kindRow } from './mail-kinds';

describe('a mailed kind as a row of Cài đặt (Plan DN)', () => {
  it('puts who gets it under its name', () => {
    expect(kindRow('Khoản chờ duyệt (gửi người duyệt)')).toEqual({ title: 'Khoản chờ duyệt', hint: 'Gửi người duyệt.' });
  });

  it('leaves a name without a who alone', () => {
    expect(kindRow('Được giao việc')).toEqual({ title: 'Được giao việc' });
  });

  it('gives every kind a name', () => {
    for (const v of Object.values(MAILABLE_KINDS)) expect(kindRow(v!.label).title.length).toBeGreaterThan(0);
  });
});
