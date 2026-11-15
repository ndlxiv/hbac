export { getApi, installApi, createApi, type Api } from './client';
export type { Transport } from './transport';
export { HttpTransport } from './http-transport';
// The mock transport is not here: main.tsx loads it by itself, only with VITE_USE_MOCK=1, so its
// fixtures never ride in the bundle every visitor downloads.
