/**
 * Helpers for reading D1 batch results.
 *
 * `db.batch()` returns a positional array, so under noUncheckedIndexedAccess
 * every element is `T | undefined`. These keep that honest at one place instead
 * of scattering non-null assertions through the query code.
 */

export function rows<T>(result: D1Result<T> | undefined): T[] {
  return result?.results ?? [];
}

export function firstRow<T>(result: D1Result<T> | undefined): T | undefined {
  return result?.results?.[0];
}

/** Reads a single aggregate count, defaulting to 0 when the row is absent. */
export function count(result: D1Result<{ n: number }> | undefined): number {
  return Number(firstRow(result)?.n ?? 0);
}
