import type { ActionName, ArgsOf, ResultOf } from '@hbac/contract';

/**
 * The seam between the UI and the Worker API (or the local mock transport).
 *
 * Nothing under features/ or components/ may import a concrete transport — they
 * import `api` from ./client only. This keeps the screens independent of the
 * HTTP transport and lets local UI work use the mock.
 */
export interface Transport {
  readonly name: string;
  call<A extends ActionName>(action: A, args: ArgsOf<A>): Promise<ResultOf<A>>;
}
