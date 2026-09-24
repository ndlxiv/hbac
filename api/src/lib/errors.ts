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
  ) {
    super(code);
    this.name = 'AppError';
  }
}

export const unauthorized = (code: ErrorCode = 'AUTH_INVALID') => new AppError(code, 401);
export const forbidden = () => new AppError('AUTH_FORBIDDEN', 403);
export const notFound = (message: string) => new AppError(message, 404);
export const badRequest = (message: string) => new AppError(message, 400);
export const tooManyRequests = (code: ErrorCode) => new AppError(code, 429);
