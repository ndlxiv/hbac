import type { ActionName, ArgsOf, ResultOf } from '@hbac/contract';
import type { Transport } from './transport';
/**
 * Talks to the deployed Apps Script Web App.
 *
 * Two paths, because the app can be served from two places:
 *   - Served BY Apps Script (doGet): `google.script.run` exists, call natively.
 *   - Served from Vercel: POST to the /exec URL.
 *
 * The POST deliberately sends `Content-Type: text/plain`. Anything else makes
 * the browser fire a CORS preflight, and Apps Script cannot answer OPTIONS —
 * the request would fail before doPost ever runs. Do not "fix" this to
 * application/json.
 */
export declare class GasTransport implements Transport {
    private readonly webAppUrl;
    readonly name = "apps-script";
    constructor(webAppUrl: string);
    call<A extends ActionName>(action: A, args: ArgsOf<A>): Promise<ResultOf<A>>;
    private post;
}
//# sourceMappingURL=gas-transport.d.ts.map