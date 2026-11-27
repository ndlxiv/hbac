import { describe, expect, it } from 'vitest';
import { badRequest, fieldError } from '../src/lib/errors';

describe('fieldError (Plan CN 3)', () => {
  it('is a 400 AppError carrying the field and the sentence', () => {
    const e = fieldError('amount', 'Số tiền phải lớn hơn 0.');
    expect(e.status).toBe(400);
    expect(e.code).toBe('Số tiền phải lớn hơn 0.');
    expect(e.field).toBe('amount');
  });
  it('leaves a plain badRequest without a field', () => {
    expect(badRequest('x').field).toBeUndefined();
  });
});
