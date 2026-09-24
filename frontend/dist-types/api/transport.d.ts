import type { ActionName, ArgsOf, ResultOf } from '@hbac/contract';
/**
 * The seam between the UI and whatever is storing the data.
 *
 * Nothing under features/ or components/ may import a concrete transport — they
 * import `api` from ./client only. That is what makes replacing Google Apps
 * Script with a real backend later a one-line change in main.tsx rather than a
 * rewrite of every screen.
 */
export interface Transport {
    readonly name: string;
    call<A extends ActionName>(action: A, args: ArgsOf<A>): Promise<ResultOf<A>>;
}
//# sourceMappingURL=transport.d.ts.map