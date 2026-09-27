import { describe, expect, it } from 'vitest';
import { sameName } from '../src/db/names';

describe('sameName: clashes COLLATE NOCASE misses', () => {
  it('treats Vietnamese upper and lower case as the same name', () => {
    expect(sameName('Đội hậu cần', 'đội hậu cần')).toBe(true);
    expect(sameName('Ban Truyền thông gen 1', ' BAN TRUYỀN THÔNG GEN 1 ')).toBe(true);
    expect(sameName('Đọc log', 'đọc LOG')).toBe(true);
  });
  it('keeps names that differ by a diacritic apart', () => {
    expect(sameName('Ban sự kiện', 'Ban sư kiện')).toBe(false);
  });
});
