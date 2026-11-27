import { describe, expect, it } from 'vitest';
import { badRequest, fieldError } from '../src/lib/errors';
import { sanitizeEvent } from '../src/domain/checkin';
import { sanitizeBillBasics } from '../src/domain/bills';
import { sanitizeMemberBank } from '../src/domain/banks';
import { sanitizeTask } from '../src/domain/task-rules';

const fieldOfThrown = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return (e as { field?: string }).field;
  }
  return 'no error';
};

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
  it('names the input in the validations of the forms', () => {
    expect(fieldOfThrown(() => sanitizeEvent({ title: '', startsAt: '2026-01-01T10:00:00' }))).toBe('title');
    expect(fieldOfThrown(() => sanitizeBillBasics('', '2026-01-01'))).toBe('description');
    expect(fieldOfThrown(() => sanitizeBillBasics('x', '2026-02-31'))).toBe('date');
    expect(fieldOfThrown(() => sanitizeMemberBank({ bankCode: 'VCB', bankNumber: '1', bankOwner: 'A' }))).toBe('bankNumber');
    expect(fieldOfThrown(() => sanitizeTask({ title: '', assigneeIds: [] }))).toBe('title');
  });
});
