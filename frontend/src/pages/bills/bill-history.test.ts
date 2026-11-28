import type { BillTimelineEntry } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { historyDays } from './bill-history';

const at = (d: string, t?: string) => (t ? `${d}T${t}:00+07:00` : d);

describe('the khoản history as read (Plan CP 1)', () => {
  const entries: BillTimelineEntry[] = [
    { kind: 'created', at: at('2026-11-20', '09:00'), byName: 'An' },
    { kind: 'approved', at: at('2026-11-20', '09:30'), byName: 'Thủ quỹ' },
    { kind: 'claimed', at: at('2026-11-27', '20:01'), subjectName: 'Bình' },
    { kind: 'claimed', at: at('2026-11-27', '20:05'), subjectName: 'Cúc' },
    { kind: 'claimed', at: at('2026-11-27', '21:00'), subjectName: 'Dũng' },
    { kind: 'confirmed', at: at('2026-11-28', '08:00'), byName: 'An', subjectName: 'Bình' },
    { kind: 'confirmed', at: at('2026-11-28', '08:01'), byName: 'An', subjectName: 'Cúc' },
    { kind: 'revoked', at: at('2026-11-28', '09:00'), byName: 'An', subjectName: 'Cúc', note: 'Bấm nhầm' },
  ];
  const days = historyDays(entries, '2026-11-28');

  it('puts the newest first, under Hôm nay, Hôm qua and a date', () => {
    expect(days.map((d) => d.label)).toEqual(['Hôm nay', 'Hôm qua', '20/11']);
    expect(days[0]!.lines[0]).toMatchObject({ kind: 'revoked', tone: 'bad', who: ['An'], whom: ['Cúc'], note: 'Bấm nhầm', time: '09:00' });
  });

  it('merges the same step by the same person on the same day into one line', () => {
    expect(days[0]!.lines[1]).toMatchObject({ kind: 'confirmed', tone: 'good', who: ['An'], whom: ['Cúc', 'Bình'], time: '08:01' });
    expect(days[1]!.lines).toHaveLength(1);
    expect(days[1]!.lines[0]).toMatchObject({ kind: 'claimed', tone: 'warn', who: ['Dũng', 'Cúc', 'Bình'], verb: 'báo đã thanh toán', time: '21:00' });
  });

  it('never merges across a reason, another person or another day', () => {
    expect(days[2]!.lines.map((l) => l.kind)).toEqual(['approved', 'created']);
    const two = historyDays([
      { kind: 'confirmed', at: at('2026-11-28', '08:00'), byName: 'An', subjectName: 'Bình' },
      { kind: 'confirmed', at: at('2026-11-28', '08:01'), byName: 'Thủ quỹ', subjectName: 'Cúc' },
    ], '2026-11-28');
    expect(two[0]!.lines).toHaveLength(2);
  });

  it('says a step with nobody named in words of its own, and a day-only step has no time', () => {
    const [d] = historyDays([{ kind: 'confirmed', at: '2026-11-28', day: true, subjectName: 'Bình' }, { kind: 'approved', at: at('2026-11-28', '07:00') }], '2026-11-28');
    expect(d!.lines[0]).toMatchObject({ kind: 'approved', who: [], verb: 'Khoản được duyệt' });
    expect(d!.lines[1]).toMatchObject({ who: [], verb: 'Đã xác nhận tiền của', whom: ['Bình'], time: null });
  });

  it('writes a date of another year in full', () => {
    expect(historyDays([{ kind: 'created', at: at('2025-12-30', '10:00'), byName: 'An' }], '2026-11-28')[0]!.label).toBe('30/12/2025');
  });
});
