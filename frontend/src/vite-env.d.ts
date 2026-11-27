/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** '1' forces the in-memory mock backend, for local UI work without network. */
  readonly VITE_USE_MOCK?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
