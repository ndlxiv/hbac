import { describe, expect, it } from 'vitest';
import { ApiError } from '@hbac/contract';
import { errorId, fieldId, placeProblem, problemOf } from './field-errors';

describe('field errors', () => {
  it('reads the field and the sentence from a thrown error', () => {
    expect(problemOf(new ApiError('Số tiền phải lớn hơn 0.', 'amount'))).toEqual({ field: 'amount', message: 'Số tiền phải lớn hơn 0.' });
    expect(problemOf(new Error('Lỗi chung.')).field).toBeNull();
  });
  it('writes under the field only when it is on screen', () => {
    const p = { field: 'amount', message: 'x' };
    expect(placeProblem(p, () => true).field).toBe('amount');
    expect(placeProblem(p, () => false).field).toBeNull();
    expect(placeProblem({ field: null, message: 'x' }, () => true).field).toBeNull();
  });
  it('builds ids', () => {
    expect(fieldId('a', 'b')).toBe('a-b');
    expect(errorId('a', 'b')).toBe('a-b-error');
  });
});
