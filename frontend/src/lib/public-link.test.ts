import { describe, expect, it } from 'vitest';
import { findByRef, linkRetry } from './public-link';

const A = { id: 12, publicId: '3f2b8c1e-5d4a-4b6c-9e8f-0a1b2c3d4e5f', title: 'A' };
const B = { id: 7, publicId: 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d', title: 'B' };
const OLD = { id: 30, title: 'kept before UUIDs' };

describe('findByRef (Plan CK)', () => {
  it('finds a record by its UUID, whatever the case or stray spaces', () => {
    expect(findByRef(A.publicId, [B, A])).toBe(A);
    expect(findByRef(A.publicId.toUpperCase(), [B, A])).toBe(A);
    expect(findByRef(` ${B.publicId} `, [A, B])).toBe(B);
  });

  it('finds a record by its number in an old link, so the address can take its UUID', () => {
    expect(findByRef('12', [B, A])?.publicId).toBe(A.publicId);
  });

  it('never matches a number against a UUID or a UUID against a number', () => {
    expect(findByRef('7', [{ id: 8, publicId: '7' }])).toBeNull();
    expect(findByRef(A.publicId, [{ id: 99, publicId: B.publicId }])).toBeNull();
  });

  it('skips what has no UUID: it cannot give the address its canonical form', () => {
    expect(findByRef('30', [OLD])).toBeNull();
    expect(findByRef('30', [OLD, { id: 30, publicId: B.publicId }])?.publicId).toBe(B.publicId);
  });

  it('holds nothing for an empty, missing, zero, negative or malformed ref', () => {
    for (const ref of [null, undefined, '', '   ', '0', '-12', '12.5', '012', 'khong-phai-ma', 'mine']) {
      expect(findByRef(ref, [A, B]), String(ref)).toBeNull();
    }
  });

  it('holds nothing when the screen holds nothing', () => {
    expect(findByRef(A.publicId, [])).toBeNull();
  });
});

describe('linkRetry (Plan CK)', () => {
  it('never asks again what is an answer: no such link, or a session that is gone', () => {
    for (const code of ['LINK_NOT_FOUND', 'AUTH_EXPIRED', 'AUTH_INVALID', 'ACCOUNT_INACTIVE']) expect(linkRetry(0, new Error(code)), code).toBe(false);
  });
  it('tries a network blip or a 5xx once more, then stops', () => {
    const blip = new Error('Không kết nối được máy chủ (resolvePublicLink).');
    expect(linkRetry(0, blip)).toBe(true);
    expect(linkRetry(1, blip)).toBe(false);
    expect(linkRetry(0, new Error('Máy chủ trả về dữ liệu không hợp lệ (502).'))).toBe(true);
  });
});
