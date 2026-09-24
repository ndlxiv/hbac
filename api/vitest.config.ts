import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The crypto and pure-logic tests run on Node's Web Crypto, which matches
    // the Workers runtime closely enough for these units. Anything needing a
    // real D1 or KV binding is covered by the wrangler dev smoke instead.
    environment: 'node',
    include: ['test/**/*.test.ts'],
  },
});
