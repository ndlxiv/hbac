import type { ActionName, ArgsOf, ResultOf } from '@hbac/contract';
import type { Transport } from './transport';
export declare class MockTransport implements Transport {
    private readonly latencyMs;
    readonly name = "mock";
    constructor(latencyMs?: number);
    call<A extends ActionName>(action: A, args: ArgsOf<A>): Promise<ResultOf<A>>;
}
//# sourceMappingURL=mock-transport.d.ts.map