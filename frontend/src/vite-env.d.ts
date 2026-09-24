/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Deployed Apps Script /exec URL. Falls back to the production URL. */
  readonly VITE_WEB_APP_URL?: string;
  /** '1' forces the in-memory mock backend, for local UI work without network. */
  readonly VITE_USE_MOCK?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/**
 * Present only when the page is served by Apps Script doGet, absent on Vercel.
 * Declared loosely because the google.script.run proxy is dynamic by nature.
 */
declare const google:
  | {
      script?: {
        run?: Record<string, any>;
      };
    }
  | undefined;
