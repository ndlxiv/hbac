import { type ActionName, type ArgsOf, type ResultOf } from '@hbac/contract';
import type { Transport } from './transport';
/**
 * A typed method per action, generated from the contract.
 *
 * Calling an action that does not exist, or passing the wrong number or type of
 * arguments, is now a compile error rather than a runtime "Hành động không hợp
 * lệ" from the server.
 */
export type Api = {
    [A in ActionName]: (...args: ArgsOf<A>) => Promise<ResultOf<A>>;
};
export declare function createApi(transport: Transport): Api;
export declare function installApi(transport: Transport): Api;
export declare function getApi(): Api;
//# sourceMappingURL=client.d.ts.map