import { describe, expect, it } from 'vitest';
import { sanitizeBillBasics, splitEqually } from '../src/domain/bills';
import { normaliseCoverUrl } from '../src/domain/posts';
import { recentMonths } from '../src/domain/queries';
import { isQuotaExceeded } from '../src/mail/quota';
import { removeVietnamese, transferContent, vietQrUrl } from '../src/lib/qr';
import { escapeHtml } from '../src/mail/templates';

describe('splitEqually', () => {
  it('divides evenly when it divides evenly', () => {
    expect([...splitEqually(90_000, ['1', '2', '3']).values()]).toEqual([30_000, 30_000, 30_000]);
  });

  it('never loses the remainder', () => {
    // The old implementation floored each share, so 100000/3 produced
    // 33333 x 3 = 99999 and a bill that could not be reconciled.
    const parts = [...splitEqually(100_000, ['1', '2', '3']).values()];
    expect(parts).toEqual([33_334, 33_333, 33_333]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(100_000);
  });

  it.each([
    [1, 3],
    [2, 3],
    [7, 4],
    [999_999, 7],
    [1, 1],
  ])('total %i across %i members always sums back to the total', (total, n) => {
    const ids = Array.from({ length: n }, (_, i) => String(i));
    const parts = [...splitEqually(total, ids).values()];
    expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
    // And no share is more than 1đ away from any other.
    expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1);
  });

  it('returns nothing for an empty member list instead of dividing by zero', () => {
    expect(splitEqually(1000, []).size).toBe(0);
  });
});

describe('isQuotaExceeded', () => {
  it.each([
    'Daily user sending quota exceeded',
    '550 5.4.5 Daily sending limit exceeded',
    'dailyLimitExceeded',
    'HTTP 429 Too Many Requests',
    'Throttling: rate limit reached',
  ])('recognises %j as a quota limit', (msg) => {
    expect(isQuotaExceeded(new Error(msg))).toBe(true);
  });

  it.each(['Connection refused', 'Invalid recipient', 'certificate expired'])(
    'does not mistake %j for a quota limit',
    (msg) => {
      // These mean "skip this address"; a quota error means "stop the batch".
      expect(isQuotaExceeded(new Error(msg))).toBe(false);
    },
  );

  it('walks the cause chain, because providers wrap the real reason', () => {
    const inner = new Error('daily sending quota exceeded');
    const outer = new Error('send failed', { cause: inner });
    expect(isQuotaExceeded(outer)).toBe(true);
  });

  it('survives a cause cycle without hanging', () => {
    const a = new Error('a') as Error & { cause?: unknown };
    const b = new Error('b') as Error & { cause?: unknown };
    a.cause = b;
    b.cause = a;
    expect(isQuotaExceeded(a)).toBe(false);
  });

  it('handles non-Error values', () => {
    expect(isQuotaExceeded('rate limit')).toBe(true);
    expect(isQuotaExceeded(null)).toBe(false);
    expect(isQuotaExceeded(undefined)).toBe(false);
  });
});

describe('transfer memos', () => {
  it('strips diacritics, because bank memos must be ASCII', () => {
    expect(removeVietnamese('Nguyễn Văn An')).toBe('Nguyen Van An');
    expect(removeVietnamese('Đặng Thị Đào')).toBe('Dang Thi Dao');
  });

  it('builds a memo from the club, bill id and last name', () => {
    expect(transferContent('HBAC', 12, 'Nguyễn Văn An')).toBe('HBAC 12 AN');
  });

  it('stays within the length banks accept', () => {
    const memo = transferContent('HBAC', 1, 'A'.repeat(200));
    expect(memo.length).toBeLessThanOrEqual(40);
  });
});

describe('vietQrUrl', () => {
  it('returns empty when the payer has no bank details', () => {
    // The UI then renders the card without a broken image.
    expect(vietQrUrl({ bankCode: '', bankNumber: '', bankOwner: '' }, 1000, 'X')).toBe('');
    expect(vietQrUrl({ bankCode: 'VCB', bankNumber: '', bankOwner: '' }, 1000, 'X')).toBe('');
  });

  it('encodes the amount and memo', () => {
    const url = vietQrUrl({ bankCode: 'VCB', bankNumber: '123', bankOwner: 'NGUYEN AN' }, 50_000, 'HBAC 1 AN');
    expect(url).toContain('/VCB-123-compact2.png');
    expect(url).toContain('amount=50000');
    expect(url).toContain('addInfo=HBAC+1+AN');
  });
});

describe('escapeHtml', () => {
  it('neutralises markup in user-supplied names', () => {
    // Member names come from a roster admins edit; they land in email bodies.
    expect(escapeHtml('<script>alert(1)</script>')).toBe('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(escapeHtml(`" onload="x`)).toBe('&quot; onload=&quot;x');
  });

  it('renders null and undefined as empty', () => {
    expect(escapeHtml(null)).toBe('');
    expect(escapeHtml(undefined)).toBe('');
  });
});

describe('recentMonths', () => {
  it('returns the requested count, oldest first, ending on the current month', () => {
    const months = recentMonths(6, new Date('2026-09-24T00:00:00Z'));
    expect(months).toEqual(['2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09']);
  });

  it('crosses the year boundary correctly', () => {
    // Month arithmetic that just subtracts from getMonth() produces '2026-00'
    // or wraps to the wrong year here.
    expect(recentMonths(4, new Date('2027-02-15T00:00:00Z'))).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
  });

  it('does not skip a month when run on the 31st', () => {
    // Constructing from day-of-month instead of day 1 makes 31 Mar roll
    // "one month back" into 3 Mar, duplicating the month.
    const months = recentMonths(3, new Date('2026-03-31T00:00:00Z'));
    expect(months).toEqual(['2026-01', '2026-02', '2026-03']);
    expect(new Set(months).size).toBe(3);
  });
});

describe('bill status vocabulary', () => {
  it('filters bills by whitelisting statuses, never by blacklisting them', async () => {
    // The cancel path relies on this: because every ledger query says
    // `b.status IN ('OPEN','DONE')`, a cancelled bill drops out of debts,
    // dashboards and the reminder sweep without a single query being edited.
    // A blacklist (`b.status != 'REJECTED'`) would have to be updated in 13
    // places, and the one that got missed would resurrect phantom debt.
    const { readFileSync, readdirSync } = await import('node:fs');
    const offenders: string[] = [];

    for (const root of ['../src/domain/', '../src/']) {
      const dir = new URL(root, import.meta.url);
      for (const f of readdirSync(dir)) {
        if (!f.endsWith('.ts')) continue;
        const src = readFileSync(new URL(f, dir), 'utf8');
        // Only SQL filters on the BILL status, addressed through a table alias.
        if (/\b(b|bills)\.status\s*(!=|<>|NOT\s+IN)/i.test(src)) offenders.push(root + f);
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe('normaliseCoverUrl', () => {
  it('keeps an ordinary https image URL', () => {
    expect(normaliseCoverUrl('https://i.imgur.com/abc.png')).toBe('https://i.imgur.com/abc.png');
  });

  it('treats an empty value as "no cover"', () => {
    expect(normaliseCoverUrl('')).toBeNull();
    expect(normaliseCoverUrl('   ')).toBeNull();
  });

  it('rejects http, which the browser blocks as mixed content', () => {
    // Left alone, this fails silently: the author sees a broken image and no
    // explanation anywhere.
    expect(() => normaliseCoverUrl('http://example.com/a.png')).toThrow(/https:\/\//);
  });

  it('rejects something that is not a URL at all', () => {
    expect(() => normaliseCoverUrl('anh-cua-toi.png')).toThrow(/không hợp lệ/);
  });

  it.each([
    ['https://drive.google.com/file/d/1AbC_dEf/view?usp=sharing', '1AbC_dEf'],
    ['https://drive.google.com/file/d/1AbC_dEf/view', '1AbC_dEf'],
    ['https://drive.google.com/open?id=1AbC_dEf', '1AbC_dEf'],
    ['https://drive.google.com/uc?export=view&id=1AbC_dEf', '1AbC_dEf'],
  ])('rewrites the Drive share link %s to the direct image URL', (input, id) => {
    // The link the share dialog hands you points at an HTML viewer page, so it
    // can never render inside an <img>. Rewriting it is the difference between
    // "works" and "broken picture with no clue why".
    expect(normaliseCoverUrl(input)).toBe(`https://lh3.googleusercontent.com/d/${id}`);
  });

  it('leaves other Google hosts alone', () => {
    const direct = 'https://lh3.googleusercontent.com/d/1AbC_dEf';
    expect(normaliseCoverUrl(direct)).toBe(direct);
  });
});

describe('sanitizeBillBasics: description and date of a bill', () => {
  it('trims and keeps a real calendar date', () => {
    expect(sanitizeBillBasics('  Ăn tối  ', '2026-09-28')).toEqual({ description: 'Ăn tối', date: '2026-09-28' });
  });

  it.each([
    ['', '2026-09-28', 'Thiếu nội dung'],
    ['x'.repeat(501), '2026-09-28', 'tối đa 500'],
    ['Ăn', '', 'Thiếu ngày'],
    ['Ăn', '2026-02-30', 'Ngày không hợp lệ'],
    ['Ăn', '28/09/2026', 'Ngày không hợp lệ'],
    ['Ăn', '<script>', 'Ngày không hợp lệ'],
  ])('refuses %j / %j', (d, date, msg) => {
    expect(() => sanitizeBillBasics(d, date)).toThrow(msg);
  });
});
