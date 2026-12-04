/**
 * The contract compiles against plain ES2022 so it cannot lean on a browser or
 * Workers API by accident. URL is the one exception: it exists in both
 * runtimes that import this package. Only the members used here are declared.
 */
declare class URL {
  constructor(input: string, base?: string);
  readonly protocol: string;
  readonly hostname: string;
  readonly origin: string;
  readonly pathname: string;
  readonly searchParams: { get(name: string): string | null };
}
