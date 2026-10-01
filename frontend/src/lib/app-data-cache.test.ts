import { describe, expect, it } from 'vitest';
import { parseCachedAppData } from './app-data-cache';

const data = { members: [], banks: [], config: {} };

describe('parseCachedAppData', () => {
  it('gives back the copy made for this member, with its date', () => {
    expect(parseCachedAppData(JSON.stringify({ data, at: 123, memberId: '7' }), '7')).toEqual({ data, at: 123, memberId: '7' });
  });
  it("never shows one member's copy to another, or to nobody", () => {
    expect(parseCachedAppData(JSON.stringify({ data, at: 123, memberId: '7' }), '8')).toBeNull();
    expect(parseCachedAppData(JSON.stringify({ data, at: 123, memberId: '7' }), '')).toBeNull();
  });
  it('treats an old undated copy, or a broken one, as nothing', () => {
    expect(parseCachedAppData(JSON.stringify(data), '7')).toBeNull();
    expect(parseCachedAppData('{oops', '7')).toBeNull();
    expect(parseCachedAppData(JSON.stringify({ data: { members: 'x' }, at: 1, memberId: '7' }), '7')).toBeNull();
    expect(parseCachedAppData(null, '7')).toBeNull();
  });
});
