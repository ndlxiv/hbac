// One lint for the whole repo (Plan CC). TypeScript already refuses unused code and wrong types
// (tsconfig.base.json); this adds what the compiler cannot see: the rules of hooks, and the usual
// mistakes typescript-eslint knows. `npm run lint`, and in CI.
import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['**/dist/**', '**/dist-types/**', '**/node_modules/**', '**/.wrangler/**', 'e2e/.state/**', 'e2e/test-results/**', '.claude/**', '.agents/**', 'frontend/public/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx,mjs,js}'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      // The compiler reports these already, with the same settings everywhere.
      '@typescript-eslint/no-unused-vars': 'off',
      'no-unused-vars': 'off',
      // `any` is used on purpose at a few boundaries (test stand-ins, new HTML attributes): a warning to see them.
      '@typescript-eslint/no-explicit-any': 'warn',
    },
  },
  {
    files: ['frontend/src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      // A hook called conditionally is a real bug: an error.
      'react-hooks/rules-of-hooks': 'error',
      // A missing dependency often is, sometimes is on purpose: a warning, with the reason written where it is kept.
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  {
    // Tests build stand-ins loosely on purpose.
    files: ['**/*.test.{ts,tsx,mjs}', '**/test/**/*.ts', 'e2e/**/*.ts'],
    rules: { '@typescript-eslint/no-explicit-any': 'off', '@typescript-eslint/no-non-null-assertion': 'off' },
  },
);
