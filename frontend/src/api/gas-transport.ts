import type { ActionName, ApiResponse, ArgsOf, ResultOf } from '@hbac/contract';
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
export class GasTransport implements Transport {
  readonly name = 'apps-script';

  constructor(private readonly webAppUrl: string) {
    if (!webAppUrl) {
      throw new Error(
        'VITE_WEB_APP_URL is empty. Set it, or set VITE_USE_MOCK=1 to work offline.',
      );
    }
  }

  call<A extends ActionName>(action: A, args: ArgsOf<A>): Promise<ResultOf<A>> {
    const native = typeof google !== 'undefined' ? google?.script?.run : undefined;
    if (native) {
      return new Promise<ResultOf<A>>((resolve, reject) => {
        native
          .withSuccessHandler(resolve)
          .withFailureHandler(reject)
          [action](...args);
      });
    }
    return this.post(action, args);
  }

  private async post<A extends ActionName>(action: A, args: ArgsOf<A>): Promise<ResultOf<A>> {
    let res: Response;
    try {
      res = await fetch(this.webAppUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, args }),
        redirect: 'follow',
      });
    } catch (cause) {
      // Network-level failure: offline, DNS, or Apps Script down. Distinguish it
      // from a business error so the UI can say "check your connection".
      throw new Error(`Không kết nối được máy chủ (${action}).`, { cause });
    }

    const payload = (await res.json()) as ApiResponse<ResultOf<A>>;
    if (!payload.success) {
      throw new Error(payload.error || 'Lỗi gọi API từ Google Apps Script');
    }
    return payload.data;
  }
}
