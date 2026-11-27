import type { ErrorCode } from '@hbac/contract';

/**
 * An error whose message is safe to show the user.
 *
 * Only these reach the client. Anything else becomes a generic message and is
 * logged server-side, so internals never leak — same contract as the Apps
 * Script gateway had, but expressed as a type rather than an `instanceof Error
 * && name === 'Error'` check.
 */
export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode | string,
    public readonly status: number = 400,
    /**
     * Extra detail for the audit log only — never sent to the client.
     *
     * Use it for the thing that makes a log line worth reading: the email a
     * failed login was for, the bill a forbidden action targeted. Never put a
     * password, token or other secret here.
     */
    public readonly context?: string,
    /** The input the message is about, named as the client's form knows it (Plan CN 3). */
    public readonly field?: string,
  ) {
    super(code);
    this.name = 'AppError';
  }
}

export const unauthorized = (code: ErrorCode = 'AUTH_INVALID', context?: string) =>
  new AppError(code, 401, context);
export const forbidden = (context?: string) => new AppError('AUTH_FORBIDDEN', 403, context);
export const notFound = (message: string) => new AppError(message, 404);
export const badRequest = (message: string) => new AppError(message, 400);
/** A validation problem about ONE input: the screen outlines that field and writes the sentence under it. */
export const fieldError = (field: string, message: string) => new AppError(message, 400, undefined, field);
export const tooManyRequests = (code: ErrorCode, context?: string) => new AppError(code, 429, context);
